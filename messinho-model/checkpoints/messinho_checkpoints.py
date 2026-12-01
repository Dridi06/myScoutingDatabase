"""Versioned, integrity-checked MESSINHO model checkpoints.

Checkpoint loading is intended only for trusted files produced by this project.
No checkpoint is downloaded or loaded automatically.
"""
from __future__ import annotations

from dataclasses import asdict
from datetime import datetime, timezone
import errno
import hashlib
import json
import math
import os
import stat
from pathlib import Path
import tempfile
from typing import Any

import torch

CHECKPOINT_FORMAT = "messinho-checkpoint-v1"


MAX_CHECKPOINT_BYTES = 1024 * 1024 * 1024
MAX_CHECKPOINT_MANIFEST_BYTES = 1024 * 1024
CHECKPOINT_SPOOL_MEMORY_BYTES = 16 * 1024 * 1024


def _sha256(path: Path) -> str:
    """Hash a completed local checkpoint file during checkpoint creation."""
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _open_regular_file(path: Path, label: str):
    """Open one regular file without following its final path component."""
    flags = (
        os.O_RDONLY
        | getattr(os, "O_NOFOLLOW", 0)
        | getattr(os, "O_NONBLOCK", 0)
    )
    try:
        descriptor = os.open(str(path), flags)
    except OSError as exc:
        if exc.errno == errno.ELOOP:
            raise ValueError(f"{label} must be a regular non-symlink file") from exc
        raise
    try:
        metadata = os.fstat(descriptor)
        if not stat.S_ISREG(metadata.st_mode):
            raise ValueError(f"{label} must be a regular non-symlink file")
        return os.fdopen(descriptor, "rb")
    except Exception:
        os.close(descriptor)
        raise


def _read_manifest(stream, target: Path) -> dict[str, Any]:
    raw = stream.read(MAX_CHECKPOINT_MANIFEST_BYTES + 1)
    if len(raw) > MAX_CHECKPOINT_MANIFEST_BYTES:
        raise ValueError("checkpoint manifest exceeds size limit")
    manifest = json.loads(
        raw.decode("utf-8"),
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
    return manifest


def _read_verified_checkpoint(
    path: str | Path,
    *,
    keep_snapshot: bool,
    max_bytes: int = MAX_CHECKPOINT_BYTES,
) -> tuple[dict[str, Any], Any | None]:
    """Verify a bounded checkpoint and optionally retain the exact verified bytes.

    The snapshot prevents a path replacement or in-place edit between hashing
    and torch.load from changing the bytes that are actually deserialized.
    Callers may impose a stricter positive byte limit, but never raise the
    repository-wide hard ceiling.
    """
    if (
        isinstance(max_bytes, bool)
        or not isinstance(max_bytes, int)
        or max_bytes < 1
        or max_bytes > MAX_CHECKPOINT_BYTES
    ):
        raise ValueError("max_bytes must be a positive integer within the checkpoint hard limit")
    target = Path(path)
    manifest_path = target.with_suffix(target.suffix + ".json")
    snapshot = None
    with _open_regular_file(target, "checkpoint") as checkpoint_stream, _open_regular_file(manifest_path, "checkpoint manifest") as manifest_stream:
        manifest = _read_manifest(manifest_stream, target)
        if manifest["size_bytes"] > max_bytes:
            raise ValueError("checkpoint exceeds size limit")
        initial_stat = os.fstat(checkpoint_stream.fileno())
        if initial_stat.st_size > max_bytes:
            raise ValueError("checkpoint exceeds size limit")
        if keep_snapshot:
            snapshot = tempfile.SpooledTemporaryFile(
                max_size=CHECKPOINT_SPOOL_MEMORY_BYTES,
                mode="w+b",
            )
        digest = hashlib.sha256()
        total_bytes = 0
        try:
            for chunk in iter(lambda: checkpoint_stream.read(1024 * 1024), b""):
                total_bytes += len(chunk)
                if total_bytes > max_bytes:
                    raise ValueError("checkpoint exceeds size limit")
                digest.update(chunk)
                if snapshot is not None:
                    snapshot.write(chunk)

            final_stat = os.fstat(checkpoint_stream.fileno())
            if (initial_stat.st_dev, initial_stat.st_ino, initial_stat.st_size,
                    initial_stat.st_mtime_ns, initial_stat.st_ctime_ns) != (
                    final_stat.st_dev, final_stat.st_ino, final_stat.st_size,
                    final_stat.st_mtime_ns, final_stat.st_ctime_ns):
                raise ValueError("checkpoint changed during verification")
            if digest.hexdigest() != manifest["sha256"]:
                raise ValueError("checkpoint SHA-256 mismatch")
            if total_bytes != manifest["size_bytes"]:
                raise ValueError("checkpoint size mismatch")
            if snapshot is not None:
                snapshot.flush()
                snapshot.seek(0)
            return manifest, snapshot
        except Exception:
            if snapshot is not None:
                snapshot.close()
            raise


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


def _atomic_json(path: Path, payload: dict[str, Any], *, overwrite: bool = False) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temp_name = tempfile.mkstemp(prefix=path.name + ".", suffix=".tmp",
                                     dir=str(path.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as stream:
            json.dump(payload, stream, ensure_ascii=False, indent=2, sort_keys=True)
            stream.write("\n")
            stream.flush()
            os.fsync(stream.fileno())
        if overwrite:
            os.replace(temp_name, path)
        else:
            # A same-directory hard link gives create-only installation: it
            # cannot follow a symlink or replace a file created concurrently.
            os.link(temp_name, path)
            os.unlink(temp_name)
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
                    extra_metadata: dict[str, Any] | None = None,
                    *, overwrite: bool = False) -> dict[str, Any]:
    """Save a checkpoint without clobbering existing artifacts by default.

    overwrite=True is reserved for an intentional in-place training update.
    New released checkpoints should use a fresh, versioned path.
    """
    if isinstance(step, bool) or not isinstance(step, int) or step < 0:
        raise ValueError("step must be a non-negative integer")
    if tokenizer_sha256 is not None and not _is_sha256(tokenizer_sha256):
        raise ValueError("tokenizer_sha256 must be a lowercase SHA-256 hex digest")
    if type(overwrite) is not bool:
        raise ValueError("overwrite must be a boolean")

    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    manifest_path = target.with_suffix(target.suffix + ".json")
    if not overwrite:
        for label, artifact in (("checkpoint", target), ("checkpoint manifest", manifest_path)):
            if os.path.lexists(str(artifact)):
                raise FileExistsError(f"refusing to overwrite existing {label}: {artifact}")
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
    checkpoint_installed = False
    try:
        torch.save(payload, temp_path)
        with temp_path.open("rb") as stream:
            os.fsync(stream.fileno())
        digest = _sha256(temp_path)
        if overwrite:
            os.replace(temp_path, target)
        else:
            # Keep the temporary inode until the sidecar is installed so a
            # failed sidecar write can safely roll back only our own new file.
            os.link(temp_path, target)
            checkpoint_installed = True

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
        _atomic_json(manifest_path, manifest, overwrite=overwrite)
        return manifest
    except Exception:
        if checkpoint_installed:
            try:
                target_stat = target.lstat()
                temp_stat = temp_path.lstat()
                if (target_stat.st_dev, target_stat.st_ino) == (temp_stat.st_dev, temp_stat.st_ino):
                    target.unlink()
            except FileNotFoundError:
                pass
        raise
    finally:
        temp_path.unlink(missing_ok=True)


def verify_checkpoint(
    path: str | Path, *, max_bytes: int = MAX_CHECKPOINT_BYTES
) -> dict[str, Any]:
    manifest, _snapshot = _read_verified_checkpoint(
        path, keep_snapshot=False, max_bytes=max_bytes
    )
    return manifest


def load_checkpoint(
    path: str | Path,
    model: torch.nn.Module,
    optimizer: torch.optim.Optimizer | None = None,
    scheduler: Any | None = None,
    map_location: str | torch.device = "cpu",
    *,
    max_bytes: int = MAX_CHECKPOINT_BYTES,
    expected_manifest: dict[str, Any] | None = None,
) -> dict[str, Any]:
    target = Path(path)
    if expected_manifest is not None and not isinstance(expected_manifest, dict):
        raise ValueError("expected_manifest must be a checkpoint manifest object")
    manifest, snapshot = _read_verified_checkpoint(
        target, keep_snapshot=True, max_bytes=max_bytes
    )
    try:
        # Compare the exact manifest associated with this verified snapshot
        # before deserializing any tensors. This prevents a swapped checkpoint
        # from consuming memory before a later identity check can reject it.
        if expected_manifest is not None and manifest != expected_manifest:
            raise ValueError("checkpoint changed between verification and loading")
        # Deserialize the exact byte snapshot whose digest was just verified;
        # never reopen the mutable checkpoint path after integrity validation.
        payload = torch.load(snapshot, map_location=map_location, weights_only=True)
    finally:
        snapshot.close()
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


def validate_completed_training_checkpoint(checkpoint_state: dict[str, Any]) -> None:
    """Reject random, interrupted, or incomplete checkpoints from serving/evaluation."""
    if not isinstance(checkpoint_state, dict):
        raise ValueError("checkpoint is not a completed trained MESSINHO artifact")
    step = checkpoint_state.get("step")
    training_config = checkpoint_state.get("training_config")
    metadata = checkpoint_state.get("extra_metadata")
    required_training_fields = {
        "seed", "batch_size", "learning_rate", "weight_decay", "max_steps",
        "validation_interval", "checkpoint_interval", "gradient_accumulation_steps",
        "gradient_clip_norm", "warmup_steps", "min_learning_rate_ratio", "patience",
    }
    if (
        type(step) is not int
        or step < 1
        or not isinstance(training_config, dict)
        or not required_training_fields.issubset(training_config)
        or type(training_config.get("max_steps")) is not int
        or training_config["max_steps"] < 1
        or step > training_config["max_steps"]
        or not isinstance(metadata, dict)
        or metadata.get("training_status") != "completed"
    ):
        raise ValueError("checkpoint is not a completed trained MESSINHO artifact")
    best_validation_loss = metadata.get("best_validation_loss")
    if type(best_validation_loss) not in (int, float):
        raise ValueError("checkpoint is not a completed trained MESSINHO artifact")
    try:
        valid_loss = math.isfinite(best_validation_loss) and best_validation_loss >= 0
    except (OverflowError, TypeError, ValueError):
        valid_loss = False
    if not valid_loss:
        raise ValueError("checkpoint is not a completed trained MESSINHO artifact")
