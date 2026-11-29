import csv
import json
import tempfile
import unittest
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

    def test_record_ids_are_stable_and_change_when_content_changes(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            first = self.write_dataset(root, "one.jsonl", [{"text": "Example"}])
            id_a = build_rows([first])[0]["record_id"]
            id_b = build_rows([first])[0]["record_id"]
            self.assertEqual(id_a, id_b)

            first.write_text(json.dumps({"text": "Changed"}) + "\n", encoding="utf-8")
            id_c = build_rows([first])[0]["record_id"]
            self.assertNotEqual(id_a, id_c)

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
            path.write_text('{"text": "first", "text": "second"}\\n', encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "duplicate JSON key: text"):
                build_rows([path])

if __name__ == "__main__":
    unittest.main()
