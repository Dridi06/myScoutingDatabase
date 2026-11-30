"""Read-only readiness audit for a MESSINHO training corpus.

This tool never changes manifests, approves data, downloads sources, or starts training.
It checks dataset-level rights/provenance and per-record language, task and human-review
metadata before reporting a corpus as trainable.
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import re
import sys
import unicodedata
from collections import Counter
from pathlib import Path
from typing import Any, BinaryIO

from messinho_dataset_manifest import (
    MAX_DATASET_SNAPSHOT_BYTES,
    MAX_MANIFEST_BYTES,
    open_file_snapshot,
)
from messinho_dataset_schema import (
    LANGUAGE_PROFILES,
    TASK_CATEGORIES,
    record_metadata_errors,
    loads_json_strict,
)

REQUIRED_LANGUAGES = LANGUAGE_PROFILES
DEFAULT_MIN_TOKENS = 5_000_000


def sha256_file(path: Path) -> str:
    with open_file_snapshot(
        path,
        max_bytes=MAX_DATASET_SNAPSHOT_BYTES,
        description="dataset",
    ) as (_snapshot, digest, _size):
        return digest

def normalize_record(value: str) -> str:
    return " ".join(unicodedata.normalize("NFKC", value).casefold().split())


def _load_records_from_snapshot(snapshot: BinaryIO) -> list[dict[str, Any]]:
    records = []
    stream = io.TextIOWrapper(snapshot, encoding="utf-8", errors="strict")
    try:
        for line_number, line in enumerate(stream, 1):
            if not line.strip():
                continue
            try:
                item = loads_json_strict(line)
            except (json.JSONDecodeError, ValueError) as exc:
                raise ValueError(f"invalid JSONL at line {line_number}: {exc}") from exc
            if not isinstance(item, dict) or not isinstance(item.get("text"), str) or not item["text"].strip():
                raise ValueError(f"line {line_number} must be an object with non-empty text")
            records.append(item)
    finally:
        stream.detach()
    return records


def load_records(path: Path) -> list[dict[str, Any]]:
    with open_file_snapshot(
        path,
        max_bytes=MAX_DATASET_SNAPSHOT_BYTES,
        description="dataset",
    ) as (snapshot, _digest, _size):
        return _load_records_from_snapshot(snapshot)

def audit(dataset_path: Path, manifest_path: Path, min_tokens: int = DEFAULT_MIN_TOKENS) -> dict[str, Any]:
    with open_file_snapshot(
        manifest_path,
        max_bytes=MAX_MANIFEST_BYTES,
        description="dataset manifest",
    ) as (manifest_snapshot, _manifest_hash, _manifest_size):
        manifest_payload = manifest_snapshot.read().decode("utf-8", errors="strict")
    manifest = loads_json_strict(manifest_payload)
    if not isinstance(manifest, dict):
        raise ValueError("dataset manifest must be a JSON object")

    with open_file_snapshot(
        dataset_path,
        max_bytes=MAX_DATASET_SNAPSHOT_BYTES,
        description="dataset",
    ) as (dataset_snapshot, actual_hash, _dataset_size):
        records = _load_records_from_snapshot(dataset_snapshot)
    failures: list[str] = []

    if manifest.get("content_sha256") != actual_hash:
        failures.append("content_sha256_mismatch")
    declared_record_count = manifest.get("record_count")
    if type(declared_record_count) is not int or declared_record_count < 0:
        failures.append("invalid_record_count")
    elif declared_record_count != len(records):
        failures.append("record_count_mismatch")

    required_metadata = (
        "dataset_id", "version", "source_name", "source_uri", "provenance",
        "license_name", "license_evidence_uri",
    )
    for field in required_metadata:
        if not isinstance(manifest.get(field), str) or not manifest[field].strip():
            failures.append(f"missing_metadata:{field}")

    record_level_rights_required = manifest.get("record_level_rights_required", False)
    if not isinstance(record_level_rights_required, bool):
        failures.append("invalid_record_level_rights_required")
        record_level_rights_required = False

    rights_status = manifest.get("rights_status", "pending")
    if rights_status != "approved":
        failures.append(f"rights_status:{rights_status}")
    if manifest.get("contains_personal_data") is not False:
        failures.append("personal_data_not_cleared")
    approved_by = manifest.get("approved_by")
    if not isinstance(approved_by, str) or not approved_by.strip():
        failures.append("missing_approver")
    approval_reference = manifest.get("approval_reference")
    if not isinstance(approval_reference, str) or not approval_reference.strip():
        failures.append("missing_approval_reference")

    raw_language_tags = manifest.get("language_tags")
    if (
        not isinstance(raw_language_tags, list)
        or any(not isinstance(language, str) or not language.strip()
               for language in raw_language_tags)
    ):
        failures.append("invalid_language_tags")
        declared_languages: set[str] = set()
    else:
        declared_languages = set(raw_language_tags)
        if len(declared_languages) != len(raw_language_tags):
            failures.append("duplicate_language_profiles")
    unsupported_languages = sorted(declared_languages - set(REQUIRED_LANGUAGES))
    if unsupported_languages:
        failures.append("unsupported_language_profiles:" + ",".join(unsupported_languages))
    missing_declared_languages = sorted(set(REQUIRED_LANGUAGES) - declared_languages)
    if missing_declared_languages:
        failures.append("missing_language_profiles:" + ",".join(missing_declared_languages))

    task_counts: Counter[str] = Counter()
    language_counts: Counter[str] = Counter()
    category_counts: Counter[str] = Counter()
    language_task_counts: Counter[tuple[str, str]] = Counter()
    language_token_counts: Counter[str] = Counter()
    category_token_counts: Counter[str] = Counter()
    language_task_token_counts: Counter[tuple[str, str]] = Counter()
    record_errors: Counter[str] = Counter()
    seen: set[str] = set()
    duplicates = 0
    approximate_tokens = 0
    missing_task_labels = 0

    for record in records:
        content = record["text"]
        record_token_estimate = len(content.split())
        approximate_tokens += record_token_estimate
        first_line = content.splitlines()[0] if content.splitlines() else ""
        match = re.match(r"\s*TASK:\s*([a-zA-Z0-9_.-]+)", first_line)
        if match:
            task_label = match.group(1)
            task_counts[task_label] += 1
            if task_label.split(".", 1)[0] != record.get("task_category"):
                record_errors["task_label_category_mismatch"] += 1
        else:
            missing_task_labels += 1

        profile = record.get("language_profile")
        if profile in REQUIRED_LANGUAGES:
            language_counts[profile] += 1
            language_token_counts[profile] += record_token_estimate
            if profile not in declared_languages:
                record_errors["record_language_not_declared"] += 1
        category = record.get("task_category")
        if category in TASK_CATEGORIES:
            category_counts[category] += 1
            category_token_counts[category] += record_token_estimate
            if profile in REQUIRED_LANGUAGES:
                language_task_counts[(profile, category)] += 1
                language_task_token_counts[(profile, category)] += record_token_estimate

        for error in record_metadata_errors(
            record, require_source_metadata=record_level_rights_required
        ):
            record_errors[error] += 1

        normalized = normalize_record(content)
        if normalized in seen:
            duplicates += 1
        seen.add(normalized)

    missing_observed_languages = sorted(set(REQUIRED_LANGUAGES) - set(language_counts))
    if missing_observed_languages:
        failures.append("missing_observed_language_profiles:" + ",".join(missing_observed_languages))
    missing_task_categories = sorted(set(TASK_CATEGORIES) - set(category_counts))
    if missing_task_categories:
        failures.append("missing_task_categories:" + ",".join(missing_task_categories))
    missing_language_task_pairs = [
        f"{language}:{category}"
        for language in REQUIRED_LANGUAGES
        for category in TASK_CATEGORIES
        if language_task_counts[(language, category)] == 0
    ]
    if missing_language_task_pairs:
        failures.append("missing_language_task_pairs:" + ",".join(missing_language_task_pairs))
    for code, count in sorted(record_errors.items()):
        failures.append(f"record_validation:{code}:{count}")

    if duplicates:
        failures.append(f"duplicate_records:{duplicates}")
    if missing_task_labels:
        failures.append(f"records_missing_task_labels:{missing_task_labels}")
    if approximate_tokens < min_tokens:
        failures.append(f"below_minimum_tokens:{approximate_tokens}<{min_tokens}")
    if not records:
        failures.append("empty_dataset")

    return {
        "dataset_id": manifest.get("dataset_id"),
        "dataset_path": str(dataset_path),
        "rights_status": rights_status,
        "record_level_rights_required": record_level_rights_required,
        "record_count": len(records),
        "manifest_record_count": manifest.get("record_count"),
        "approximate_whitespace_tokens": approximate_tokens,
        "minimum_tokens": min_tokens,
        "content_sha256": actual_hash,
        "declared_language_profiles": sorted(declared_languages),
        "observed_language_counts": dict(sorted(language_counts.items())),
        "approximate_whitespace_tokens_by_language": dict(sorted(language_token_counts.items())),
        "missing_declared_language_profiles": missing_declared_languages,
        "missing_observed_language_profiles": missing_observed_languages,
        "observed_task_category_counts": dict(sorted(category_counts.items())),
        "approximate_whitespace_tokens_by_task_category": dict(sorted(category_token_counts.items())),
        "missing_task_categories": missing_task_categories,
        "observed_language_task_counts": {
            f"{language}:{category}": count
            for (language, category), count in sorted(language_task_counts.items())
        },
        "approximate_whitespace_tokens_by_language_task": {
            f"{language}:{category}": count
            for (language, category), count in sorted(language_task_token_counts.items())
        },
        "missing_language_task_pairs": missing_language_task_pairs,
        "task_counts": dict(sorted(task_counts.items())),
        "record_validation_errors": dict(sorted(record_errors.items())),
        "duplicate_records": duplicates,
        "records_missing_task_labels": missing_task_labels,
        "trainable": not failures,
        "blocking_reasons": failures,
        "note": "Token count is a whitespace estimate, not the model tokenizer's exact count.",
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset", type=Path, required=True)
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--min-tokens", type=int, default=DEFAULT_MIN_TOKENS)
    parser.add_argument("--require-trainable", action="store_true",
                        help="exit non-zero unless every training gate passes")
    args = parser.parse_args()
    if args.min_tokens < 1:
        parser.error("--min-tokens must be positive")
    try:
        report = audit(args.dataset, args.manifest, args.min_tokens)
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        print(json.dumps({"trainable": False, "error": str(exc)}, ensure_ascii=False, indent=2))
        return 2
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 1 if args.require_trainable and not report["trainable"] else 0


if __name__ == "__main__":
    sys.exit(main())
