import json
import tempfile
import unittest
from pathlib import Path

from messinho_corpus_readiness import audit


class CorpusReadinessTests(unittest.TestCase):
    def write_fixture(self, root: Path, status="approved", languages=None, personal=False):
        dataset = root / "data.jsonl"
        payload = [
            {"text": "TASK: conversation.greeting\n<|user|>Hallo<|assistant|>Guten Tag"},
            {"text": "TASK: reasoning.percentage\n<|user|>12 Prozent von 50?<|assistant|>6"},
        ]
        dataset.write_text("".join(json.dumps(row, ensure_ascii=False) + "\n" for row in payload),
                           encoding="utf-8")
        import hashlib
        manifest = {
            "dataset_id": "fixture", "version": "1.0", "source_name": "authored",
            "source_uri": "internal://fixture", "provenance": "Original synthetic fixture",
            "license_name": "Project-authored", "license_evidence_uri": "internal://approval",
            "rights_status": status, "content_sha256": hashlib.sha256(dataset.read_bytes()).hexdigest(),
            "record_count": len(payload), "language_tags": languages or ["de", "en", "fr", "es", "ar", "ar-tn"],
            "contains_personal_data": personal, "approved_by": "reviewer",
            "approval_reference": "REVIEW-001",
        }
        manifest_path = root / "manifest.json"
        manifest_path.write_text(json.dumps(manifest), encoding="utf-8")
        return dataset, manifest_path

    def test_complete_approved_fixture_passes_configurable_small_gate(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, manifest = self.write_fixture(Path(tmp))
            result = audit(dataset, manifest, min_tokens=1)
            self.assertTrue(result["trainable"])
            self.assertEqual(result["record_count"], 2)

    def test_pending_manifest_is_blocked(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, manifest = self.write_fixture(Path(tmp), status="pending")
            result = audit(dataset, manifest, min_tokens=1)
            self.assertFalse(result["trainable"])
            self.assertIn("rights_status:pending", result["blocking_reasons"])

    def test_missing_language_profiles_are_blocked(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, manifest = self.write_fixture(Path(tmp), languages=["de", "en"])
            result = audit(dataset, manifest, min_tokens=1)
            self.assertIn("missing_language_profiles:ar,ar-tn,es,fr", result["blocking_reasons"])

    def test_personal_data_is_blocked(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, manifest = self.write_fixture(Path(tmp), personal=True)
            result = audit(dataset, manifest, min_tokens=1)
            self.assertIn("personal_data_not_cleared", result["blocking_reasons"])

    def test_hash_tampering_is_detected(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, manifest = self.write_fixture(Path(tmp))
            dataset.write_text(dataset.read_text(encoding="utf-8") + "\n", encoding="utf-8")
            result = audit(dataset, manifest, min_tokens=1)
            self.assertIn("content_sha256_mismatch", result["blocking_reasons"])

    def test_small_corpus_is_not_trainable(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, manifest = self.write_fixture(Path(tmp))
            result = audit(dataset, manifest, min_tokens=1000)
            self.assertTrue(any(item.startswith("below_minimum_tokens:") for item in result["blocking_reasons"]))


if __name__ == "__main__":
    unittest.main()
