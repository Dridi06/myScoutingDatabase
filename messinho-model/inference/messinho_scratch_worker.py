"""One-request local inference worker for MESSINHO's own scratch model.

Only explicitly configured local artifacts are loaded. There is no random-weight
fallback, pretrained model, external provider, network access, or auto-download.
"""
from __future__ import annotations

import hashlib
import json
import math
import os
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


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def validate_model_config(config_data: object):
    """Reject malformed or resource-exhausting manifest configs before allocation."""
    from messinho_transformer import ModelConfig

    expected = {"vocab_size", "context_length", "n_layers", "d_model",
                "n_heads", "d_ff", "dropout"}
    if not isinstance(config_data, dict) or set(config_data) != expected:
        raise ValueError("invalid_model_config_shape")
    integer_bounds = {
        "vocab_size": (259, 65536),
        "context_length": (2, 2048),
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

    checkpoint = Path(checkpoint_value).expanduser().resolve()
    tokenizer_path = Path(tokenizer_value).expanduser().resolve()
    if not checkpoint.is_file() or not tokenizer_path.is_file():
        emit({"status": "unavailable", "error_code": "scratch_model_artifacts_missing"})
    if checkpoint.stat().st_size > 128 * 1024 * 1024 or tokenizer_path.stat().st_size > 8 * 1024 * 1024:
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
    tokenizer_hash = sha256_file(tokenizer_path)
    if manifest.get("tokenizer_sha256") != tokenizer_hash:
        emit({"status": "unavailable", "error_code": "scratch_tokenizer_hash_mismatch"})
    config_data = manifest.get("model_config")
    try:
        config = validate_model_config(config_data)
    except (TypeError, ValueError):
        emit({"status": "unavailable", "error_code": "scratch_checkpoint_config_invalid"})
    tokenizer = MessinhoTokenizer.load(tokenizer_path)
    if tokenizer.vocab_size > config.vocab_size:
        emit({"status": "unavailable", "error_code": "scratch_tokenizer_vocab_mismatch"})

    model = MessinhoTransformer(config)
    load_checkpoint(checkpoint, model, map_location="cpu")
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
