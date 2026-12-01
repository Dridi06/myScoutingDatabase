"""Rights-gated end-to-end raw-text pretraining for the MESSINHO scratch model.

This runner is separate from supervised dialogue/SFT training. It accepts only
an approved multilingual corpus with per-record source rights, content review,
language review and privacy clearance. It never downloads data or calls an
external model provider.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
from typing import Any

from messinho_checkpoints import verify_checkpoint
from messinho_dataset_manifest import load_manifest
from messinho_pretraining_pipeline import prepare_pretraining_dataset
from messinho_train_run import (
    _assert_chat_context,
    _assert_safe_artifact_targets,
    _write_json_atomic,
)
from messinho_transformer import MessinhoTransformer, ModelConfig
from messinho_training import TrainingConfig, train_model


def run_governed_pretraining(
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
    """Prepare and train a new scratch checkpoint only after all corpus gates pass."""
    dataset = Path(dataset_path)
    manifest_file = Path(manifest_path)
    tokenizer_file = Path(tokenizer_path)
    checkpoint_file = Path(checkpoint_path)
    report_file = checkpoint_file.with_suffix(checkpoint_file.suffix + ".run.json")

    if type(min_tokens) is not int or min_tokens < 1:
        raise ValueError("min_tokens must be a positive integer")
    _assert_safe_artifact_targets(
        dataset, manifest_file, tokenizer_file, checkpoint_file, report_file
    )

    approved_manifest = load_manifest(manifest_file)
    approved_manifest.assert_trainable()
    config = model_config or ModelConfig()
    train_config = training_config or TrainingConfig()
    _assert_chat_context(config)
    prepared = prepare_pretraining_dataset(
        manifest_file,
        dataset,
        tokenizer_path=tokenizer_file,
        validation_fraction=validation_fraction,
        seed=train_config.seed,
        vocab_size=config.vocab_size,
        model_vocab_size=config.vocab_size,
        min_tokens=min_tokens,
    )

    model = MessinhoTransformer(config, seed=train_config.seed)
    training_result = train_model(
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
        "schema_version": "messinho-pretraining-run-v1",
        "status": "completed",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "provider_independent": True,
        "external_provider_calls": 0,
        "objective": "causal_language_model_pretraining",
        "dataset": {
            "dataset_id": prepared.metadata["dataset_id"],
            "dataset_version": prepared.metadata["dataset_version"],
            "sha256": prepared.metadata["dataset_sha256"],
            "record_count": prepared.metadata["record_count"],
            "approximate_whitespace_tokens": prepared.metadata["approximate_whitespace_tokens"],
            "exact_token_count": prepared.metadata["exact_token_count"],
            "minimum_exact_tokens": prepared.metadata["minimum_exact_tokens"],
            "language_counts": prepared.metadata["language_counts"],
            "language_token_counts": prepared.metadata["language_token_counts"],
            "approximate_whitespace_tokens_by_language": prepared.metadata["approximate_whitespace_tokens_by_language"],
            "exact_token_counts_by_language": prepared.metadata["exact_token_counts_by_language"],
            "train_exact_token_counts_by_language": prepared.metadata["train_exact_token_counts_by_language"],
            "validation_exact_token_counts_by_language": prepared.metadata["validation_exact_token_counts_by_language"],
            "train_language_counts": prepared.metadata["train_language_counts"],
            "validation_language_counts": prepared.metadata["validation_language_counts"],
            "train_language_token_counts": prepared.metadata["train_language_token_counts"],
            "validation_language_token_counts": prepared.metadata["validation_language_token_counts"],
            "source_dataset_counts": prepared.metadata["source_dataset_counts"],
            "source_language_tag_counts": prepared.metadata["source_language_tag_counts"],
            "near_duplicate_screening": prepared.metadata["near_duplicate_screening"],
            "train_document_count": prepared.metadata["train_document_count"],
            "validation_document_count": prepared.metadata["validation_document_count"],
            "split_before_tokenization": prepared.metadata["split_before_tokenization"],
            "language_stratified_split": prepared.metadata["language_stratified_split"],
            "tokenizer_trained_on": prepared.metadata["tokenizer_trained_on"],
            "rights_status": approved_manifest.rights_status.value,
            "record_level_rights_required": approved_manifest.record_level_rights_required,
            "personal_data": approved_manifest.contains_personal_data,
            "source_name": approved_manifest.source_name,
            "source_uri": approved_manifest.source_uri,
            "provenance": approved_manifest.provenance,
            "license_name": approved_manifest.license_name,
            "license_evidence_uri": approved_manifest.license_evidence_uri,
            "approved_by": approved_manifest.approved_by,
            "approval_reference": approved_manifest.approval_reference,
            "language_tags": list(approved_manifest.language_tags),
            "content_review_required": prepared.metadata["content_review_required"],
            "language_review_required": prepared.metadata["language_review_required"],
            "privacy_review_required": prepared.metadata["privacy_review_required"],
        },
        "tokenizer": {
            "path": str(tokenizer_file),
            "sha256": prepared.metadata["tokenizer_sha256"],
            "vocab_size": prepared.metadata["tokenizer_vocab_size"],
        },
        "model_config": config.__dict__,
        "training_config": train_config.__dict__,
        "device": device,
        "training_result": training_result,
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
            seed=args.seed,
            batch_size=args.batch_size,
            max_steps=args.max_steps,
        )
        report = run_governed_pretraining(
            args.dataset,
            args.manifest,
            args.tokenizer,
            args.checkpoint,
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
