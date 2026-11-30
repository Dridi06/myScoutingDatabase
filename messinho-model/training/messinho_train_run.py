"""Rights-gated end-to-end training orchestration for MESSINHO.

The runner requires an approved, fully audited corpus before tokenizer fitting or
model training. It never downloads data or calls an external model provider.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import tempfile
from typing import Any

from messinho_corpus_readiness import audit
from messinho_dataset_manifest import load_manifest
from messinho_dataset_pipeline import prepare_training_dataset
from messinho_transformer import MessinhoTransformer, ModelConfig
from messinho_training import TrainingConfig, train_model
from messinho_checkpoints import verify_checkpoint

MIN_CHAT_CONTEXT_LENGTH = 32


def _assert_chat_context(config: ModelConfig) -> None:
    if config.context_length < MIN_CHAT_CONTEXT_LENGTH:
        raise ValueError("model_context_too_small_for_chat")


def _write_json_atomic(path: Path, payload: dict[str, Any]) -> None:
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


def _assert_safe_artifact_targets(
    dataset_file: Path,
    manifest_file: Path,
    tokenizer_file: Path,
    checkpoint_file: Path,
    report_file: Path,
) -> None:
    """Reject output collisions and every existing checkpoint artifact path."""
    input_paths = {
        dataset_file.resolve(strict=False),
        manifest_file.resolve(strict=False),
    }
    output_targets = (
        ("tokenizer", tokenizer_file),
        ("checkpoint", checkpoint_file),
        ("checkpoint manifest", checkpoint_file.with_suffix(checkpoint_file.suffix + ".json")),
        ("run report", report_file),
    )
    seen: dict[Path, str] = {}
    for label, target in output_targets:
        resolved = target.resolve(strict=False)
        if resolved in input_paths:
            raise ValueError(f"{label} path collides with a training input: {resolved}")
        previous = seen.get(resolved)
        if previous:
            raise ValueError(
                f"training artifact paths collide: {previous} and {label}: {resolved}"
            )
        seen[resolved] = label
        # lexists also catches dangling symlinks, which Path.exists() misses.
        if os.path.lexists(str(target)):
            raise FileExistsError(f"refusing to overwrite existing {label}: {target}")


def run_governed_training(
    dataset_path: str | Path,
    manifest_path: str | Path,
    tokenizer_path: str | Path,
    checkpoint_path: str | Path,
    *,
    min_tokens: int = 5_000_000,
    validation_fraction: float = 0.1,
    model_config: ModelConfig | None = None,
    training_config: TrainingConfig | None = None,
    device: str = "cpu",
) -> dict[str, Any]:
    """Audit rights and corpus readiness, then prepare and train one new checkpoint.

    Existing tokenizer, checkpoint, checkpoint-manifest, or run-report paths are never overwritten.
    The minimum-token gate is applied to the exact count produced by the fitted
    MESSINHO tokenizer; whitespace estimates remain diagnostic only.
    """
    dataset = Path(dataset_path)
    manifest = Path(manifest_path)
    tokenizer_file = Path(tokenizer_path)
    checkpoint_file = Path(checkpoint_path)
    report_file = checkpoint_file.with_suffix(checkpoint_file.suffix + ".run.json")

    if type(min_tokens) is not int or min_tokens < 1:
        raise ValueError("min_tokens must be a positive integer")
    _assert_safe_artifact_targets(
        dataset, manifest, tokenizer_file, checkpoint_file, report_file
    )

    # The corpus auditor supplies governance and coverage diagnostics. Its
    # whitespace estimate must not decide the exact model-token threshold.
    readiness = audit(dataset, manifest, min_tokens=0)
    if not readiness.get("trainable"):
        reasons = "; ".join(readiness.get("blocking_reasons", []))
        raise PermissionError("MESSINHO corpus is not trainable: " + reasons)

    approved_manifest = load_manifest(manifest)
    approved_manifest.assert_trainable()
    config = model_config or ModelConfig()
    train_config = training_config or TrainingConfig()
    _assert_chat_context(config)
    prepared = prepare_training_dataset(
        manifest, dataset,
        tokenizer_path=tokenizer_file,
        validation_fraction=validation_fraction,
        seed=train_config.seed,
        vocab_size=config.vocab_size,
        model_vocab_size=config.vocab_size,
        min_tokens=min_tokens,
    )
    model = MessinhoTransformer(config, seed=train_config.seed)
    result = train_model(
        model,
        prepared.train_sequences,
        prepared.validation_sequences,
        train_config,
        checkpoint_path=checkpoint_file,
        device=device,
        tokenizer_sha256=prepared.metadata["tokenizer_sha256"],
    )
    checkpoint_manifest = verify_checkpoint(checkpoint_file)
    report = {
        "schema_version": "messinho-training-run-v1",
        "status": "completed",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "provider_independent": True,
        "external_provider_calls": 0,
        "dataset": {
            "dataset_id": prepared.metadata["dataset_id"],
            "dataset_version": prepared.metadata["dataset_version"],
            "sha256": prepared.metadata["dataset_sha256"],
            "record_count": prepared.metadata["record_count"],
            "train_document_count": prepared.metadata["train_document_count"],
            "validation_document_count": prepared.metadata["validation_document_count"],
            "split_before_tokenization": prepared.metadata["split_before_tokenization"],
            "tokenizer_trained_on": prepared.metadata["tokenizer_trained_on"],
            "approximate_whitespace_tokens": readiness["approximate_whitespace_tokens"],
            "exact_token_count": prepared.metadata["exact_token_count"],
            "minimum_exact_tokens": prepared.metadata["minimum_exact_tokens"],
            "rights_status": readiness["rights_status"],
            "personal_data": prepared.metadata["personal_data"],
            "source_name": approved_manifest.source_name,
            "source_uri": approved_manifest.source_uri,
            "provenance": approved_manifest.provenance,
            "license_name": approved_manifest.license_name,
            "license_evidence_uri": approved_manifest.license_evidence_uri,
            "approved_by": approved_manifest.approved_by,
            "approval_reference": approved_manifest.approval_reference,
            "language_tags": list(approved_manifest.language_tags),
        },
        "tokenizer": {
            "path": str(tokenizer_file),
            "sha256": prepared.metadata["tokenizer_sha256"],
            "vocab_size": prepared.metadata["tokenizer_vocab_size"],
        },
        "model_config": config.__dict__,
        "training_config": train_config.__dict__,
        "device": device,
        "training_result": result,
        "checkpoint": {
            "path": str(checkpoint_file),
            "sha256": checkpoint_manifest["sha256"],
            "size_bytes": checkpoint_manifest["size_bytes"],
            "step": checkpoint_manifest["step"],
            "tokenizer_sha256": checkpoint_manifest["tokenizer_sha256"],
        },
    }
    _write_json_atomic(report_file, report)
    return {**report, "run_report_path": str(report_file)}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset", type=Path, required=True)
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--tokenizer", type=Path, required=True)
    parser.add_argument("--checkpoint", type=Path, required=True)
    parser.add_argument("--min-tokens", type=int, default=5_000_000)
    parser.add_argument("--validation-fraction", type=float, default=0.1)
    parser.add_argument("--max-steps", type=int, default=1000)
    parser.add_argument("--batch-size", type=int, default=4)
    parser.add_argument("--seed", type=int, default=17)
    parser.add_argument("--device", choices=("cpu", "cuda"), default="cpu")
    args = parser.parse_args()
    try:
        config = TrainingConfig(
            seed=args.seed, batch_size=args.batch_size, max_steps=args.max_steps
        )
        report = run_governed_training(
            args.dataset, args.manifest, args.tokenizer, args.checkpoint,
            min_tokens=args.min_tokens,
            validation_fraction=args.validation_fraction,
            training_config=config,
            device=args.device,
        )
    except (OSError, ValueError, PermissionError, FileExistsError) as exc:
        print(json.dumps({"status": "blocked", "error": str(exc)}, ensure_ascii=False))
        return 2
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
