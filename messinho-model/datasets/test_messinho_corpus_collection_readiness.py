import hashlib
import json
import tempfile
import unittest
from pathlib import Path

from messinho_corpus_collection_readiness import audit_collection
from messinho_dataset_schema import LANGUAGE_PROFILES, TASK_CATEGORIES


def write_dataset(root, dataset_id, languages, *, rights_status="approved", records=None):
    root.mkdir(parents=True, exist_ok=True)
    dataset_path = root / "data.jsonl"
    if records is None:
        records = []
        index = 0
        for language in languages:
            for category in TASK_CATEGORIES:
                records.append({
                    "text": (
                        f"TASK: {category}.fixture\n<|system|>Test instruction\n"
                        f"<|user|>{language} question {index}?\n"
                        f"<|assistant|>{language} answer {index}."
                    ),
                    "language_profile": language,
                    "task_category": category,
                    "review_status": "approved",
                    "reviewed_by": f"reviewer-{language}",
                    "review_reference": f"REVIEW-{dataset_id}-{index:03d}",
                    "language_review_status": "approved",
                    "language_reviewed_by": f"native-reviewer-{language}",
                    "language_review_reference": f"LANG-{dataset_id}-{index:03d}",
                    "privacy_review_status": "cleared",
                    "privacy_reviewed_by": "privacy-reviewer",
                    "privacy_review_reference": f"PRIVACY-{dataset_id}-{index:03d}",
                })
                index += 1
    dataset_path.write_text(
        "".join(json.dumps(record, ensure_ascii=False) + "\n" for record in records),
        encoding="utf-8",
    )
    manifest = {
        "dataset_id": dataset_id,
        "version": "1.0",
        "source_name": "project-authored fixture",
        "source_uri": "internal://fixture",
        "provenance": "Original synthetic fixture text",
        "license_name": "Project-authored",
        "license_evidence_uri": "internal://fixture-approval",
        "rights_status": rights_status,
        "content_sha256": hashlib.sha256(dataset_path.read_bytes()).hexdigest(),
        "record_count": len(records),
        "language_tags": list(languages),
        "contains_personal_data": False,
        "approved_by": "owner-reviewer" if rights_status == "approved" else "",
        "approval_reference": "OWNER-APPROVAL-001" if rights_status == "approved" else "",
        "record_level_rights_required": False,
    }
    manifest_path = root / "manifest.json"
    manifest_path.write_text(json.dumps(manifest), encoding="utf-8")
    return dataset_path, manifest_path


class CorpusCollectionReadinessTests(unittest.TestCase):
    def test_partial_language_batches_aggregate_to_all_36_pairs(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            first = write_dataset(root / "de-en", "batch-de-en", ["de", "en"])
            second = write_dataset(root / "other-languages", "batch-other", ["fr", "es", "ar", "ar-tn"])
            result = audit_collection([first, second], min_tokens=1)

            self.assertTrue(result["trainable"], result["blocking_reasons"])
            self.assertEqual(result["dataset_count"], 2)
            self.assertEqual(result["record_count"], 36)
            self.assertEqual(len(result["observed_language_counts"]), 6)
            self.assertEqual(len(result["observed_task_category_counts"]), 6)
            self.assertEqual(len(result["observed_language_task_counts"]), 36)
            self.assertEqual(result["missing_language_task_pairs"], [])
            self.assertEqual(result["duplicate_records_across_datasets"], 0)

    def test_pending_component_rights_still_block_complete_collection(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            first = write_dataset(root / "de-en", "batch-de-en", ["de", "en"], rights_status="pending")
            second = write_dataset(root / "other-languages", "batch-other", ["fr", "es", "ar", "ar-tn"])
            result = audit_collection([first, second], min_tokens=1)

            self.assertFalse(result["trainable"])
            self.assertTrue(any(
                reason.startswith("dataset:batch-de-en:rights_status:pending")
                for reason in result["blocking_reasons"]
            ))
            self.assertEqual(result["missing_language_task_pairs"], [])

    def test_duplicate_content_across_distinct_datasets_is_blocked(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            first = write_dataset(root / "first", "batch-first", list(LANGUAGE_PROFILES))
            first_records = [
                json.loads(line)
                for line in first[0].read_text(encoding="utf-8").splitlines()
            ]
            second = write_dataset(
                root / "second", "batch-second", list(LANGUAGE_PROFILES),
                records=first_records,
            )
            result = audit_collection([first, second], min_tokens=1)

            self.assertFalse(result["trainable"])
            self.assertEqual(result["duplicate_records_across_datasets"], 36)
            self.assertIn("duplicate_records_across_datasets:36", result["blocking_reasons"])

    def test_duplicate_dataset_ids_are_blocked(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            first = write_dataset(root / "first", "same-id", ["de", "en"])
            second = write_dataset(root / "second", "same-id", ["fr", "es", "ar", "ar-tn"])
            result = audit_collection([first, second], min_tokens=1)

            self.assertFalse(result["trainable"])
            self.assertIn("duplicate_dataset_id:same-id", result["blocking_reasons"])

    def test_minimum_token_gate_applies_to_the_combined_collection(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            first = write_dataset(root / "de-en", "batch-de-en", ["de", "en"])
            second = write_dataset(root / "other-languages", "batch-other", ["fr", "es", "ar", "ar-tn"])
            result = audit_collection([first, second], min_tokens=100_000)

            self.assertFalse(result["trainable"])
            self.assertTrue(any(
                reason.startswith("below_minimum_tokens:")
                for reason in result["blocking_reasons"]
            ))

    def test_current_project_draft_inventory_is_reported_without_approval_or_mutation(self):
        datasets = Path(__file__).resolve().parent
        pairs = [
            (datasets / "synthetic_dialogue_v0_1.jsonl",
             datasets / "synthetic_dialogue_v0_1.manifest.json"),
            (datasets / "authored_dialogue_draft_v0_1.jsonl",
             datasets / "authored_dialogue_draft_v0_1.manifest.json"),
            (datasets / "multilingual_dialogue_draft_v0_1.jsonl",
             datasets / "multilingual_dialogue_draft_v0_1.manifest.json"),
        ]
        before = [(data.read_bytes(), manifest.read_bytes()) for data, manifest in pairs]
        result = audit_collection(pairs)

        self.assertEqual(result["dataset_count"], 3)
        self.assertEqual(result["record_count"], 65)
        self.assertEqual(result["approximate_whitespace_tokens"], 2576)
        self.assertTrue(any(
            "record_validation:language_review_not_approved" in reason
            for reason in result["blocking_reasons"]
        ))
        self.assertTrue(any(
            "record_validation:privacy_review_not_cleared" in reason
            for reason in result["blocking_reasons"]
        ))
        self.assertEqual(len(result["observed_language_counts"]), 6)
        self.assertEqual(len(result["observed_task_category_counts"]), 6)
        self.assertEqual(len(result["observed_language_task_counts"]), 36)
        self.assertEqual(result["missing_language_task_pairs"], [])
        self.assertFalse(result["trainable"])
        self.assertTrue(any("rights_status:pending" in reason for reason in result["blocking_reasons"]))
        after = [(data.read_bytes(), manifest.read_bytes()) for data, manifest in pairs]
        self.assertEqual(before, after)


if __name__ == "__main__":
    unittest.main()
