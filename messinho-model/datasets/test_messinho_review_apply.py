import csv
import hashlib
import json
import tempfile
import unittest
from unittest.mock import patch
from pathlib import Path

from messinho_dataset_schema import record_metadata_errors
from messinho_review_apply import apply_review_worksheet, validate_review_worksheet
from messinho_review_queue import FIELDS, build_rows, load_dataset_snapshot, write_csv


class ReviewApplyTests(unittest.TestCase):
    def write_dataset(self, root: Path, name: str, records: list[dict]) -> Path:
        path = root / name
        path.write_text(
            "".join(json.dumps(item, ensure_ascii=False) + "\n" for item in records),
            encoding="utf-8",
        )
        return path

    def export_worksheet(self, dataset: Path, root: Path, name: str = "review.csv") -> tuple[Path, list[dict[str, str]]]:
        worksheet = root / name
        write_csv(build_rows([dataset]), worksheet)
        with worksheet.open("r", encoding="utf-8", newline="") as stream:
            rows = list(csv.DictReader(stream))
        return worksheet, rows

    def save_worksheet(self, path: Path, rows: list[dict[str, str]]) -> None:
        with path.open("w", encoding="utf-8", newline="") as stream:
            writer = csv.DictWriter(stream, fieldnames=FIELDS, lineterminator="\n")
            writer.writeheader()
            writer.writerows(rows)

    def complete_reviews(self, row: dict[str, str]) -> dict[str, str]:
        row.update({
            "review_status": "approved",
            "reviewed_by": "content-reviewer-01",
            "review_reference": "review://content/record-01",
            "reviewed_at": "2026-11-30T06:00:00+01:00",
            "review_result": "approved",
            "review_notes": "Human content review completed.",
            "language_review_status": "approved",
            "language_reviewed_by": "language-reviewer-01",
            "language_review_reference": "review://language/record-01",
            "language_reviewed_at": "2026-11-30T06:05:00+01:00",
            "language_review_result": "approved",
            "language_review_notes": "Language and task label checked.",
            "privacy_review_status": "cleared",
            "privacy_reviewed_by": "privacy-reviewer-01",
            "privacy_review_reference": "review://privacy/record-01",
            "privacy_reviewed_at": "2026-11-30T06:10:00+01:00",
            "privacy_review_result": "cleared",
            "privacy_review_notes": "No personal data identified.",
        })
        return row

    def test_validation_is_read_only_and_returns_only_review_metadata_changes(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            original = {
                "text": "TASK: smalltalk.greeting\nHallo!",
                "language_profile": "de",
                "task_category": "smalltalk",
            }
            dataset = self.write_dataset(root, "draft.jsonl", [original])
            source_before = dataset.read_bytes()
            worksheet, rows = self.export_worksheet(dataset, root)
            self.complete_reviews(rows[0])
            self.save_worksheet(worksheet, rows)

            report, updated = validate_review_worksheet(dataset, worksheet)

            self.assertTrue(report["valid"])
            self.assertFalse(report["source_dataset_modified"])
            self.assertFalse(report["manifest_modified"])
            self.assertFalse(report["training_started"])
            self.assertEqual(report["record_count"], 1)
            self.assertEqual(updated[0]["text"], original["text"])
            self.assertEqual(updated[0]["review_status"], "approved")
            self.assertEqual(updated[0]["language_review_status"], "approved")
            self.assertEqual(updated[0]["privacy_review_status"], "cleared")
            self.assertEqual(record_metadata_errors(updated[0]), [])
            self.assertEqual(dataset.read_bytes(), source_before)

    def test_apply_writes_a_new_candidate_and_never_changes_source(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            dataset = self.write_dataset(root, "draft.jsonl", [{
                "text": "TASK: reasoning_math.percentage\n25 percent of 80 is 20.",
                "language_profile": "en",
                "task_category": "reasoning_math",
            }])
            source_before = dataset.read_bytes()
            worksheet, rows = self.export_worksheet(dataset, root)
            self.complete_reviews(rows[0])
            self.save_worksheet(worksheet, rows)
            output = root / "reviewed-candidate.jsonl"

            report = apply_review_worksheet(dataset, worksheet, output)

            self.assertTrue(output.exists())
            self.assertEqual(report["candidate_output"], output.as_posix())
            self.assertFalse(report["source_dataset_modified"])
            self.assertFalse(report["manifest_modified"])
            candidate = json.loads(output.read_text(encoding="utf-8"))
            self.assertEqual(candidate["text"], "TASK: reasoning_math.percentage\n25 percent of 80 is 20.")
            self.assertEqual(candidate["reviewed_by"], "content-reviewer-01")
            self.assertEqual(dataset.read_bytes(), source_before)

    def test_source_rights_approval_requires_complete_provenance_and_allowed_license(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            record = {
                "text": "TASK: football_scouting.evidence\nA source-backed example.",
                "language_profile": "de",
                "task_category": "football_scouting",
                "source_dataset_id": "licensed-source-01",
                "source_record_id": "source-row-01",
                "source_uri": "https://example.invalid/data/1",
                "source_license_identifiers": ["CC0-1.0"],
                "source_license_evidence_uri": "https://spdx.org/licenses/CC0-1.0.html",
                "source_attribution": "Example attribution",
                "source_rights_status": "pending",
                "source_approved_by": "",
                "source_approval_reference": "",
            }
            dataset = self.write_dataset(root, "licensed.jsonl", [record])
            worksheet, rows = self.export_worksheet(dataset, root)
            self.complete_reviews(rows[0])
            rows[0].update({
                "source_rights_status": "approved",
                "source_approved_by": "rights-reviewer-01",
                "source_approval_reference": "review://rights/source-01",
                "source_rights_reviewed_at": "2026-11-30T06:15:00+01:00",
                "source_rights_review_result": "approved",
                "source_rights_review_notes": "License and attribution checked.",
            })
            self.save_worksheet(worksheet, rows)

            report, updated = validate_review_worksheet(dataset, worksheet)

            self.assertEqual(report["source_rights_rows_updated"], 1)
            self.assertEqual(updated[0]["source_rights_status"], "approved")
            self.assertEqual(updated[0]["source_approved_by"], "rights-reviewer-01")
            self.assertEqual(record_metadata_errors(updated[0]), [])

    def test_any_record_level_rights_review_requires_provenance(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            dataset = self.write_dataset(root, "plain.jsonl", [{
                "text": "TASK: smalltalk.greeting\nHello.",
                "language_profile": "en",
                "task_category": "smalltalk",
            }])
            worksheet, rows = self.export_worksheet(dataset, root)
            self.complete_reviews(rows[0])
            rows[0]["source_rights_status"] = "pending"
            self.save_worksheet(worksheet, rows)

            with self.assertRaisesRegex(ValueError, "requires complete provenance fields"):
                validate_review_worksheet(dataset, worksheet)

    def test_source_rights_approval_rejects_missing_provenance(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            dataset = self.write_dataset(root, "plain.jsonl", [{
                "text": "TASK: smalltalk.greeting\nHello.",
                "language_profile": "en",
                "task_category": "smalltalk",
            }])
            worksheet, rows = self.export_worksheet(dataset, root)
            self.complete_reviews(rows[0])
            rows[0].update({
                "source_rights_status": "approved",
                "source_approved_by": "rights-reviewer-01",
                "source_approval_reference": "review://rights/record-01",
                "source_rights_reviewed_at": "2026-11-30T06:15:00+01:00",
            })
            self.save_worksheet(worksheet, rows)

            with self.assertRaisesRegex(ValueError, "requires complete provenance fields"):
                validate_review_worksheet(dataset, worksheet)

    def test_source_rights_approval_rejects_unknown_or_multiple_licenses(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            record = {
                "text": "TASK: smalltalk.greeting\nHello.",
                "language_profile": "en",
                "task_category": "smalltalk",
                "source_dataset_id": "source-01",
                "source_record_id": "row-01",
                "source_uri": "https://example.invalid/source",
                "source_license_identifiers": ["CC-BY-NC-4.0"],
                "source_license_evidence_uri": "https://example.invalid/license",
                "source_attribution": "Attribution",
                "source_rights_status": "pending",
                "source_approved_by": "",
                "source_approval_reference": "",
            }
            dataset = self.write_dataset(root, "licensed.jsonl", [record])
            worksheet, rows = self.export_worksheet(dataset, root)
            self.complete_reviews(rows[0])
            rows[0].update({
                "source_rights_status": "approved",
                "source_approved_by": "rights-reviewer-01",
                "source_approval_reference": "review://rights/record-01",
                "source_rights_reviewed_at": "2026-11-30T06:15:00+01:00",
            })
            self.save_worksheet(worksheet, rows)

            with self.assertRaisesRegex(ValueError, "allowed SPDX license"):
                validate_review_worksheet(dataset, worksheet)

    def test_stale_source_content_requires_a_fresh_worksheet(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            dataset = self.write_dataset(root, "draft.jsonl", [{
                "text": "Original wording",
                "language_profile": "de",
                "task_category": "smalltalk",
            }])
            worksheet, rows = self.export_worksheet(dataset, root)
            dataset.write_text(json.dumps({
                "text": "Changed wording",
                "language_profile": "de",
                "task_category": "smalltalk",
            }) + "\n", encoding="utf-8")
            self.save_worksheet(worksheet, rows)

            with self.assertRaisesRegex(ValueError, "unknown or stale"):
                validate_review_worksheet(dataset, worksheet)

    def test_provenance_fields_cannot_be_edited_in_the_review_worksheet(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            dataset = self.write_dataset(root, "licensed.jsonl", [{
                "text": "Source-backed text",
                "language_profile": "en",
                "task_category": "smalltalk",
                "source_dataset_id": "source-01",
                "source_record_id": "row-01",
                "source_uri": "https://example.invalid/original",
                "source_license_identifiers": ["CC0-1.0"],
                "source_license_evidence_uri": "https://spdx.org/licenses/CC0-1.0.html",
                "source_attribution": "Original attribution",
                "source_rights_status": "pending",
                "source_approved_by": "",
                "source_approval_reference": "",
            }])
            worksheet, rows = self.export_worksheet(dataset, root)
            self.complete_reviews(rows[0])
            rows[0]["source_uri"] = "https://example.invalid/changed"
            self.save_worksheet(worksheet, rows)

            with self.assertRaisesRegex(ValueError, "identity field source_uri"):
                validate_review_worksheet(dataset, worksheet)

    def test_empty_source_dataset_is_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            dataset = root / "empty.jsonl"
            dataset.write_text("", encoding="utf-8")
            worksheet = root / "empty.csv"
            with worksheet.open("w", encoding="utf-8", newline="") as stream:
                writer = csv.DictWriter(stream, fieldnames=FIELDS)
                writer.writeheader()

            with self.assertRaisesRegex(ValueError, "source dataset is empty"):
                validate_review_worksheet(dataset, worksheet)

    def test_duplicate_and_missing_worksheet_rows_are_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            dataset = self.write_dataset(root, "draft.jsonl", [
                {"text": "First", "language_profile": "de", "task_category": "smalltalk"},
                {"text": "Second", "language_profile": "en", "task_category": "smalltalk"},
            ])
            worksheet, rows = self.export_worksheet(dataset, root)
            self.complete_reviews(rows[0])
            self.complete_reviews(rows[1])
            self.save_worksheet(worksheet, [rows[0], rows[0]])
            with self.assertRaisesRegex(ValueError, "duplicate worksheet"):
                validate_review_worksheet(dataset, worksheet)

            self.save_worksheet(worksheet, [rows[0]])
            with self.assertRaisesRegex(ValueError, "worksheet is incomplete"):
                validate_review_worksheet(dataset, worksheet)

    def test_invalid_status_and_incomplete_or_timezone_naive_evidence_are_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            dataset = self.write_dataset(root, "draft.jsonl", [{
                "text": "Review me",
                "language_profile": "de",
                "task_category": "smalltalk",
            }])
            worksheet, rows = self.export_worksheet(dataset, root)
            rows[0]["review_status"] = "approved"
            self.save_worksheet(worksheet, rows)
            with self.assertRaisesRegex(ValueError, "requires reviewer, reference and timestamp"):
                validate_review_worksheet(dataset, worksheet)

            self.complete_reviews(rows[0])
            rows[0]["language_reviewed_at"] = "2026-11-30T06:05:00"
            self.save_worksheet(worksheet, rows)
            with self.assertRaisesRegex(ValueError, "must include a timezone"):
                validate_review_worksheet(dataset, worksheet)

            self.complete_reviews(rows[0])
            rows[0]["privacy_review_status"] = "accepted-but-not-a-valid-state"
            self.save_worksheet(worksheet, rows)
            with self.assertRaisesRegex(ValueError, "unsupported privacy_review_status"):
                validate_review_worksheet(dataset, worksheet)

    def test_pending_reviews_are_not_promoted_automatically(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            dataset = self.write_dataset(root, "draft.jsonl", [{
                "text": "Still awaiting review",
                "language_profile": "de",
                "task_category": "smalltalk",
            }])
            worksheet, rows = self.export_worksheet(dataset, root)
            rows[0]["review_status"] = "pending_review"
            rows[0]["language_review_status"] = "pending_review"
            rows[0]["privacy_review_status"] = "pending_review"
            self.save_worksheet(worksheet, rows)

            report, updated = validate_review_worksheet(dataset, worksheet)

            self.assertEqual(report["content_review_status_counts"], {"pending_review": 1})
            self.assertEqual(updated[0]["review_status"], "pending_review")
            self.assertTrue(record_metadata_errors(updated[0]))

    def test_blank_lines_keep_record_mapping_stable(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            dataset = root / "with-blanks.jsonl"
            dataset.write_text(
                json.dumps({"text": "First", "language_profile": "de", "task_category": "smalltalk"}) +
                "\n\n" +
                json.dumps({
                    "text": "Second",
                    "language_profile": "en",
                    "task_category": "smalltalk",
                    "source_dataset_id": "source-02",
                    "source_record_id": "row-02",
                    "source_uri": "https://example.invalid/2",
                    "source_license_identifiers": ["CC0-1.0"],
                    "source_license_evidence_uri": "https://spdx.org/licenses/CC0-1.0.html",
                    "source_attribution": "Attribution",
                    "source_rights_status": "pending",
                    "source_approved_by": "",
                    "source_approval_reference": "",
                }) + "\n",
                encoding="utf-8",
            )
            worksheet, rows = self.export_worksheet(dataset, root)
            self.assertEqual(rows[1]["line_number"], "3")
            self.complete_reviews(rows[0])
            self.complete_reviews(rows[1])
            rows[1].update({
                "source_rights_status": "approved",
                "source_approved_by": "rights-reviewer-02",
                "source_approval_reference": "review://rights/row-02",
                "source_rights_reviewed_at": "2026-11-30T06:15:00+01:00",
            })
            self.save_worksheet(worksheet, rows)

            report, updated = validate_review_worksheet(dataset, worksheet)

            self.assertEqual(report["record_count"], 2)
            self.assertEqual(updated[1]["source_rights_status"], "approved")
            self.assertEqual(updated[1]["source_record_id"], "row-02")

    def test_formula_safe_provenance_identity_fields_round_trip_unchanged(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            record = {
                "text": "TASK: football_scouting.evidence\nA source-backed example.",
                "language_profile": "en",
                "task_category": "football_scouting",
                "source_dataset_id": "+dataset-01",
                "source_record_id": "@source-record-01",
                "source_uri": "https://example.invalid/source",
                "source_license_identifiers": ["CC0-1.0"],
                "source_license_evidence_uri": "https://spdx.org/licenses/CC0-1.0.html",
                "source_attribution": "=HYPERLINK(\"https://example.invalid\",\"source\")",
                "source_rights_status": "pending",
                "source_approved_by": "",
                "source_approval_reference": "",
            }
            dataset = self.write_dataset(root, "provenance.jsonl", [record])
            worksheet, rows = self.export_worksheet(dataset, root)
            self.assertEqual(rows[0]["source_dataset_id"], "'+dataset-01")
            self.assertEqual(rows[0]["source_record_id"], "'@source-record-01")
            self.assertTrue(rows[0]["source_attribution"].startswith("'=HYPERLINK"))
            self.complete_reviews(rows[0])
            self.save_worksheet(worksheet, rows)

            _, updated = validate_review_worksheet(dataset, worksheet)

            self.assertEqual(updated[0]["source_dataset_id"], "+dataset-01")
            self.assertEqual(updated[0]["source_record_id"], "@source-record-01")
            self.assertEqual(updated[0]["source_attribution"], record["source_attribution"])

    def test_formula_safe_review_text_round_trips_without_changing_original_text(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            dataset = self.write_dataset(root, "formula.jsonl", [{
                "text": "=1+1",
                "language_profile": "en",
                "task_category": "reasoning_math",
            }])
            worksheet, rows = self.export_worksheet(dataset, root)
            self.assertEqual(rows[0]["review_text"], "'=1+1")
            self.complete_reviews(rows[0])
            self.save_worksheet(worksheet, rows)

            _, updated = validate_review_worksheet(dataset, worksheet)

            self.assertEqual(updated[0]["text"], "=1+1")

    def test_validation_binds_review_to_one_dataset_snapshot_during_path_replacement(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            original = {
                "text": "Original wording reviewed by the human.",
                "language_profile": "de",
                "task_category": "smalltalk",
            }
            replacement = {
                "text": "Different wording introduced during validation.",
                "language_profile": "de",
                "task_category": "smalltalk",
            }
            dataset = self.write_dataset(root, "draft.jsonl", [original])
            source_before = dataset.read_bytes()
            worksheet, rows = self.export_worksheet(dataset, root)
            self.complete_reviews(rows[0])
            self.save_worksheet(worksheet, rows)

            real_loader = load_dataset_snapshot

            def load_snapshot_then_replace(path):
                snapshot = real_loader(path)
                path.write_text(
                    json.dumps(replacement, ensure_ascii=False) + "\n",
                    encoding="utf-8",
                )
                return snapshot

            with patch(
                "messinho_review_apply.load_dataset_snapshot",
                side_effect=load_snapshot_then_replace,
            ) as loader:
                report, updated = validate_review_worksheet(dataset, worksheet)

            self.assertEqual(loader.call_count, 1)
            self.assertEqual(updated[0]["text"], original["text"])
            self.assertEqual(updated[0]["review_status"], "approved")
            self.assertEqual(
                report["source_dataset_sha256"],
                hashlib.sha256(source_before).hexdigest(),
            )
            self.assertEqual(dataset.read_text(encoding="utf-8").strip(),
                             json.dumps(replacement, ensure_ascii=False))
            self.assertNotEqual(updated[0]["text"], replacement["text"])

    def test_review_worksheet_symlink_is_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            dataset = self.write_dataset(root, "draft.jsonl", [{
                "text": "Review me",
                "language_profile": "de",
                "task_category": "smalltalk",
            }])
            worksheet, rows = self.export_worksheet(dataset, root)
            self.complete_reviews(rows[0])
            self.save_worksheet(worksheet, rows)
            linked = root / "review-link.csv"
            try:
                linked.symlink_to(worksheet)
            except (OSError, NotImplementedError):
                self.skipTest("symbolic links are not supported in this environment")

            with self.assertRaisesRegex(ValueError, "regular non-symlink file"):
                validate_review_worksheet(dataset, linked)

    def test_output_must_be_new_and_must_not_overwrite_source_or_existing_files(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            dataset = self.write_dataset(root, "draft.jsonl", [{
                "text": "Review me",
                "language_profile": "de",
                "task_category": "smalltalk",
            }])
            worksheet, rows = self.export_worksheet(dataset, root)
            self.complete_reviews(rows[0])
            self.save_worksheet(worksheet, rows)

            with self.assertRaisesRegex(ValueError, "different from the source"):
                apply_review_worksheet(dataset, worksheet, dataset)
            existing = root / "existing.jsonl"
            existing.write_text("preserve this file\n", encoding="utf-8")
            with self.assertRaisesRegex(FileExistsError, "refusing to overwrite"):
                apply_review_worksheet(dataset, worksheet, existing)
            self.assertEqual(existing.read_text(encoding="utf-8"), "preserve this file\n")


    def test_worksheet_rows_are_bounded_by_source_record_count(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            dataset = self.write_dataset(root, "single-record.jsonl", [{
                "text": "Only one source record",
                "language_profile": "en",
                "task_category": "smalltalk",
            }])
            worksheet, rows = self.export_worksheet(dataset, root)
            self.complete_reviews(rows[0])
            # A duplicated row is already invalid, but the parser must reject
            # the excess row before materializing an arbitrarily large worksheet.
            self.save_worksheet(worksheet, [rows[0], rows[0]])
            previous_limit = csv.field_size_limit()

            with self.assertRaisesRegex(
                ValueError,
                "worksheet contains more rows than source dataset",
            ):
                validate_review_worksheet(dataset, worksheet)

            self.assertEqual(csv.field_size_limit(), previous_limit)

    def test_large_review_text_within_worksheet_limit_round_trips_and_restores_csv_limit(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            long_text = "A" * (128 * 1024 + 17)
            dataset = self.write_dataset(root, "large.jsonl", [{
                "text": long_text,
                "language_profile": "en",
                "task_category": "smalltalk",
            }])
            worksheet = root / "large.csv"
            rows = build_rows([dataset])
            self.complete_reviews(rows[0])
            write_csv(rows, worksheet)
            previous_limit = csv.field_size_limit()

            report, updated = validate_review_worksheet(dataset, worksheet)

            self.assertTrue(report["valid"])
            self.assertEqual(updated[0]["text"], long_text)
            self.assertEqual(csv.field_size_limit(), previous_limit)

    def test_malformed_csv_is_reported_as_validation_error_and_restores_limit(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            dataset = self.write_dataset(root, "draft.jsonl", [{
                "text": "Review me",
                "language_profile": "de",
                "task_category": "smalltalk",
            }])
            worksheet = root / "malformed.csv"
            worksheet.write_text(
                ",".join(FIELDS) + "\n" + '"unterminated field\n',
                encoding="utf-8",
            )
            previous_limit = csv.field_size_limit()

            with self.assertRaisesRegex(ValueError, "review worksheet CSV is malformed"):
                validate_review_worksheet(dataset, worksheet)

            self.assertEqual(csv.field_size_limit(), previous_limit)


if __name__ == "__main__":
    unittest.main()
