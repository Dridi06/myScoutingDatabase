"""One-request local inference worker for MESSINHO's own scratch model.

Only explicitly configured local artifacts are loaded. There is no random-weight
fallback, pretrained model, external provider, network access, or auto-download.
"""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import sys
import traceback

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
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


def main() -> None:
    checkpoint_value = os.environ.get("MESSINHO_SCRATCH_CHECKPOINT", "").strip()
    tokenizer_value = os.environ.get("MESSINHO_SCRATCH_TOKENIZER", "").strip()
    if not checkpoint_value or not tokenizer_value:
        emit({"status": "unavailable", "error_code": "scratch_model_artifacts_not_configured"})

    checkpoint = Path(checkpoint_value).expanduser().resolve()
    tokenizer_path = Path(tokenizer_value).expanduser().resolve()
    if not checkpoint.is_file() or not tokenizer_path.is_file():
        emit({"status": "unavailable", "error_code": "scratch_model_artifacts_missing"})
    if checkpoint.stat().st_size > 512 * 1024 * 1024 or tokenizer_path.stat().st_size > 8 * 1024 * 1024:
        emit({"status": "unavailable", "error_code": "scratch_model_artifact_size_limit"})

    raw = sys.stdin.read(48 * 1024 + 1)
    if len(raw.encode("utf-8")) > 48 * 1024:
        emit({"status": "error", "error_code": "scratch_request_too_large"}, 2)
    request = json.loads(raw)
    messages = request.get("messages")
    if not isinstance(messages, list) or not any(
        isinstance(item, dict) and item.get("role") == "user" for item in messages
    ):
        emit({"status": "error", "error_code": "invalid_chat_messages"}, 2)

    from messinho_tokenizer import MessinhoTokenizer
    from messinho_transformer import MessinhoTransformer, ModelConfig
    from messinho_checkpoints import load_checkpoint, verify_checkpoint
    from messinho_chat import generate_chat
    from messinho_linguistic_context import validate_linguistic_context

    manifest = verify_checkpoint(checkpoint)
    tokenizer_hash = sha256_file(tokenizer_path)
    if manifest.get("tokenizer_sha256") != tokenizer_hash:
        emit({"status": "unavailable", "error_code": "scratch_tokenizer_hash_mismatch"})
    config_data = manifest.get("model_config")
    if not isinstance(config_data, dict):
        emit({"status": "unavailable", "error_code": "scratch_checkpoint_config_missing"})
    config = ModelConfig(**config_data)
    tokenizer = MessinhoTokenizer.load(tokenizer_path)
    if tokenizer.vocab_size > config.vocab_size:
        emit({"status": "unavailable", "error_code": "scratch_tokenizer_vocab_mismatch"})

    model = MessinhoTransformer(config)
    load_checkpoint(checkpoint, model, map_location="cpu")
    model.eval()
    linguistic_context = request.get("linguistic_context")
    if linguistic_context is not None:
        linguistic_context = validate_linguistic_context(linguistic_context)
    reply = generate_chat(
        model, tokenizer, messages,
        max_new_tokens=max(1, min(256, int(request.get("max_new_tokens", 96)))),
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
