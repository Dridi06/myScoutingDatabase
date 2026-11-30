"""One-request local inference worker for MESSINHO's own scratch model.

Only explicitly configured local artifacts are loaded. There is no random-weight
fallback, pretrained model, external provider, network access, or auto-download.
"""
from __future__ import annotations

import errno
import hashlib
import json
import math
import os
import stat
from pathlib import Path
import sys
import traceback

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path[:0] = [
    str(ROOT / "messinho-model" / "architecture"),
    str(ROOT / "messinho-model" / "tokenizer"),
    str(ROOT / "messinho-model" / "checkpoints"),
    str(HERE),
]


def emit(payload: dict, exit_code: int = 0) -> None:
    sys.stdout.write(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n")
    sys.stdout.flush()
    raise SystemExit(exit_code)


MAX_TOKENIZER_FILE_BYTES = 8 * 1024 * 1024


def read_tokenizer_snapshot(path: Path) -> tuple[bytes, str]:
    """Read, hash and return one bounded tokenizer snapshot from the same inode."""
    target = Path(path)
    try:
        path_stat = target.lstat()
    except FileNotFoundError:
        raise
    if not stat.S_ISREG(path_stat.st_mode):
        raise ValueError("tokenizer must be a regular non-symlink file")

    flags = (os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0)
             | getattr(os, "O_NONBLOCK", 0))
    try:
        descriptor = os.open(str(target), flags)
    except OSError as exc:
        if exc.errno == errno.ELOOP:
            raise ValueError("tokenizer must be a regular non-symlink file") from exc
        raise
    try:
        initial = os.fstat(descriptor)
        if not stat.S_ISREG(initial.st_mode):
            raise ValueError("tokenizer must be a regular non-symlink file")
        if (path_stat.st_dev, path_stat.st_ino) != (initial.st_dev, initial.st_ino):
            raise ValueError("tokenizer path changed before open")
        if initial.st_size > MAX_TOKENIZER_FILE_BYTES:
            raise ValueError("tokenizer exceeds size limit")
        with os.fdopen(descriptor, "rb") as stream:
            descriptor = -1
            raw_payload = stream.read(MAX_TOKENIZER_FILE_BYTES + 1)
            final = os.fstat(stream.fileno())
        if len(raw_payload) > MAX_TOKENIZER_FILE_BYTES:
            raise ValueError("tokenizer exceeds size limit")
        signature = lambda item: (item.st_dev, item.st_ino, item.st_size,
                                  item.st_mtime_ns, item.st_ctime_ns)
        if signature(initial) != signature(final) or len(raw_payload) != initial.st_size:
            raise ValueError("tokenizer changed during read")
        return raw_payload, hashlib.sha256(raw_payload).hexdigest()
    finally:
        if descriptor >= 0:
            os.close(descriptor)


def _read_integer(path: Path) -> int | None:
    try:
        raw = path.read_text(encoding="ascii").strip()
    except (OSError, UnicodeError):
        return None
    return int(raw) if raw.isdigit() else None


def _cgroup_memory_directories(
    cgroup_root: Path, proc_cgroup_path: Path
) -> tuple[list[Path], list[Path]]:
    """Resolve the current cgroup and all ancestors for v2 and v1 layouts."""
    v2_paths = [cgroup_root]
    v1_root = cgroup_root / "memory"
    v1_paths = [v1_root]
    try:
        lines = proc_cgroup_path.read_text(encoding="ascii").splitlines()
    except (OSError, UnicodeError):
        lines = []
    for line in lines:
        parts = line.split(":", 2)
        if len(parts) != 3:
            continue
        hierarchy, controllers, group_path = parts
        relative = Path(group_path.lstrip("/"))
        if any(part == ".." for part in relative.parts):
            continue
        if hierarchy == "0" and controllers == "":
            v2_paths.append(cgroup_root / relative)
        elif "memory" in controllers.split(","):
            v1_paths.append(v1_root / relative)

    def with_ancestors(paths: list[Path], mount_root: Path) -> list[Path]:
        expanded: list[Path] = []
        for candidate in paths:
            current = candidate
            while current == mount_root or mount_root in current.parents:
                if current not in expanded:
                    expanded.append(current)
                if current == mount_root:
                    break
                current = current.parent
        return expanded

    return (
        with_ancestors(v2_paths, cgroup_root),
        with_ancestors(v1_paths, v1_root),
    )


def available_memory_bytes(
    cgroup_root: Path = Path("/sys/fs/cgroup"),
    meminfo_path: Path = Path("/proc/meminfo"),
    proc_cgroup_path: Path = Path("/proc/self/cgroup"),
) -> int | None:
    """Return the tightest available-memory estimate from cgroup and host data."""
    candidates: list[int] = []
    v2_paths, v1_paths = _cgroup_memory_directories(cgroup_root, proc_cgroup_path)

    # Check the current cgroup and every ancestor: an ancestor can impose a
    # tighter hierarchical limit than the leaf container.
    for directory in v2_paths:
        limit_path = directory / "memory.max"
        try:
            limit_text = limit_path.read_text(encoding="ascii").strip()
        except (OSError, UnicodeError):
            continue
        if limit_text == "max":
            continue
        if not limit_text.isdigit():
            candidates.append(0)
            continue
        limit = int(limit_text)
        current = _read_integer(directory / "memory.current")
        if 0 < limit < (1 << 60):
            candidates.append(max(0, limit - current) if current is not None else 0)

    # cgroup v1 compatibility; ignore its very large "unlimited" sentinel.
    for directory in v1_paths:
        limit = _read_integer(directory / "memory.limit_in_bytes")
        if limit is None or not 0 < limit < (1 << 60):
            continue
        current = _read_integer(directory / "memory.usage_in_bytes")
        candidates.append(max(0, limit - current) if current is not None else 0)

    try:
        for line in meminfo_path.read_text(encoding="ascii").splitlines():
            if line.startswith("MemAvailable:"):
                fields = line.split()
                if len(fields) >= 2 and fields[1].isdigit():
                    candidates.append(int(fields[1]) * 1024)
                break
    except (OSError, UnicodeError):
        pass

    if not candidates:
        try:
            pages = int(os.sysconf("SC_AVPHYS_PAGES"))
            page_size = int(os.sysconf("SC_PAGE_SIZE"))
            if pages >= 0 and page_size > 0:
                candidates.append(pages * page_size)
        except (AttributeError, OSError, TypeError, ValueError):
            pass

    return min(candidates) if candidates else None


def estimate_inference_memory_bytes(config, checkpoint_bytes: int = 0) -> int:
    """Conservative CPU inference peak estimate, including full-sequence logits."""
    if (isinstance(checkpoint_bytes, bool) or not isinstance(checkpoint_bytes, int)
            or checkpoint_bytes < 0):
        raise ValueError("invalid_checkpoint_size")
    width = config.d_model
    parameters = (config.vocab_size * width
                  + config.n_layers * (4 * width * width
                                       + 3 * width * config.d_ff + 2 * width)
                  + width)
    sequence = config.context_length
    weights = parameters * 4
    attention = config.n_heads * sequence * sequence * 4
    activations_and_logits = sequence * (
        6 * width + 2 * config.d_ff + config.vocab_size
    ) * 4
    # Account for temporary state-dict duplication during torch.load, attention
    # score/probability buffers, allocator overhead, and non-model service memory.
    reserve = 128 * 1024 * 1024
    return (2 * weights + checkpoint_bytes
            + 2 * (attention + activations_and_logits) + reserve)


def ensure_inference_memory_budget(
    config, checkpoint_bytes: int, available_bytes: int | None
) -> int:
    """Fail closed if the runtime cannot establish a safe CPU memory budget."""
    if (isinstance(available_bytes, bool) or not isinstance(available_bytes, int)
            or available_bytes < 0):
        raise ValueError("scratch_memory_probe_unavailable")
    required = estimate_inference_memory_bytes(config, checkpoint_bytes)
    if available_bytes < required:
        raise ValueError("scratch_model_memory_budget_exceeded")
    return required


def validate_model_config(config_data: object):
    """Reject malformed or resource-exhausting manifest configs before allocation."""
    from messinho_transformer import ModelConfig

    expected = {"vocab_size", "context_length", "n_layers", "d_model",
                "n_heads", "d_ff", "dropout"}
    if not isinstance(config_data, dict) or set(config_data) != expected:
        raise ValueError("invalid_model_config_shape")
    integer_bounds = {
        "vocab_size": (259, 65536),
        "context_length": (32, 2048),
        "n_layers": (1, 16),
        "d_model": (8, 1024),
        "n_heads": (1, 16),
        "d_ff": (8, 4096),
    }
    clean = {}
    for key, (minimum, maximum) in integer_bounds.items():
        value = config_data[key]
        if isinstance(value, bool) or not isinstance(value, int) or not minimum <= value <= maximum:
            raise ValueError("model_config_resource_limit")
        clean[key] = value
    dropout = config_data["dropout"]
    if (isinstance(dropout, bool) or not isinstance(dropout, (int, float))
            or not math.isfinite(dropout) or not 0 <= dropout < 1):
        raise ValueError("invalid_model_config_dropout")
    clean["dropout"] = float(dropout)
    config = ModelConfig(**clean)
    config.validate()
    width = config.d_model
    parameters = (config.vocab_size * width
                  + config.n_layers * (4 * width * width
                                       + 3 * width * config.d_ff + 2 * width)
                  + width)
    if parameters > 12_000_000:
        raise ValueError("model_config_parameter_limit")
    return config


def validate_request(request: object) -> tuple[list[dict], int, object]:
    """Validate bounded request structure before loading any model artifacts."""
    if not isinstance(request, dict):
        raise ValueError("invalid_request_shape")
    messages = request.get("messages")
    if not isinstance(messages, list) or not 1 <= len(messages) <= 12:
        raise ValueError("invalid_chat_messages")
    clean_messages = []
    total_chars = 0
    for message in messages:
        if not isinstance(message, dict) or set(message) != {"role", "content"}:
            raise ValueError("invalid_chat_messages")
        role, content = message["role"], message["content"]
        if not isinstance(role, str) or role not in {"system", "user", "assistant"}:
            raise ValueError("invalid_chat_messages")
        if not isinstance(content, str) or not content.strip() or len(content) > 6000:
            raise ValueError("invalid_chat_messages")
        total_chars += len(content)
        clean_messages.append({"role": role, "content": content})
    if total_chars > 12000 or not any(item["role"] == "user" for item in clean_messages):
        raise ValueError("invalid_chat_messages")
    raw_tokens = request.get("max_new_tokens", 96)
    if isinstance(raw_tokens, bool) or not isinstance(raw_tokens, int):
        raise ValueError("invalid_generation_limit")
    return clean_messages, max(1, min(256, raw_tokens)), request.get("linguistic_context")


def main() -> None:
    checkpoint_value = os.environ.get("MESSINHO_SCRATCH_CHECKPOINT", "").strip()
    tokenizer_value = os.environ.get("MESSINHO_SCRATCH_TOKENIZER", "").strip()
    if not checkpoint_value or not tokenizer_value:
        emit({"status": "unavailable", "error_code": "scratch_model_artifacts_not_configured"})

    # Keep the configured path intact: resolve() would follow a symlink
    # before the checkpoint/tokenizer loaders could reject it.
    checkpoint = Path(checkpoint_value).expanduser()
    tokenizer_path = Path(tokenizer_value).expanduser()
    try:
        checkpoint_stat = checkpoint.lstat()
        tokenizer_stat = tokenizer_path.lstat()
    except FileNotFoundError:
        emit({"status": "unavailable", "error_code": "scratch_model_artifacts_missing"})
    if (not stat.S_ISREG(checkpoint_stat.st_mode)
            or not stat.S_ISREG(tokenizer_stat.st_mode)):
        emit({"status": "unavailable", "error_code": "scratch_model_artifacts_invalid"})
    if (checkpoint_stat.st_size > 128 * 1024 * 1024
            or tokenizer_stat.st_size > 8 * 1024 * 1024):
        emit({"status": "unavailable", "error_code": "scratch_model_artifact_size_limit"})

    raw = sys.stdin.read(48 * 1024 + 1)
    if len(raw.encode("utf-8")) > 48 * 1024:
        emit({"status": "error", "error_code": "scratch_request_too_large"}, 2)
    try:
        request = json.loads(raw)
        messages, max_new_tokens, linguistic_context = validate_request(request)
    except (json.JSONDecodeError, ValueError):
        emit({"status": "error", "error_code": "invalid_chat_request"}, 2)

    from messinho_tokenizer import MessinhoTokenizer
    from messinho_transformer import MessinhoTransformer
    from messinho_checkpoints import load_checkpoint, verify_checkpoint
    from messinho_chat import generate_chat
    from messinho_linguistic_context import validate_linguistic_context

    if linguistic_context is not None:
        linguistic_context = validate_linguistic_context(linguistic_context)

    manifest = verify_checkpoint(checkpoint)
    try:
        tokenizer_snapshot, tokenizer_hash = read_tokenizer_snapshot(tokenizer_path)
    except FileNotFoundError:
        emit({"status": "unavailable", "error_code": "scratch_model_artifacts_missing"})
    except (OSError, ValueError):
        emit({"status": "unavailable", "error_code": "scratch_model_artifacts_invalid"})
    if manifest.get("tokenizer_sha256") != tokenizer_hash:
        emit({"status": "unavailable", "error_code": "scratch_tokenizer_hash_mismatch"})
    config_data = manifest.get("model_config")
    try:
        config = validate_model_config(config_data)
    except (TypeError, ValueError):
        emit({"status": "unavailable", "error_code": "scratch_checkpoint_config_invalid"})
    tokenizer = MessinhoTokenizer.from_bytes(tokenizer_snapshot)
    if tokenizer.vocab_size > config.vocab_size:
        emit({"status": "unavailable", "error_code": "scratch_tokenizer_vocab_mismatch"})

    try:
        ensure_inference_memory_budget(
            config, manifest["size_bytes"], available_memory_bytes()
        )
    except ValueError as exc:
        emit({"status": "unavailable", "error_code": str(exc)})

    model = MessinhoTransformer(config)
    checkpoint_state = load_checkpoint(checkpoint, model, map_location="cpu")
    metadata = checkpoint_state.get("extra_metadata")
    training_config = checkpoint_state.get("training_config")
    best_validation_loss = metadata.get("best_validation_loss") if isinstance(metadata, dict) else None
    best_validation_loss_valid = False
    if type(best_validation_loss) in (int, float):
        try:
            best_validation_loss_valid = (
                math.isfinite(best_validation_loss) and best_validation_loss >= 0
            )
        except (OverflowError, TypeError, ValueError):
            best_validation_loss_valid = False
    if (
        type(checkpoint_state.get("step")) is not int
        or checkpoint_state["step"] < 1
        or not isinstance(training_config, dict)
        or not training_config
        or not isinstance(metadata, dict)
        or metadata.get("training_status") != "completed"
        or not best_validation_loss_valid
    ):
        emit({"status": "unavailable", "error_code": "scratch_checkpoint_not_trained"})
    model.eval()
    reply = generate_chat(
        model, tokenizer, messages,
        max_new_tokens=max_new_tokens,
        temperature=0.0, device="cpu",
        linguistic_context=linguistic_context,
    )
    emit({"status": "completed", "content": reply})


if __name__ == "__main__":
    try:
        main()
    except SystemExit:
        raise
    except Exception:
        # Keep diagnostic details out of the API response and stdout.
        print("MESSINHO scratch worker failed: " + traceback.format_exc(limit=2), file=sys.stderr)
        emit({"status": "error", "error_code": "scratch_worker_execution_failed"}, 1)
