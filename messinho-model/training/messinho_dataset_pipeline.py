"""Rights-gated dataset preparation for the project-owned MESSINHO model.

This module prepares caller-supplied JSONL documents for the existing training
pipeline. It never downloads data, starts training, or persists raw documents.
"""
from __future__ import annotations

from dataclasses import dataclass
import hashlib
import io
import json
from pathlib import Path
from typing import Any, BinaryIO

from messinho_dataset_manifest import load_manifest, open_file_snapshot, sha256_file
from messinho_dataset_schema import (
    ALLOWED_RECORD_FIELDS,
    loads_json_strict,
    record_metadata_errors,
)
from messinho_tokenizer import MessinhoTokenizer
from messinho_training import split_documents

MAX_DATASET_BYTES = 64 * 1024 * 1024
MAX_DOCUMENT_CHARS = 100_000


@dataclass(frozen=True)
class PreparedDataset:
    train_sequences: list[list[int]]
    validation_sequences: list[list[int]]
    tokenizer: MessinhoTokenizer
    metadata: dict[str, Any]


def _read_jsonl_documents(
    snapshot: BinaryIO, *, require_source_metadata: bool = False
) -> list[str]:
    documents: list[str] = []
    stream = io.TextIOWrapper(snapshot, encoding="utf-8", errors="strict")
    try:
        for line_number, line in enumerate(stream, start=1):
            if not line.strip():
                continue
            try:
                record = loads_json_strict(line)
            except (json.JSONDecodeError, ValueError) as exc:
                raise ValueError(f"invalid JSONL record at line {line_number}: {exc}") from exc
            if not isinstance(record, dict):
                raise ValueError(f"record at line {line_number} must be a JSON object")
            unexpected = set(record) - ALLOWED_RECORD_FIELDS
            if unexpected:
                raise ValueError(
                    f"record at line {line_number} contains unsupported fields: "
                    + ",".join(sorted(unexpected))
                )
            errors = record_metadata_errors(
                record, require_source_metadata=require_source_metadata
            )
            if errors:
                raise ValueError(
                    f"record at line {line_number} failed governance: {','.join(errors)}"
                )
            text = record["text"]
            if len(text) > MAX_DOCUMENT_CHARS:
                raise ValueError(f"record at line {line_number} exceeds the document size limit")
            documents.append(text)
    finally:
        stream.detach()
    if len(documents) < 2:
        raise ValueError("at least two non-empty documents are required")
    return documents

def prepare_training_dataset(
    manifest_path: str | Path,
    dataset_path: str | Path,
    *,
    tokenizer_path: str | Path | None = None,
    validation_fraction: float = 0.1,
    seed: int = 17,
    vocab_size: int = 4096,
    min_frequency: int = 2,
    model_vocab_size: int = 4096,
    min_tokens: int = 0,
) -> PreparedDataset:
    """Verify rights, split documents and enforce an optional exact tokenizer-token floor."""
    if type(min_tokens) is not int or min_tokens < 0:
        raise ValueError("min_tokens must be a non-negative integer")
    manifest = load_manifest(manifest_path)
    manifest.assert_trainable()

    dataset_file = Path(dataset_path)
    with open_file_snapshot(
        dataset_file,
        max_bytes=MAX_DATASET_BYTES,
        description="training dataset",
    ) as (snapshot, actual_hash, _dataset_size):
        if actual_hash != manifest.content_sha256:
            raise ValueError("dataset content hash does not match the approved manifest")
        documents = _read_jsonl_documents(
            snapshot,
            require_source_metadata=manifest.record_level_rights_required,
        )
    if len(documents) != manifest.record_count:
        raise ValueError("dataset record count does not match the approved manifest")
    if vocab_size < 259 or vocab_size > model_vocab_size:
        raise ValueError("tokenizer vocabulary must fit the configured model vocabulary")

    train_documents, validation_documents = split_documents(
        documents, validation_fraction=validation_fraction, seed=seed
    )
    # Fit the tokenizer only on training documents. Validation text must not
    # influence vocabulary merges or any other learned preprocessing state.
    tokenizer = MessinhoTokenizer.train(
        train_documents, vocab_size=vocab_size, min_frequency=min_frequency
    )
    if tokenizer.vocab_size > model_vocab_size:
        raise ValueError("trained tokenizer exceeds the model vocabulary")

    train_sequences = [tokenizer.encode(text, add_bos=True, add_eos=True)
                       for text in train_documents]
    validation_sequences = [tokenizer.encode(text, add_bos=True, add_eos=True)
                            for text in validation_documents]
    if not train_sequences or not validation_sequences:
        raise ValueError("prepared train and validation splits must both be non-empty")

    # Count corpus tokens with the fitted project tokenizer, excluding the
    # per-document BOS/EOS framing tokens. Whitespace counts are only estimates.
    exact_token_count = sum(
        len(sequence) - 2 for sequence in train_sequences + validation_sequences
    )
    if exact_token_count < min_tokens:
        raise PermissionError(
            "training corpus is below the minimum exact MESSINHO tokenizer-token gate"
        )

    tokenizer_payload = json.dumps(
        tokenizer.to_dict(), ensure_ascii=False, sort_keys=True, separators=(",", ":")
    ).encode("utf-8")
    tokenizer_hash = hashlib.sha256(tokenizer_payload).hexdigest()
    if tokenizer_path is not None:
        tokenizer.save(tokenizer_path)
        tokenizer_hash = sha256_file(tokenizer_path)

    metadata = {
        "status": "prepared_only",
        "dataset_id": manifest.dataset_id,
        "dataset_version": manifest.version,
        "dataset_sha256": actual_hash,
        "record_count": len(documents),
        "exact_token_count": exact_token_count,
        "minimum_exact_tokens": min_tokens,
        "train_document_count": len(train_documents),
        "validation_document_count": len(validation_documents),
        "validation_fraction": validation_fraction,
        "split_seed": seed,
        "split_before_tokenization": True,
        "tokenizer_trained_on": "train_split_only",
        "tokenizer_vocab_size": tokenizer.vocab_size,
        "tokenizer_sha256": tokenizer_hash,
        "personal_data": False,
        "record_level_rights_required": manifest.record_level_rights_required,
        "training_started": False,
    }
    return PreparedDataset(
        train_sequences=train_sequences,
        validation_sequences=validation_sequences,
        tokenizer=tokenizer,
        metadata=metadata,
    )
