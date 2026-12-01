"""Export a deterministic, read-only human review queue for MESSINHO JSONL drafts.

The exporter never edits source datasets, changes review metadata, approves rights, or
starts training. It creates a CSV worksheet for qualified human reviewers.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import os
import sys
import tempfile
from pathlib import Path
from typing import Any

from messinho_dataset_schema import loads_json_strict
from messinho_dataset_manifest import open_file_snapshot

MAX_REVIEW_DATASET_BYTES = 64 * 1024 * 1024
MAX_REVIEW_WORKSHEET_BYTES = 64 * 1024 * 1024

FIELDS = (
    "record_id",
    "record_sha256",
    "record_hash_algorithm",
    "text_sha256",
    "source",
    "line_number",
    "language_profile",
    "task_category",
    "review_status",
    "reviewed_by",
    "review_reference",
    "reviewed_at",
    "review_result",
    "review_notes",
    "language_review_status",
    "language_reviewed_by",
    "language_review_reference",
    "language_reviewed_at",
    "language_review_result",
    "language_review_notes",
    "privacy_review_status",
    "privacy_reviewed_by",
    "privacy_review_reference",
    "privacy_reviewed_at",
    "privacy_review_result",
    "privacy_review_notes",
    "source_rights_status",
    "source_dataset_id",
    "source_record_id",
    "source_language_tag",
    "source_uri",
    "source_license_identifiers",
    "source_license_evidence_uri",
    "source_attribution",
    "source_approved_by",
    "source_approval_reference",
    "source_rights_reviewed_at",
    "source_rights_review_result",
    "source_rights_review_notes",
    "review_text",
)


def _csv_value(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, (list, dict)):
        return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return str(value)


def _spreadsheet_safe_cell(value: Any) -> Any:
    """Keep untrusted text cells from being evaluated as spreadsheet formulas."""
    if not isinstance(value, str) or not value:
        return value

    # Spreadsheet applications may ignore leading whitespace/control characters
    # before interpreting a formula. Prefix the original cell with an apostrophe
    # when its first meaningful character is a formula trigger.
    index = 0
    while index < len(value) and (
        value[index].isspace()
        or ord(value[index]) < 0x20
        or value[index] == "\ufeff"
    ):
        index += 1
    if index < len(value) and value[index] in "=+-@":
        return "'" + value
    return value


def load_dataset_snapshot(
    dataset_path: str | Path,
) -> tuple[list[tuple[int, dict[str, Any]]], str, int]:
    """Parse one bounded immutable snapshot and return its exact content digest."""
    path = Path(dataset_path)
    source = path.as_posix()
    with open_file_snapshot(
        path,
        max_bytes=MAX_REVIEW_DATASET_BYTES,
        description="review dataset",
    ) as (snapshot, digest, size_bytes):
        payload = snapshot.read()

    try:
        text = payload.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise ValueError(f"review dataset is not valid UTF-8: {source}") from exc

    records: list[tuple[int, dict[str, Any]]] = []
    for line_number, raw_line in enumerate(text.splitlines(), 1):
        if not raw_line.strip():
            continue
        try:
            record = loads_json_strict(raw_line)
        except (json.JSONDecodeError, ValueError) as exc:
            raise ValueError(
                f"invalid JSONL in {source} at line {line_number}: {exc}"
            ) from exc
        if not isinstance(record, dict):
            raise ValueError(
                f"record in {source} at line {line_number} must be a JSON object"
            )
        text_value = record.get("text", "")
        if not isinstance(text_value, str) or not text_value.strip():
            raise ValueError(
                f"record in {source} at line {line_number} has no non-empty text"
            )
        records.append((line_number, record))
    return records, digest, size_bytes


def build_rows_from_records(
    records_with_lines: list[tuple[int, dict[str, Any]]],
    source: str,
) -> list[dict[str, Any]]:
    """Build deterministic review identities from already parsed snapshot records."""
    rows: list[dict[str, Any]] = []
    for line_number, record in records_with_lines:
        text_value = record["text"]
        canonical_record = json.dumps(
            record, ensure_ascii=False, sort_keys=True, separators=(",", ":")
        ).encode("utf-8")
        record_sha256 = hashlib.sha256(canonical_record).hexdigest()
        text_sha256 = hashlib.sha256(text_value.encode("utf-8")).hexdigest()
        identity = f"{source}\n{line_number}\n{record_sha256}".encode("utf-8")
        record_id = hashlib.sha256(identity).hexdigest()[:16]
        rows.append({
            "record_id": record_id,
            "record_sha256": record_sha256,
            "record_hash_algorithm": "sha256-canonical-json-v1",
            "text_sha256": text_sha256,
            "source": source,
            "line_number": line_number,
            "language_profile": record.get("language_profile", ""),
            "task_category": record.get("task_category", ""),
            "review_status": record.get("review_status", "missing"),
            "reviewed_by": record.get("reviewed_by", ""),
            "review_reference": record.get("review_reference", ""),
            "reviewed_at": record.get("reviewed_at", ""),
            "review_result": record.get("review_result", ""),
            "review_notes": record.get("review_notes", ""),
            "language_review_status": record.get("language_review_status", "missing"),
            "language_reviewed_by": record.get("language_reviewed_by", ""),
            "language_review_reference": record.get("language_review_reference", ""),
            "language_reviewed_at": record.get("language_reviewed_at", ""),
            "language_review_result": record.get("language_review_result", ""),
            "language_review_notes": record.get("language_review_notes", ""),
            "privacy_review_status": record.get("privacy_review_status", "missing"),
            "privacy_reviewed_by": record.get("privacy_reviewed_by", ""),
            "privacy_review_reference": record.get("privacy_review_reference", ""),
            "privacy_reviewed_at": record.get("privacy_reviewed_at", ""),
            "privacy_review_result": record.get("privacy_review_result", ""),
            "privacy_review_notes": record.get("privacy_review_notes", ""),
            "source_rights_status": record.get("source_rights_status", "missing"),
            "source_dataset_id": record.get("source_dataset_id", ""),
            "source_record_id": record.get("source_record_id", ""),
            "source_language_tag": record.get("source_language_tag", ""),
            "source_uri": record.get("source_uri", ""),
            "source_license_identifiers": _csv_value(record.get("source_license_identifiers")),
            "source_license_evidence_uri": record.get("source_license_evidence_uri", ""),
            "source_attribution": record.get("source_attribution", ""),
            "source_approved_by": record.get("source_approved_by", ""),
            "source_approval_reference": record.get("source_approval_reference", ""),
            "source_rights_reviewed_at": record.get("source_rights_reviewed_at", ""),
            "source_rights_review_result": record.get("source_rights_review_result", ""),
            "source_rights_review_notes": record.get("source_rights_review_notes", ""),
            "review_text": text_value,
        })
    return rows


def build_rows(dataset_paths: list[Path]) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for dataset_path in dataset_paths:
        records_with_lines, _digest, _size_bytes = load_dataset_snapshot(dataset_path)
        rows.extend(build_rows_from_records(records_with_lines, dataset_path.as_posix()))
    return rows

def write_csv(
    rows: list[dict[str, Any]],
    output: Path | None,
    *,
    overwrite: bool = False,
) -> None:
    safe_rows = (
        {
            field: _spreadsheet_safe_cell(row.get(field, ""))
            for field in FIELDS
        }
        for row in rows
    )

    if output is None:
        writer = csv.DictWriter(sys.stdout, fieldnames=FIELDS, lineterminator="\n")
        writer.writeheader()
        writer.writerows(safe_rows)
        return

    target = Path(output)
    if target.is_symlink():
        raise ValueError(f"refusing to write through a symbolic link: {target}")
    if target.exists() and not overwrite:
        raise FileExistsError(
            f"refusing to overwrite existing review worksheet: {target}; "
            "pass overwrite=True or --overwrite to replace it"
        )
    if not target.parent.is_dir():
        raise FileNotFoundError(f"output directory does not exist: {target.parent}")

    # Stage in the same directory. os.replace atomically replaces the destination
    # itself (never follows a destination symlink); os.link provides atomic
    # no-clobber creation for the default mode, including broken-symlink targets.
    temporary_path: Path | None = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="w",
            encoding="utf-8",
            newline="",
            dir=target.parent,
            prefix=f".{target.name}.",
            suffix=".tmp",
            delete=False,
        ) as stream:
            temporary_path = Path(stream.name)
            os.chmod(temporary_path, 0o600)
            writer = csv.DictWriter(stream, fieldnames=FIELDS, lineterminator="\n")
            writer.writeheader()
            writer.writerows(safe_rows)
            stream.flush()
            os.fsync(stream.fileno())

        if overwrite:
            os.replace(temporary_path, target)
            temporary_path = None
        else:
            os.link(temporary_path, target)
    finally:
        if temporary_path is not None:
            temporary_path.unlink(missing_ok=True)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset", type=Path, action="append", required=True,
                        help="JSONL draft; repeat to combine multiple review queues")
    parser.add_argument("--output", type=Path,
                        help="optional CSV destination; defaults to standard output")
    parser.add_argument("--overwrite", action="store_true",
                        help="replace an existing output worksheet explicitly")
    args = parser.parse_args()
    try:
        rows = build_rows(args.dataset)
        write_csv(rows, args.output, overwrite=args.overwrite)
    except (OSError, ValueError) as exc:
        print(f"review queue export failed: {exc}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
