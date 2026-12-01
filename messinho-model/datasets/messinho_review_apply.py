"""Safely validate and apply human MESSINHO review worksheets to a new dataset copy.

This module never edits the source JSONL or manifest. Validation is read-only by
default. Writing a separate candidate JSONL requires an explicit --apply flag.
The imported review evidence is human-entered metadata, not cryptographic proof
of reviewer identity or legal authorization.
"""
from __future__ import annotations

import argparse
import csv
from datetime import datetime
import io
import json
import os
import sys
import threading
from pathlib import Path
from typing import Any

from messinho_dataset_manifest import open_file_snapshot
from messinho_dataset_schema import normalize_source_license_identifier
from messinho_review_queue import (
    FIELDS,
    MAX_REVIEW_WORKSHEET_BYTES,
    _spreadsheet_safe_cell,
    build_rows_from_records,
    load_dataset_snapshot,
)

CONTENT_STATUSES = frozenset({"pending_review", "approved", "rejected"})
LANGUAGE_STATUSES = CONTENT_STATUSES
PRIVACY_STATUSES = frozenset({"pending_review", "cleared", "rejected"})
SOURCE_RIGHTS_STATUSES = frozenset({"missing", "pending", "approved", "rejected"})

GATE_FIELDS = {
    "review_status": ("reviewed_by", "review_reference", "reviewed_at"),
    "language_review_status": (
        "language_reviewed_by", "language_review_reference", "language_reviewed_at"
    ),
    "privacy_review_status": (
        "privacy_reviewed_by", "privacy_review_reference", "privacy_reviewed_at"
    ),
}
REVIEW_UPDATE_FIELDS = (
    "review_status", "reviewed_by", "review_reference",
    "reviewed_at", "review_result", "review_notes",
    "language_review_status", "language_reviewed_by", "language_review_reference",
    "language_reviewed_at", "language_review_result", "language_review_notes",
    "privacy_review_status", "privacy_reviewed_by", "privacy_review_reference",
    "privacy_reviewed_at", "privacy_review_result", "privacy_review_notes",
)
SOURCE_RIGHTS_UPDATE_FIELDS = (
    "source_rights_status", "source_approved_by", "source_approval_reference",
    "source_rights_reviewed_at", "source_rights_review_result",
    "source_rights_review_notes",
)
SOURCE_PROVENANCE_FIELDS = (
    "source_dataset_id", "source_record_id", "source_uri",
    "source_license_identifiers", "source_license_evidence_uri",
    "source_attribution",
)
IDENTITY_FIELDS = (
    "record_id", "record_sha256", "record_hash_algorithm",
    "text_sha256", "source", "line_number", "language_profile",
    "task_category", "source_dataset_id", "source_record_id",
    "source_language_tag", "source_uri", "source_license_identifiers",
    "source_license_evidence_uri", "source_attribution", "review_text",
)

_CSV_FIELD_LIMIT_LOCK = threading.RLock()


def _parse_review_worksheet(
    payload: bytes,
    *,
    max_rows: int,
) -> list[dict[str, str]]:
    """Parse a bounded CSV snapshot without materializing rows beyond the dataset.

    csv.field_size_limit is process-global, so serialize changes and always
    restore the previous value. The source record count bounds worksheet rows,
    preventing a small dataset paired with a row-amplification CSV from
    allocating an unbounded list before validation. Strict parsing converts
    malformed quoting into a stable validation error instead of leaking
    csv.Error to API callers.
    """
    if isinstance(max_rows, bool) or not isinstance(max_rows, int) or max_rows < 0:
        raise ValueError("worksheet row limit must be a nonnegative integer")
    try:
        worksheet_text = payload.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise ValueError("review worksheet is not valid UTF-8") from exc

    with _CSV_FIELD_LIMIT_LOCK:
        previous_limit = csv.field_size_limit()
        try:
            csv.field_size_limit(MAX_REVIEW_WORKSHEET_BYTES)
            reader = csv.DictReader(
                io.StringIO(worksheet_text, newline=""),
                strict=True,
            )
            headers = reader.fieldnames
            if (
                not headers
                or len(headers) != len(set(headers))
                or set(headers) != set(FIELDS)
            ):
                raise ValueError(
                    "worksheet headers do not match the current MESSINHO review queue format"
                )
            rows: list[dict[str, str]] = []
            for row in reader:
                if len(rows) >= max_rows:
                    raise ValueError(
                        "worksheet contains more rows than source dataset"
                    )
                rows.append(row)
            return rows
        except csv.Error as exc:
            raise ValueError(f"review worksheet CSV is malformed: {exc}") from exc
        finally:
            csv.field_size_limit(previous_limit)


def _cell(row: dict[str, str], field: str) -> str:
    value = row.get(field)
    if value is None:
        raise ValueError(f"worksheet field is missing: {field}")
    if not isinstance(value, str):
        raise ValueError(f"worksheet field must be text: {field}")
    return value


def _timestamp(value: str, field: str, record_id: str) -> None:
    if not value:
        return
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError as exc:
        raise ValueError(f"{record_id}: invalid ISO-8601 timestamp in {field}") from exc
    if parsed.tzinfo is None or parsed.utcoffset() is None:
        raise ValueError(f"{record_id}: {field} must include a timezone")


def _validate_gate(
    row: dict[str, str],
    *,
    record_id: str,
    status_field: str,
    allowed_statuses: frozenset[str],
    reviewer_field: str,
    reference_field: str,
    timestamp_field: str,
) -> None:
    status = _cell(row, status_field)
    if status not in allowed_statuses:
        raise ValueError(f"{record_id}: unsupported {status_field}: {status!r}")
    reviewer = _cell(row, reviewer_field)
    reference = _cell(row, reference_field)
    reviewed_at = _cell(row, timestamp_field)
    evidence = (reviewer, reference, reviewed_at)
    terminal = status in {"approved", "rejected", "cleared"}
    if terminal and not all(item.strip() for item in evidence):
        raise ValueError(
            f"{record_id}: {status_field}={status!r} requires reviewer, reference and timestamp"
        )
    if any(item.strip() for item in evidence) and not all(item.strip() for item in evidence):
        raise ValueError(
            f"{record_id}: partial review evidence in {status_field}; supply all three evidence fields"
        )
    if reviewed_at.strip():
        _timestamp(reviewed_at, timestamp_field, record_id)


def _validate_row_review_metadata(row: dict[str, str], record_id: str) -> None:
    _validate_gate(
        row, record_id=record_id, status_field="review_status",
        allowed_statuses=CONTENT_STATUSES, reviewer_field="reviewed_by",
        reference_field="review_reference", timestamp_field="reviewed_at",
    )
    _validate_gate(
        row, record_id=record_id, status_field="language_review_status",
        allowed_statuses=LANGUAGE_STATUSES, reviewer_field="language_reviewed_by",
        reference_field="language_review_reference", timestamp_field="language_reviewed_at",
    )
    _validate_gate(
        row, record_id=record_id, status_field="privacy_review_status",
        allowed_statuses=PRIVACY_STATUSES, reviewer_field="privacy_reviewed_by",
        reference_field="privacy_review_reference", timestamp_field="privacy_reviewed_at",
    )

    for field in REVIEW_UPDATE_FIELDS:
        value = _cell(row, field)
        limit = 4000 if field.endswith("_notes") else 2048 if field.endswith("_reference") else 512
        if len(value) > limit:
            raise ValueError(f"{record_id}: {field} exceeds {limit} characters")


def _validate_source_rights(row: dict[str, str], record: dict[str, Any], record_id: str) -> bool:
    status = _cell(row, "source_rights_status")
    if status not in SOURCE_RIGHTS_STATUSES:
        raise ValueError(f"{record_id}: unsupported source_rights_status: {status!r}")
    evidence_fields = (
        "source_approved_by", "source_approval_reference", "source_rights_reviewed_at"
    )
    evidence = tuple(_cell(row, field) for field in evidence_fields)
    if status == "missing":
        extra_evidence = [
            _cell(row, field) for field in SOURCE_RIGHTS_UPDATE_FIELDS[1:]
        ]
        if any(value.strip() for value in extra_evidence):
            raise ValueError(f"{record_id}: source-rights evidence cannot be supplied while status is missing")
        return False

    terminal = status in {"approved", "rejected"}
    if terminal and not all(value.strip() for value in evidence):
        raise ValueError(
            f"{record_id}: source_rights_status={status!r} requires approver, reference and timestamp"
        )
    if any(value.strip() for value in evidence) and not all(value.strip() for value in evidence):
        raise ValueError(f"{record_id}: partial source-rights evidence")
    if evidence[2].strip():
        _timestamp(evidence[2], "source_rights_reviewed_at", record_id)

    for field in SOURCE_RIGHTS_UPDATE_FIELDS:
        value = _cell(row, field)
        limit = 4000 if field.endswith("_notes") else 2048 if field.endswith("_reference") else 512
        if len(value) > limit:
            raise ValueError(f"{record_id}: {field} exceeds {limit} characters")

    missing = [
        field for field in SOURCE_PROVENANCE_FIELDS
        if field not in record or record[field] in (None, "", [])
    ]
    if missing:
        raise ValueError(
            f"{record_id}: source rights review requires complete provenance fields: "
            + ", ".join(missing)
        )
    if status == "approved":
        licenses = record.get("source_license_identifiers")
        if (
            not isinstance(licenses, list)
            or len(licenses) != 1
            or normalize_source_license_identifier(licenses[0]) is None
        ):
            raise ValueError(
                f"{record_id}: source rights approval requires exactly one currently allowed SPDX license"
            )
    return True


def validate_review_worksheet(
    dataset_path: str | Path,
    worksheet_path: str | Path,
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """Validate a complete worksheet against the exact source records; do not write."""
    dataset = Path(dataset_path)
    worksheet = Path(worksheet_path)
    records_with_lines, dataset_sha256, dataset_size_bytes = load_dataset_snapshot(dataset)
    records = [record for _line_number, record in records_with_lines]
    if not records:
        raise ValueError("source dataset is empty")
    expected_rows = build_rows_from_records(records_with_lines, dataset.as_posix())
    expected_by_id = {row["record_id"]: row for row in expected_rows}
    record_index_by_id = {row["record_id"]: index for index, row in enumerate(expected_rows)}
    if len(expected_by_id) != len(expected_rows):
        raise ValueError("source dataset contains duplicate review identities")

    with open_file_snapshot(
        worksheet,
        max_bytes=MAX_REVIEW_WORKSHEET_BYTES,
        description="review worksheet",
    ) as (worksheet_snapshot, worksheet_sha256, worksheet_size_bytes):
        worksheet_payload = worksheet_snapshot.read()
    worksheet_rows = _parse_review_worksheet(
        worksheet_payload,
        max_rows=len(expected_by_id),
    )

    seen: set[str] = set()
    updates_by_id: dict[str, dict[str, str]] = {}
    content_counts: dict[str, int] = {}
    language_counts: dict[str, int] = {}
    privacy_counts: dict[str, int] = {}
    source_rights_updates = 0

    for row_number, row in enumerate(worksheet_rows, 2):
        if None in row or any(value is None for value in row.values()):
            raise ValueError(f"worksheet row {row_number} has missing or extra columns")
        record_id = _cell(row, "record_id")
        if not record_id:
            raise ValueError(f"worksheet row {row_number} has no record_id")
        if record_id in seen:
            raise ValueError(f"duplicate worksheet record_id: {record_id}")
        seen.add(record_id)
        expected = expected_by_id.get(record_id)
        if expected is None:
            raise ValueError(f"worksheet contains an unknown or stale record_id: {record_id}")

        for field in IDENTITY_FIELDS:
            # The exporter protects every text cell, not only the long review text.
            # Compare against the same spreadsheet-safe representation for all identity
            # fields so formula-like provenance strings can round-trip unchanged.
            expected_value = str(_spreadsheet_safe_cell(expected[field]))
            if _cell(row, field) != expected_value:
                raise ValueError(
                    f"{record_id}: stale or edited identity field {field}; re-export the worksheet"
                )

        _validate_row_review_metadata(row, record_id)
        source_rights_present = _validate_source_rights(
            row, records[record_index_by_id[record_id]], record_id
        )
        updates = {field: _cell(row, field) for field in REVIEW_UPDATE_FIELDS}
        if source_rights_present:
            updates.update({field: _cell(row, field) for field in SOURCE_RIGHTS_UPDATE_FIELDS})
            source_rights_updates += 1
        updates_by_id[record_id] = updates
        content_status = updates["review_status"]
        language_status = updates["language_review_status"]
        privacy_status = updates["privacy_review_status"]
        content_counts[content_status] = content_counts.get(content_status, 0) + 1
        language_counts[language_status] = language_counts.get(language_status, 0) + 1
        privacy_counts[privacy_status] = privacy_counts.get(privacy_status, 0) + 1

    missing_ids = sorted(set(expected_by_id) - seen)
    if missing_ids:
        raise ValueError(
            f"worksheet is incomplete: {len(missing_ids)} source records are missing; "
            f"first missing ID: {missing_ids[0]}"
        )
    if len(worksheet_rows) != len(records):
        raise ValueError("worksheet row count does not match the source dataset")

    updated_records: list[dict[str, Any]] = []
    for index, record in enumerate(records):
        expected = expected_rows[index]
        updated = dict(record)
        updates = updates_by_id[expected["record_id"]]
        for field in REVIEW_UPDATE_FIELDS:
            updated[field] = updates[field]
        for field in SOURCE_RIGHTS_UPDATE_FIELDS:
            if field in updates:
                updated[field] = updates[field]
        updated_records.append(updated)

    report = {
        "valid": True,
        "source_dataset": dataset.as_posix(),
        "worksheet": worksheet.as_posix(),
        "record_count": len(records),
        "worksheet_row_count": len(worksheet_rows),
        "source_dataset_sha256": dataset_sha256,
        "source_dataset_size_bytes": dataset_size_bytes,
        "worksheet_sha256": worksheet_sha256,
        "worksheet_size_bytes": worksheet_size_bytes,
        "content_review_status_counts": dict(sorted(content_counts.items())),
        "language_review_status_counts": dict(sorted(language_counts.items())),
        "privacy_review_status_counts": dict(sorted(privacy_counts.items())),
        "source_rights_rows_updated": source_rights_updates,
        "source_dataset_modified": False,
        "manifest_modified": False,
        "training_started": False,
        "note": (
            "Validation only confirms worksheet-to-record identity and field consistency. "
            "Reviewer identities and references are human-entered evidence, not cryptographically "
            "authenticated. Dataset rights approval, manifest finalization and training readiness "
            "remain separate gates."
        ),
    }
    return report, updated_records


def apply_review_worksheet(
    dataset_path: str | Path,
    worksheet_path: str | Path,
    output_path: str | Path,
) -> dict[str, Any]:
    """Write a new reviewed JSONL copy; never overwrite or edit source files."""
    dataset = Path(dataset_path)
    output = Path(output_path)
    if output.resolve() == dataset.resolve():
        raise ValueError("output path must be different from the source dataset")
    if output.exists() or output.is_symlink():
        raise FileExistsError(f"refusing to overwrite existing output dataset: {output}")
    if not output.parent.is_dir():
        raise FileNotFoundError(f"output directory does not exist: {output.parent}")

    report, updated_records = validate_review_worksheet(dataset, worksheet_path)
    payload = "".join(
        json.dumps(record, ensure_ascii=False, separators=(",", ":")) + "\n"
        for record in updated_records
    )
    descriptor: int | None = None
    created = False
    try:
        descriptor = os.open(output, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        created = True
        stream = os.fdopen(descriptor, "w", encoding="utf-8", newline="\n")
        descriptor = None
        with stream:
            stream.write(payload)
    except Exception:
        if descriptor is not None:
            try:
                os.close(descriptor)
            except OSError:
                pass
        if created:
            try:
                output.unlink(missing_ok=True)
            except OSError:
                pass
        raise
    report["candidate_output"] = output.as_posix()
    report["source_dataset_modified"] = False
    report["manifest_modified"] = False
    return report


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset", type=Path, required=True, help="original JSONL draft")
    parser.add_argument("--worksheet", type=Path, required=True, help="human-completed review CSV")
    parser.add_argument("--apply", action="store_true", help="write a separate candidate JSONL copy")
    parser.add_argument("--output", type=Path, help="new output path; required with --apply and forbidden otherwise")
    args = parser.parse_args()
    if args.apply and args.output is None:
        parser.error("--apply requires --output")
    if not args.apply and args.output is not None:
        parser.error("--output is only allowed together with --apply")
    try:
        if args.apply:
            report = apply_review_worksheet(args.dataset, args.worksheet, args.output)
        else:
            report, _ = validate_review_worksheet(args.dataset, args.worksheet)
        print(json.dumps(report, ensure_ascii=False, indent=2))
        return 0
    except (OSError, ValueError, csv.Error) as exc:
        print(json.dumps({"valid": False, "error": str(exc)}, ensure_ascii=False, indent=2), file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
