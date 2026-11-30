import csv
import hashlib
import json
import tempfile
import unittest
from unittest.mock import patch
from pathlib import Path

from messinho_review_queue import build_rows, write_csv


class ReviewQueueTests(unittest.TestCase):
    def write_dataset(self, root: Path, name: str, records: list[dict]) -> Path:
        path = root / name
        path.write_text(
            "".join(json.dumps(item, ensure_ascii=False) + "\n" for item in records),
            encoding="utf-8",
        )
        return path

    def test_exports_all_records_without_changing_source(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            records = [
                {
                    "text": "TASK: smalltalk.greeting\nHello!",
                    "language_profile": "de",
                    "task_category": "smalltalk",
                    "review_status": "pending_review",
                    "reviewed_by": "",
                    "review_reference": "",
                },
                {"text": "TASK: math.percentage\n2 + 2 = 4"},
            ]
            path = self.write_dataset(root, "draft.jsonl", records)
            before = path.read_bytes()

            rows = build_rows([path])

            self.assertEqual(len(rows), 2)
            self.assertEqual(path.read_bytes(), before)
            self.assertEqual(rows[0]["review_status"], "pending_review")
            self.assertEqual(rows[1]["review_status"], "missing")
            self.assertEqual(rows[1]["reviewed_by"], "")
            self.assertEqual(len(rows[0]["record_id"]), 16)
            self.assertEqual(len(rows[0]["record_sha256"]), 64)
            self.assertEqual(rows[0]["reviewed_at"], "")
            self.assertEqual(rows[0]["review_result"], "")
            self.assertEqual(rows[0]["review_notes"], "")

    def test_record_ids_are_stable_and_change_when_any_record_field_changes(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            first = self.write_dataset(root, "one.jsonl", [
                {"text": "Example", "language_profile": "de", "task_category": "smalltalk"}
            ])
            row_a = build_rows([first])[0]
            row_b = build_rows([first])[0]
            self.assertEqual(row_a["record_id"], row_b["record_id"])
            self.assertEqual(row_a["record_sha256"], row_b["record_sha256"])
            self.assertEqual(row_a["record_hash_algorithm"], "sha256-canonical-json-v1")

            first.write_text(
                json.dumps({"text": "Example", "language_profile": "en", "task_category": "smalltalk"}) + "\n",
                encoding="utf-8",
            )
            row_c = build_rows([first])[0]
            self.assertNotEqual(row_a["record_id"], row_c["record_id"])
            self.assertNotEqual(row_a["record_sha256"], row_c["record_sha256"])
            self.assertEqual(row_a["text_sha256"], row_c["text_sha256"])

    def test_export_contains_independent_review_gates_without_approving(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            path = self.write_dataset(root, "draft.jsonl", [{
                "text": "A reviewed-looking sentence.",
                "language_profile": "de",
                "task_category": "smalltalk",
                "review_status": "pending_review",
                "reviewed_by": "",
                "review_reference": "",
                "source_license_identifiers": ["CC0-1.0"],
                "source_uri": "https://example.invalid/source",
            }])
            row = build_rows([path])[0]
            self.assertEqual(row["review_status"], "pending_review")
            self.assertEqual(row["language_review_status"], "missing")
            self.assertEqual(row["privacy_review_status"], "missing")
            self.assertEqual(row["source_rights_status"], "missing")
            self.assertEqual(row["language_reviewed_by"], "")
            self.assertEqual(row["privacy_review_reference"], "")
            self.assertEqual(row["source_approved_by"], "")
            self.assertEqual(row["source_license_identifiers"], '["CC0-1.0"]')
            self.assertEqual(
                row["text_sha256"],
                hashlib.sha256(b"A reviewed-looking sentence.").hexdigest(),
            )
            self.assertEqual(len(row["record_sha256"]), 64)

    def test_combines_multiple_datasets_in_input_order(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            a = self.write_dataset(root, "a.jsonl", [{"text": "A"}])
            b = self.write_dataset(root, "b.jsonl", [{"text": "B"}])
            rows = build_rows([a, b])
            self.assertEqual([row["source"] for row in rows], [a.as_posix(), b.as_posix()])

    def test_csv_round_trip_preserves_multiline_text(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            path = self.write_dataset(root, "draft.jsonl", [{"text": "line one\nline two"}])
            rows = build_rows([path])
            output = root / "queue.csv"
            write_csv(rows, output)
            with output.open(encoding="utf-8", newline="") as stream:
                exported = list(csv.DictReader(stream))
            self.assertEqual(exported[0]["review_text"], "line one\nline two")
            self.assertEqual(exported[0]["record_id"], rows[0]["record_id"])

    def test_existing_review_worksheet_is_not_overwritten_without_explicit_opt_in(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            output = root / "review_queue.csv"
            output.write_text("reviewer work must survive\\n", encoding="utf-8")
            with self.assertRaisesRegex(FileExistsError, "refusing to overwrite"):
                write_csv([], output)
            self.assertEqual(output.read_text(encoding="utf-8"), "reviewer work must survive\\n")

            write_csv([], output, overwrite=True)
            self.assertNotEqual(output.read_text(encoding="utf-8"), "reviewer work must survive\\n")

    def test_export_refuses_existing_and_broken_symlink_destinations(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            target = root / "protected.txt"
            target.write_text("do not replace\n", encoding="utf-8")
            linked = root / "review-linked.csv"
            broken = root / "review-broken.csv"
            try:
                linked.symlink_to(target)
                broken.symlink_to(root / "not-created.txt")
            except (OSError, NotImplementedError):
                self.skipTest("symbolic links are not supported in this environment")

            for destination, overwrite in ((linked, False), (linked, True), (broken, False), (broken, True)):
                with self.subTest(destination=destination.name, overwrite=overwrite):
                    with self.assertRaisesRegex(ValueError, "symbolic link"):
                        write_csv([], destination, overwrite=overwrite)

            self.assertEqual(target.read_text(encoding="utf-8"), "do not replace\n")
            self.assertFalse((root / "not-created.txt").exists())

    def test_export_default_mode_is_no_clobber_even_for_a_preexisting_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            output = root / "review.csv"
            output.write_text("reviewer data\n", encoding="utf-8")
            with self.assertRaisesRegex(FileExistsError, "refusing to overwrite"):
                write_csv([], output)
            self.assertEqual(output.read_text(encoding="utf-8"), "reviewer data\n")

    def test_dataset_snapshot_enforces_a_size_limit_before_parsing(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "oversized.jsonl"
            path.write_text(json.dumps({"text": "long enough to exceed the limit"}) + "\\n",
                               encoding="utf-8")
            with patch("messinho_review_queue.MAX_REVIEW_DATASET_BYTES", 8):
                with self.assertRaisesRegex(ValueError, "exceeds the 8-byte limit"):
                    build_rows([path])

    def test_dataset_symlink_is_rejected_by_snapshot_loader(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = self.write_dataset(root, "source.jsonl", [{"text": "Safe"}])
            linked = root / "linked.jsonl"
            try:
                linked.symlink_to(source)
            except (OSError, NotImplementedError):
                self.skipTest("symbolic links are not supported in this environment")

            with self.assertRaisesRegex(ValueError, "regular non-symlink file"):
                build_rows([linked])

    def test_invalid_jsonl_fails_closed(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "broken.jsonl"
            path.write_text("{not-json}\n", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "invalid JSONL"):
                build_rows([path])

    def test_non_object_and_empty_text_fail_closed(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "broken.jsonl"
            path.write_text('[]\n', encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "JSON object"):
                build_rows([path])
            path.write_text(json.dumps({"text": "  "}) + "\n", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "non-empty text"):
                build_rows([path])



    def test_duplicate_json_keys_fail_closed(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "duplicate.jsonl"
            path.write_text('{"text": "first", "text": "second"}', encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "duplicate JSON key: text"):
                build_rows([path])

    def test_csv_export_neutralizes_formula_cells_without_changing_source(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            records = [
                {
                    "text": '=HYPERLINK("https://example.invalid","open")',
                    "review_notes": "   +SUM(1,1)",
                    "source_attribution": "\t@SUM(1,1)",
                },
                {
                    "text": "-cmd-like text",
                    "review_notes": "\r=1+1",
                    "source_attribution": "ordinary attribution",
                },
            ]
            path = self.write_dataset(root, "untrusted-draft.jsonl", records)
            before = path.read_bytes()
            rows = build_rows([path])

            # The in-memory review data and source JSONL remain exact; only the
            # spreadsheet-facing CSV representation is neutralized.
            self.assertEqual(rows[0]["review_text"], records[0]["text"])
            self.assertEqual(path.read_bytes(), before)
            output = root / "safe-review-queue.csv"
            write_csv(rows, output)
            with output.open(encoding="utf-8", newline="") as stream:
                exported = list(csv.DictReader(stream))

            self.assertEqual(exported[0]["review_text"], "'" + records[0]["text"])
            self.assertEqual(exported[0]["review_notes"], "'" + records[0]["review_notes"])
            self.assertEqual(
                exported[0]["source_attribution"],
                "'" + records[0]["source_attribution"],
            )
            self.assertEqual(exported[1]["review_text"], "'" + records[1]["text"])
            self.assertEqual(exported[1]["review_notes"], "'" + records[1]["review_notes"])
            self.assertEqual(
                exported[1]["source_attribution"], records[1]["source_attribution"]
            )
            self.assertEqual(exported[0]["line_number"], "1")


if __name__ == "__main__":
    unittest.main()
