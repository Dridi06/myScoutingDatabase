"""Versioned, integrity-checked MESSINHO model checkpoints.

Checkpoint loading is intended only for trusted files produced by this project.
No checkpoint is downloaded or loaded automatically.
"""
from __future__ import annotations

from dataclasses import asdict
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import tempfile
from typing import Any

import torch

CHECKPOINT_FORMAT = "messinho-checkpoint-v1"


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()

def _is_sha256(value: Any) -> bool:
    return (
        isinstance(value, str)
        and len(value) == 64
        and all(character in "0123456789abcdef" for character in value)
    )


def _unique_manifest_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("duplicate checkpoint manifest JSON key")
        result[key] = value
    return result


def _atomic_json(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temp_name = tempfile.mkstemp(prefix=path.name + ".", suffix=".tmp",
                                     dir=str(path.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as stream:
            json.dump(payload, stream, ensure_ascii=False, indent=2, sort_keys=True)
            stream.write("\n")
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temp_name, path)
    except Exception:
        try:
            os.unlink(temp_name)
        except FileNotFoundError:
            pass
        raise


def save_checkpoint(path: str | Path, model: torch.nn.Module, step: int,
                    optimizer: torch.optim.Optimizer | None = None,
                    scheduler: Any | None = None,
                    training_config: Any | None = None,
                    tokenizer_sha256: str | None = None,
                    extra_metadata: dict[str, Any] | None = None) -> dict[str, Any]:
    if isinstance(step, bool) or not isinstance(step, int) or step < 0:
        raise ValueError("step must be a non-negative integer")
    if tokenizer_sha256 is not None and not _is_sha256(tokenizer_sha256):
        raise ValueError("tokenizer_sha256 must be a lowercase SHA-256 hex digest")

    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    config = getattr(model, "config", None)
    model_config = asdict(config) if config is not None else None
    train_config = (asdict(training_config) if training_config is not None
                    and hasattr(training_config, "__dataclass_fields__")
                    else training_config)
    payload = {
        "format": CHECKPOINT_FORMAT,
        "step": step,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "model_config": model_config,
        "training_config": train_config,
        "model_state": model.state_dict(),
        "optimizer_state": optimizer.state_dict() if optimizer is not None else None,
        "scheduler_state": scheduler.state_dict() if scheduler is not None else None,
        "torch_rng_state": torch.get_rng_state(),
        "tokenizer_sha256": tokenizer_sha256,
        "extra_metadata": extra_metadata or {},
    }

    fd, temp_name = tempfile.mkstemp(prefix=target.name + ".", suffix=".tmp",
                                     dir=str(target.parent))
    os.close(fd)
    temp_path = Path(temp_name)
    try:
        torch.save(payload, temp_path)
        with temp_path.open("rb") as stream:
            os.fsync(stream.fileno())
        digest = _sha256(temp_path)
        os.replace(temp_path, target)
    except Exception:
        temp_path.unlink(missing_ok=True)
        raise

    manifest = {
        "format": CHECKPOINT_FORMAT,
        "file": target.name,
        "sha256": digest,
        "size_bytes": target.stat().st_size,
        "step": step,
        "created_at": payload["created_at"],
        "model_config": model_config,
        "tokenizer_sha256": tokenizer_sha256,
    }
    manifest_path = target.with_suffix(target.suffix + ".json")
    _atomic_json(manifest_path, manifest)
    return manifest


def verify_checkpoint(path: str | Path) -> dict[str, Any]:
    target = Path(path)
    manifest_path = target.with_suffix(target.suffix + ".json")
    if not target.is_file() or not manifest_path.is_file():
        raise FileNotFoundError("checkpoint or its manifest is missing")
    manifest = json.loads(
        manifest_path.read_text(encoding="utf-8"),
        object_pairs_hook=_unique_manifest_object,
    )
    expected_fields = {
        "format", "file", "sha256", "size_bytes", "step",
        "created_at", "model_config", "tokenizer_sha256",
    }
    if not isinstance(manifest, dict) or set(manifest) != expected_fields:
        raise ValueError("invalid checkpoint manifest shape")
    if manifest.get("format") != CHECKPOINT_FORMAT:
        raise ValueError("unsupported checkpoint manifest")
    if manifest.get("file") != target.name:
        raise ValueError("checkpoint manifest file mismatch")
    step = manifest.get("step")
    if isinstance(step, bool) or not isinstance(step, int) or step < 0:
        raise ValueError("invalid checkpoint manifest step")
    size_bytes = manifest.get("size_bytes")
    if isinstance(size_bytes, bool) or not isinstance(size_bytes, int) or size_bytes <= 0:
        raise ValueError("invalid checkpoint manifest size")
    if not _is_sha256(manifest.get("sha256")):
        raise ValueError("invalid checkpoint manifest SHA-256")
    tokenizer_sha256 = manifest.get("tokenizer_sha256")
    if tokenizer_sha256 is not None and not _is_sha256(tokenizer_sha256):
        raise ValueError("invalid checkpoint manifest tokenizer SHA-256")
    if manifest.get("model_config") is not None and not isinstance(manifest.get("model_config"), dict):
        raise ValueError("invalid checkpoint manifest model configuration")
    created_at = manifest.get("created_at")
    if not isinstance(created_at, str) or not created_at.strip():
        raise ValueError("invalid checkpoint manifest timestamp")
    try:
        parsed_timestamp = datetime.fromisoformat(created_at.replace("Z", "+00:00"))
    except ValueError as exc:
        raise ValueError("invalid checkpoint manifest timestamp") from exc
    if parsed_timestamp.tzinfo is None or parsed_timestamp.utcoffset() is None:
        raise ValueError("checkpoint manifest timestamp must include a timezone")
    actual_hash = _sha256(target)
    if actual_hash != manifest["sha256"]:
        raise ValueError("checkpoint SHA-256 mismatch")
    if target.stat().st_size != size_bytes:
        raise ValueError("checkpoint size mismatch")
    return manifest


def load_checkpoint(path: str | Path, model: torch.nn.Module,
                    optimizer: torch.optim.Optimizer | None = None,
                    scheduler: Any | None = None,
                    map_location: str | torch.device = "cpu") -> dict[str, Any]:
    target = Path(path)
    manifest = verify_checkpoint(target)
    # Only load trusted project-created files: torch serialization uses pickle.
    payload = torch.load(target, map_location=map_location, weights_only=False)
    if not isinstance(payload, dict) or payload.get("format") != CHECKPOINT_FORMAT:
        raise ValueError("unsupported checkpoint payload")
    # The sidecar is independently editable. Bind every loader-relevant field
    # back to the integrity-protected payload before restoring any model state.
    for field in ("step", "created_at", "model_config", "tokenizer_sha256"):
        if payload.get(field) != manifest.get(field):
            raise ValueError(f"checkpoint manifest {field} mismatch")
    current_config = asdict(model.config) if hasattr(model, "config") else None
    if payload.get("model_config") != current_config:
        raise ValueError("checkpoint model configuration mismatch")
    model.load_state_dict(payload["model_state"])
    if optimizer is not None:
        if payload.get("optimizer_state") is None:
            raise ValueError("checkpoint has no optimizer state")
        optimizer.load_state_dict(payload["optimizer_state"])
    if scheduler is not None:
        if payload.get("scheduler_state") is None:
            raise ValueError("checkpoint has no scheduler state")
        scheduler.load_state_dict(payload["scheduler_state"])
    if payload.get("torch_rng_state") is not None:
        torch.set_rng_state(payload["torch_rng_state"].cpu())
    return {"step": payload["step"], "manifest": manifest,
            "training_config": payload.get("training_config"),
            "extra_metadata": payload.get("extra_metadata", {})}
