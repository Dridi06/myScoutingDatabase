"""Read-only readiness audit for a collection of MESSINHO dataset batches.

Partial language batches may be combined for coverage accounting, but every
component keeps its own rights, provenance, privacy and record-review gates.
This module never edits data, approves records, downloads sources or trains.
"""
from __future__ import annotations

import argparse
import json
import sys
from collections import Counter
from pathlib import Path
from typing import Iterable

from messinho_corpus_readiness import DEFAULT_MIN_TOKENS, audit, load_records, normalize_record
from messinho_dataset_schema import LANGUAGE_PROFILES, TASK_CATEGORIES

_COMPONENT_COVERAGE_REASONS = (
    "missing_language_profiles:",
    "missing_observed_language_profiles:",
    "missing_task_categories:",
    "missing_language_task_pairs:",
    "below_minimum_tokens:",
)


def audit_collection(
    entries: Iterable[tuple[str | Path, str | Path]],
    min_tokens: int = DEFAULT_MIN_TOKENS,
) -> dict:
    """Audit several independently governed batches as one proposed corpus.

    Rights/provenance/review/hash checks remain per dataset. Only coverage and
    minimum-size checks are aggregated across batches. Duplicate dataset IDs,
    duplicate records across batches and incomplete global coverage are blocked.
    """
    if type(min_tokens) is not int or min_tokens < 1:
        raise ValueError("min_tokens must be a positive integer")
    normalized_entries = [(Path(dataset), Path(manifest)) for dataset, manifest in entries]
    if not normalized_entries:
        raise ValueError("at least one dataset/manifest pair is required")

    dataset_ids: set[str] = set()
    seen_records: dict[str, str] = {}
    language_counts: Counter[str] = Counter()
    category_counts: Counter[str] = Counter()
    language_task_counts: Counter[str] = Counter()
    language_tokens: Counter[str] = Counter()
    category_tokens: Counter[str] = Counter()
    language_task_tokens: Counter[str] = Counter()
    declared_languages: set[str] = set()
    failures: list[str] = []
    dataset_reports: list[dict] = []
    total_records = 0
    total_tokens = 0
    within_dataset_duplicates = 0
    cross_dataset_duplicates = 0

    for dataset_path, manifest_path in normalized_entries:
        component = audit(dataset_path, manifest_path, min_tokens=0)
        raw_dataset_id = component.get("dataset_id")
        dataset_id = raw_dataset_id if isinstance(raw_dataset_id, str) and raw_dataset_id.strip() else dataset_path.name
        if isinstance(raw_dataset_id, str) and raw_dataset_id.strip():
            if raw_dataset_id in dataset_ids:
                failures.append(f"duplicate_dataset_id:{raw_dataset_id}")
            dataset_ids.add(raw_dataset_id)

        component_failures = [
            reason for reason in component["blocking_reasons"]
            if not reason.startswith(_COMPONENT_COVERAGE_REASONS)
        ]
        for reason in component_failures:
            failures.append(f"dataset:{dataset_id}:{reason}")

        records = load_records(dataset_path)
        for record in records:
            normalized_text = normalize_record(record["text"])
            previous_dataset = seen_records.get(normalized_text)
            if previous_dataset is None:
                seen_records[normalized_text] = dataset_id
            elif previous_dataset != dataset_id:
                cross_dataset_duplicates += 1

        declared_languages.update(component["declared_language_profiles"])
        language_counts.update(component["observed_language_counts"])
        category_counts.update(component["observed_task_category_counts"])
        language_task_counts.update(component["observed_language_task_counts"])
        language_tokens.update(component["approximate_whitespace_tokens_by_language"])
        category_tokens.update(component["approximate_whitespace_tokens_by_task_category"])
        language_task_tokens.update(component["approximate_whitespace_tokens_by_language_task"])

        total_records += component["record_count"]
        total_tokens += component["approximate_whitespace_tokens"]
        within_dataset_duplicates += component["duplicate_records"]
        dataset_reports.append({
            "dataset_id": raw_dataset_id,
            "dataset_path": str(dataset_path),
            "manifest_path": str(manifest_path),
            "record_count": component["record_count"],
            "approximate_whitespace_tokens": component["approximate_whitespace_tokens"],
            "rights_status": component["rights_status"],
            "content_sha256": component["content_sha256"],
            "governance_blocking_reasons": component_failures,
            "governance_passed": not component_failures,
        })

    missing_declared_languages = sorted(set(LANGUAGE_PROFILES) - declared_languages)
    missing_observed_languages = sorted(set(LANGUAGE_PROFILES) - set(language_counts))
    missing_categories = sorted(set(TASK_CATEGORIES) - set(category_counts))
    missing_pairs = [
        f"{language}:{category}"
        for language in LANGUAGE_PROFILES
        for category in TASK_CATEGORIES
        if language_task_counts[f"{language}:{category}"] == 0
    ]

    if missing_declared_languages:
        failures.append("missing_declared_language_profiles:" + ",".join(missing_declared_languages))
    if missing_observed_languages:
        failures.append("missing_observed_language_profiles:" + ",".join(missing_observed_languages))
    if missing_categories:
        failures.append("missing_task_categories:" + ",".join(missing_categories))
    if missing_pairs:
        failures.append("missing_language_task_pairs:" + ",".join(missing_pairs))
    if within_dataset_duplicates:
        failures.append(f"duplicate_records_within_datasets:{within_dataset_duplicates}")
    if cross_dataset_duplicates:
        failures.append(f"duplicate_records_across_datasets:{cross_dataset_duplicates}")
    if total_tokens < min_tokens:
        failures.append(f"below_minimum_tokens:{total_tokens}<{min_tokens}")
    if total_records == 0:
        failures.append("empty_collection")

    # Preserve order while removing repeated component messages.
    blocking_reasons = list(dict.fromkeys(failures))
    return {
        "trainable": not blocking_reasons,
        "dataset_count": len(normalized_entries),
        "dataset_ids": sorted(dataset_ids),
        "record_count": total_records,
        "approximate_whitespace_tokens": total_tokens,
        "minimum_tokens": min_tokens,
        "declared_language_profiles": sorted(declared_languages),
        "observed_language_counts": dict(sorted(language_counts.items())),
        "approximate_whitespace_tokens_by_language": dict(sorted(language_tokens.items())),
        "missing_declared_language_profiles": missing_declared_languages,
        "missing_observed_language_profiles": missing_observed_languages,
        "observed_task_category_counts": dict(sorted(category_counts.items())),
        "approximate_whitespace_tokens_by_task_category": dict(sorted(category_tokens.items())),
        "missing_task_categories": missing_categories,
        "observed_language_task_counts": dict(sorted(language_task_counts.items())),
        "approximate_whitespace_tokens_by_language_task": dict(sorted(language_task_tokens.items())),
        "missing_language_task_pairs": missing_pairs,
        "duplicate_records_within_datasets": within_dataset_duplicates,
        "duplicate_records_across_datasets": cross_dataset_duplicates,
        "datasets": dataset_reports,
        "blocking_reasons": blocking_reasons,
        "note": "Token counts are whitespace estimates, not exact counts from the MESSINHO tokenizer. Every component dataset must independently pass its rights and record-review gates.",
    }


def _parse_dataset_manifest(value: str) -> tuple[Path, Path]:
    dataset, separator, manifest = value.partition("=")
    if not separator or not dataset.strip() or not manifest.strip():
        raise argparse.ArgumentTypeError(
            "expected DATASET=MANIFEST, with both paths non-empty"
        )
    return Path(dataset.strip()), Path(manifest.strip())


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--dataset-manifest",
        action="append",
        type=_parse_dataset_manifest,
        required=True,
        metavar="DATASET=MANIFEST",
        help="one governed JSONL dataset and its manifest; repeat for additional batches",
    )
    parser.add_argument("--min-tokens", type=int, default=DEFAULT_MIN_TOKENS)
    parser.add_argument(
        "--require-trainable",
        action="store_true",
        help="exit non-zero unless every collection gate passes",
    )
    args = parser.parse_args()
    if args.min_tokens < 1:
        parser.error("--min-tokens must be positive")
    try:
        report = audit_collection(args.dataset_manifest, args.min_tokens)
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        print(json.dumps({"trainable": False, "error": str(exc)}, ensure_ascii=False, indent=2))
        return 2
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 1 if args.require_trainable and not report["trainable"] else 0


if __name__ == "__main__":
    sys.exit(main())
