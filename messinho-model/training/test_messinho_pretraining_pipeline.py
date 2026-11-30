"""Direct fail-closed tests for the raw multilingual MESSINHO pretraining pipeline."""
import hashlib
import json
from pathlib import Path
import tempfile
import unittest
from unittest import mock

import messinho_pretraining_pipeline
from messinho_dataset_manifest import DatasetManifest, RightsStatus, save_manifest
from messinho_pretraining_pipeline import prepare_pretraining_dataset


LANGUAGES = ("de", "en", "fr", "es", "ar", "ar-tn")
TEXTS = {
    "de": "Dies ist ein kurzer deutscher Beispielsatz für MESSINHO.",
    "en": "This is a short English example sentence for MESSINHO.",
    "fr": "Ceci est une courte phrase française pour MESSINHO.",
    "es": "Esta es una frase breve en español para MESSINHO.",
    "ar": "هذه جملة عربية قصيرة تجريبية لميسينهو.",
    "ar-tn": "Hedhi jomla tounsia sghira test lel MESSINHO.",
}
SOURCE_TAGS = {
    "de": "de-DE", "en": "en-US", "fr": "fr-FR",
    "es": "es-ES", "ar": "ar", "ar-tn": "aeb",
}


class MessinhoPretrainingPipelineTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.dataset = self.root / "approved-pretraining.jsonl"
        self.manifest = self.root / "approved-pretraining.manifest.json"
        self.tokenizer = self.root / "pretraining-tokenizer.json"
        self.rows = [
            self._record(language, index)
            for language in LANGUAGES
            for index in range(2)
        ]
        self._write_dataset_and_manifest()

    def tearDown(self):
        self.temp.cleanup()

    @staticmethod
    def _record(language, index):
        return {
            "text": f"{TEXTS[language]} Beispiel {index} mit Kennung {language}-{index}.",
            "language_profile": language,
            "review_status": "approved",
            "reviewed_by": f"content-reviewer-{language}",
            "review_reference": f"CONTENT-{language}-001",
            "language_review_status": "approved",
            "language_reviewed_by": f"language-reviewer-{language}",
            "language_review_reference": f"LANG-{language}-001",
            "privacy_review_status": "cleared",
            "privacy_reviewed_by": "privacy-reviewer",
            "privacy_review_reference": "PRIVACY-FIXTURE-001",
            "source_dataset_id": "messinho-original-synthetic-fixture",
            "source_record_id": f"{language}-{index:03d}",
            "source_language_tag": SOURCE_TAGS[language],
            "source_uri": f"https://example.invalid/source/{language}/{index}",
            "source_license_identifiers": ["CC0-1.0"],
            "source_license_evidence_uri": "https://example.invalid/licenses/CC0-1.0",
            "source_attribution": "Original synthetic fixture; no external source.",
            "source_rights_status": "approved",
            "source_approved_by": "fixture-rights-reviewer",
            "source_approval_reference": "RIGHTS-FIXTURE-001",
        }

    def _write_dataset_and_manifest(self, rights_status=RightsStatus.APPROVED):
        self.dataset.write_text(
            "".join(json.dumps(row, ensure_ascii=False) + "\n" for row in self.rows),
            encoding="utf-8",
        )
        manifest = DatasetManifest(
            dataset_id="messinho-pretraining-pipeline-fixture",
            version="1.0.0",
            description="Temporary original synthetic fixture for pretraining tests",
            source_name="MESSINHO synthetic test fixture",
            source_uri="https://example.invalid/messinho-pretraining-fixture",
            provenance="Original synthetic sentences; no user or third-party corpus",
            license_name="Per-record CC0-1.0 synthetic fixture",
            license_evidence_uri="https://example.invalid/messinho-fixture-license",
            rights_status=rights_status,
            content_sha256=hashlib.sha256(self.dataset.read_bytes()).hexdigest(),
            record_count=len(self.rows),
            language_tags=LANGUAGES,
            contains_personal_data=False,
            approved_by="fixture-owner" if rights_status == RightsStatus.APPROVED else "",
            approval_reference="FIXTURE-APPROVAL-001" if rights_status == RightsStatus.APPROVED else "",
            record_level_rights_required=True,
        )
        save_manifest(manifest, self.manifest, overwrite=True)

    def _prepare(self, **kwargs):
        options = {
            "min_tokens": 1,
            "validation_fraction": 0.5,
            "seed": 17,
            "vocab_size": 300,
            "model_vocab_size": 512,
            "required_languages": LANGUAGES,
        }
        options.update(kwargs)
        return prepare_pretraining_dataset(self.manifest, self.dataset, **options)

    def test_prepares_six_profiles_with_isolated_stratified_splits_only(self):
        prepared = self._prepare()
        self.assertEqual(prepared.metadata["status"], "prepared_only")
        self.assertFalse(prepared.metadata["training_started"])
        self.assertTrue(prepared.metadata["provider_independent"])
        self.assertEqual(prepared.metadata["external_provider_calls"], 0)
        self.assertEqual(prepared.metadata["record_count"], 12)
        self.assertEqual(set(prepared.metadata["language_counts"]), set(LANGUAGES))
        self.assertEqual(set(prepared.metadata["train_language_counts"]), set(LANGUAGES))
        self.assertEqual(set(prepared.metadata["validation_language_counts"]), set(LANGUAGES))
        self.assertTrue(prepared.metadata["split_before_tokenization"])
        self.assertTrue(prepared.metadata["language_stratified_split"])
        self.assertEqual(prepared.metadata["tokenizer_trained_on"], "train_split_only")
        expected_exact_tokens = sum(
            len(sequence) - 2
            for sequence in prepared.train_sequences + prepared.validation_sequences
        )
        self.assertEqual(prepared.metadata["exact_token_count"], expected_exact_tokens)
        self.assertEqual(prepared.metadata["minimum_exact_tokens"], 1)
        self.assertEqual(
            sum(prepared.metadata["exact_token_counts_by_language"].values()),
            expected_exact_tokens,
        )

    def test_split_and_tokenizer_preparation_are_deterministic(self):
        first = self._prepare(seed=29)
        second = self._prepare(seed=29)
        self.assertEqual(first.train_sequences, second.train_sequences)
        self.assertEqual(first.validation_sequences, second.validation_sequences)
        self.assertEqual(first.metadata["tokenizer_sha256"], second.metadata["tokenizer_sha256"])

    def test_minimum_gate_uses_exact_tokenizer_count_and_precedes_artifact_write(self):
        prepared = self._prepare()
        exact_tokens = prepared.metadata["exact_token_count"]
        with self.assertRaisesRegex(
            PermissionError, "minimum exact MESSINHO tokenizer-token gate"
        ):
            self._prepare(min_tokens=exact_tokens + 1, tokenizer_path=self.tokenizer)
        self.assertFalse(self.tokenizer.exists())

        accepted = self._prepare(min_tokens=exact_tokens, tokenizer_path=self.tokenizer)
        self.assertEqual(accepted.metadata["exact_token_count"], exact_tokens)
        self.assertTrue(self.tokenizer.is_file())

    def test_tokenizer_is_written_once_and_never_overwritten(self):
        prepared = self._prepare(tokenizer_path=self.tokenizer)
        self.assertTrue(self.tokenizer.is_file())
        self.assertEqual(
            prepared.metadata["tokenizer_sha256"],
            hashlib.sha256(self.tokenizer.read_bytes()).hexdigest(),
        )
        with self.assertRaises(FileExistsError):
            self._prepare(tokenizer_path=self.tokenizer)

    def test_pending_manifest_rights_block_preparation(self):
        self._write_dataset_and_manifest(RightsStatus.PENDING)
        with self.assertRaises(PermissionError):
            self._prepare()
        self.assertFalse(self.tokenizer.exists())

    def test_personal_data_manifest_is_blocked(self):
        data = json.loads(self.manifest.read_text(encoding="utf-8"))
        data["contains_personal_data"] = True
        self.manifest.write_text(json.dumps(data), encoding="utf-8")
        with self.assertRaises(ValueError):
            self._prepare()

    def test_record_source_rights_must_be_approved(self):
        self.rows[0]["source_rights_status"] = "pending"
        self._write_dataset_and_manifest()
        with self.assertRaises(PermissionError):
            self._prepare()

    def test_content_language_and_privacy_reviews_are_independent_gates(self):
        for field, value in (
            ("review_status", "pending_review"),
            ("language_review_status", "pending_review"),
            ("privacy_review_status", "pending"),
        ):
            with self.subTest(field=field):
                original = self.rows[0][field]
                self.rows[0][field] = value
                self._write_dataset_and_manifest()
                with self.assertRaises(ValueError):
                    self._prepare()
                self.rows[0][field] = original

    def test_missing_reviewer_evidence_is_blocked(self):
        del self.rows[0]["privacy_review_reference"]
        self._write_dataset_and_manifest()
        with self.assertRaisesRegex(ValueError, "privacy_review_reference"):
            self._prepare()

    def test_unknown_or_mixed_source_licenses_are_blocked(self):
        for identifiers in (["CC0-1.0", "CC-BY-4.0"], ["LicenseRef-Unknown"]):
            with self.subTest(identifiers=identifiers):
                self.rows[0]["source_license_identifiers"] = identifiers
                self._write_dataset_and_manifest()
                with self.assertRaises(PermissionError):
                    self._prepare()
        self.rows[0]["source_license_identifiers"] = ["CC0-1.0"]

    def test_duplicate_source_record_ids_are_blocked(self):
        self.rows[1]["source_record_id"] = self.rows[0]["source_record_id"]
        self._write_dataset_and_manifest()
        with self.assertRaisesRegex(ValueError, "duplicate source record"):
            self._prepare()

    def test_duplicate_text_is_blocked(self):
        self.rows[1]["text"] = self.rows[0]["text"]
        self._write_dataset_and_manifest()
        with self.assertRaisesRegex(ValueError, "duplicate text"):
            self._prepare()

    def test_near_duplicate_screening_metadata_is_recorded(self):
        prepared = self._prepare()
        screening = prepared.metadata["near_duplicate_screening"]
        self.assertEqual(screening["status"], "completed")
        self.assertEqual(screening["algorithm"], "word-trigram-minhash-lsh-v1")
        self.assertEqual(screening["screening_mode"], "approximate_lsh_candidate_screen")
        self.assertFalse(screening["is_exhaustive"])
        self.assertEqual(screening["decision_scope"], "candidate_pairs_only")
        self.assertGreater(screening["candidate_probability_at_threshold"], 0.99)
        self.assertEqual(screening["records_scanned"], len(self.rows))
        self.assertEqual(screening["near_duplicate_pairs"], 0)
        self.assertEqual(screening["similarity_metric"], "jaccard")
        self.assertEqual(screening["similarity_threshold"], 0.92)

    def test_near_duplicate_content_is_blocked_before_tokenizer_creation(self):
        base = " ".join(
            f"Der zentrale Mittelfeldspieler nimmt den Ball unter Druck an, "
            f"scannt das Feld und spielt präzise in den freien Raum Sequenz{index}."
            for index in range(40)
        )
        near_duplicate = base.replace("präzise", "sauber", 1)
        self.rows[0]["text"] = base
        self.rows[1]["text"] = near_duplicate
        self._write_dataset_and_manifest()
        with self.assertRaisesRegex(ValueError, "near-duplicate content detected"):
            self._prepare(tokenizer_path=self.tokenizer)
        self.assertFalse(self.tokenizer.exists())

    def test_short_records_are_reported_as_exact_only_screened(self):
        self.rows[0]["text"] = "Hallo Welt"
        self._write_dataset_and_manifest()
        prepared = self._prepare()
        self.assertEqual(
            prepared.metadata["near_duplicate_screening"]["short_records_exact_only_count"],
            1,
        )

    def test_near_duplicate_candidate_limit_fails_closed(self):
        from messinho_pretraining_pipeline import _scan_near_duplicates
        text = "Ein längerer Beispielsatz mit genügend Wörtern für den Duplikatabgleich."
        with self.assertRaisesRegex(ValueError, "candidate-pair safety limit"):
            _scan_near_duplicates([(text, "de"), (text, "de")], max_candidate_pairs=0)

    def test_declared_near_duplicate_cluster_is_blocked(self):
        self.rows[0]["minhash_cluster_size"] = 2
        self._write_dataset_and_manifest()
        with self.assertRaisesRegex(ValueError, "near-duplicate cluster"):
            self._prepare()

    def test_invalid_minhash_cluster_size_is_blocked(self):
        self.rows[0]["minhash_cluster_size"] = 0
        self._write_dataset_and_manifest()
        with self.assertRaisesRegex(ValueError, "invalid minhash_cluster_size"):
            self._prepare()

    def test_record_level_rights_metadata_is_mandatory(self):
        data = json.loads(self.manifest.read_text(encoding="utf-8"))
        data["record_level_rights_required"] = False
        self.manifest.write_text(json.dumps(data), encoding="utf-8")
        with self.assertRaises(PermissionError):
            self._prepare()

    def test_missing_or_thin_language_profiles_are_blocked(self):
        self.rows = [row for row in self.rows if row["language_profile"] != "ar-tn"]
        self._write_dataset_and_manifest()
        with self.assertRaisesRegex(ValueError, "missing language profiles"):
            self._prepare()
        self.rows = [
            self._record(language, index)
            for language in LANGUAGES
            for index in range(2)
        ]
        self.rows = [
            row for row in self.rows
            if not (row["language_profile"] == "ar-tn" and row["source_record_id"].endswith("001"))
        ]
        self._write_dataset_and_manifest()
        with self.assertRaisesRegex(ValueError, "at least two records"):
            self._prepare()

    def test_pretraining_records_are_parsed_from_the_hashed_snapshot(self):
        original_bytes = self.dataset.read_bytes()
        original_reader = messinho_pretraining_pipeline._read_pretraining_records

        def replace_path_then_parse(snapshot, *, required_languages):
            replacement = self.root / "replacement-pretraining.jsonl"
            replacement.write_text('{"text":"unapproved replacement"}\\n', encoding="utf-8")
            replacement.replace(self.dataset)
            return original_reader(snapshot, required_languages=required_languages)

        with mock.patch.object(
            messinho_pretraining_pipeline,
            "_read_pretraining_records",
            side_effect=replace_path_then_parse,
        ):
            prepared = self._prepare()

        self.assertEqual(
            prepared.metadata["dataset_sha256"],
            hashlib.sha256(original_bytes).hexdigest(),
        )
        self.assertEqual(prepared.metadata["record_count"], len(self.rows))

    def test_symlink_pretraining_dataset_is_rejected(self):
        target = self.root / "real-pretraining.jsonl"
        self.dataset.replace(target)
        self.dataset.symlink_to(target)
        with self.assertRaisesRegex(ValueError, "regular non-symlink"):
            self._prepare()
        self.assertFalse(self.tokenizer.exists())

    def test_manifest_hash_mismatch_is_blocked(self):
        self.dataset.write_text(self.dataset.read_text(encoding="utf-8") + "\n", encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "content hash does not match"):
            self._prepare()

    def test_corpus_size_floor_blocks_before_tokenizer_creation(self):
        with self.assertRaisesRegex(
            PermissionError, "minimum exact MESSINHO tokenizer-token gate"
        ):
            self._prepare(min_tokens=10_000, tokenizer_path=self.tokenizer)
        self.assertFalse(self.tokenizer.exists())

    def test_invalid_split_and_vocabulary_bounds_are_blocked(self):
        invalid_fractions = (0, float("nan"), float("inf"), 10 ** 400, True, "0.5")
        for fraction in invalid_fractions:
            with self.subTest(validation_fraction=fraction):
                with self.assertRaisesRegex(ValueError, "validation_fraction"):
                    self._prepare(validation_fraction=fraction)
        for seed in (True, 1.5, "17"):
            with self.subTest(seed=seed):
                with self.assertRaisesRegex(ValueError, "seed"):
                    self._prepare(seed=seed)
        with self.assertRaisesRegex(ValueError, "tokenizer vocabulary"):
            self._prepare(vocab_size=300, model_vocab_size=259)

    def test_unsupported_record_fields_are_blocked(self):
        self.rows[0]["raw_prompt"] = "unreviewed free text"
        self._write_dataset_and_manifest()
        with self.assertRaisesRegex(ValueError, "unsupported fields"):
            self._prepare()


if __name__ == "__main__":
    unittest.main()
