import hashlib
import json
from pathlib import Path
import tempfile
import unittest
import torch

from messinho_dataset_manifest import DatasetManifest, RightsStatus, save_manifest
from messinho_dataset_pipeline import prepare_training_dataset
from messinho_transformer import MessinhoTransformer, ModelConfig
from messinho_training import TrainingConfig, train_model
from messinho_checkpoints import load_checkpoint, verify_checkpoint


class DatasetPipelineTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.dataset_path = self.root / "synthetic.jsonl"
        self.manifest_path = self.root / "manifest.json"
        self.tokenizer_path = self.root / "tokenizer.json"
        self.documents = [
            ("Guten Morgen. Wie geht es dir heute?", "de", "smalltalk"),
            ("Mir geht es gut, danke. Und dir?", "de", "dialogue_context"),
            ("Ich lerne Deutsch und Mathematik.", "de", "reasoning_math"),
            ("A football scout evaluates movement and decision making.", "en", "football_scouting"),
            ("لاعب كرة القدم يحتاج إلى سرعة واتخاذ القرار.", "ar", "football_scouting"),
            ("Der Spieler ist nicht unbedingt langsam, aber seine Beschleunigung ist begrenzt.", "de", "uncertainty_safety"),
            ("What would you like to discuss today?", "en", "smalltalk"),
            ("Hoy llueve, así que me quedo en casa.", "es", "dialogue_context"),
            ("La conversation doit rester claire et naturelle.", "fr", "translation_explanation"),
            ("Labes, hamdoullah! W enti, labes?", "ar-tn", "smalltalk"),
        ]
        self._write_documents(self.documents)
        self._write_manifest(RightsStatus.APPROVED)

    def tearDown(self):
        self.temp.cleanup()

    def _write_documents(self, documents, *, source_metadata=False, source_rights_status="approved"):
        self.documents = list(documents)
        rows = []
        for index, item in enumerate(documents):
            text, language, category = item
            row = {
                "text": text,
                "language_profile": language,
                "task_category": category,
                "review_status": "approved",
                "reviewed_by": f"fixture-reviewer-{index}",
                "review_reference": f"FIXTURE-{index:03d}",
            }
            if source_metadata:
                row.update({
                    "source_dataset_id": "fixture-source",
                    "source_record_id": f"fixture-record-{index:03d}",
                    "source_uri": f"https://example.invalid/source/{index}",
                    "source_license_identifiers": ["CC0-1.0"],
                    "source_license_evidence_uri": "https://example.invalid/license",
                    "source_attribution": "Synthetic fixture source attribution",
                    "source_rights_status": source_rights_status,
                    "source_approved_by": "source-reviewer" if source_rights_status == "approved" else "",
                    "source_approval_reference": "SOURCE-REVIEW-001" if source_rights_status == "approved" else "",
                })
            rows.append(row)
        self.dataset_path.write_text(
            "".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows),
            encoding="utf-8",
        )

    def _write_manifest(
        self, status, *, record_count=None, personal=False,
        record_level_rights_required=False,
    ):
        manifest = DatasetManifest(
            dataset_id="messinho-synthetic-fixture",
            version="1.0.0",
            description="Authored synthetic multilingual smoke-test documents",
            source_name="MESSINHO project-authored synthetic fixtures",
            source_uri="https://example.invalid/messinho-synthetic-fixtures",
            provenance="Generated from manually authored test examples; no user or third-party corpus",
            license_name="Project-authored synthetic test content",
            license_evidence_uri="https://example.invalid/project-content-policy",
            rights_status=status,
            content_sha256=hashlib.sha256(self.dataset_path.read_bytes()).hexdigest(),
            record_count=len(self.documents) if record_count is None else record_count,
            language_tags=("de", "en", "fr", "es", "ar", "ar-tn"),
            contains_personal_data=personal,
            approved_by="project-owner-test-fixture",
            approval_reference="synthetic-fixture-only",
            record_level_rights_required=record_level_rights_required,
        )
        save_manifest(manifest, self.manifest_path)

    def test_prepares_rights_approved_documents_and_saves_matching_tokenizer(self):
        prepared = prepare_training_dataset(
            self.manifest_path, self.dataset_path,
            tokenizer_path=self.tokenizer_path, validation_fraction=0.2, seed=23,
        )
        self.assertEqual(prepared.metadata["status"], "prepared_only")
        self.assertTrue(prepared.metadata["split_before_tokenization"])
        self.assertEqual(prepared.metadata["tokenizer_trained_on"], "train_split_only")
        self.assertFalse(prepared.metadata["training_started"])
        self.assertEqual(len(prepared.train_sequences), 8)
        self.assertEqual(len(prepared.validation_sequences), 2)
        self.assertTrue(self.tokenizer_path.is_file())
        self.assertEqual(prepared.metadata["tokenizer_sha256"],
                         hashlib.sha256(self.tokenizer_path.read_bytes()).hexdigest())
        self.assertTrue(all(sequence[0] == 1 and sequence[-1] == 2
                            for sequence in prepared.train_sequences + prepared.validation_sequences))

    def test_split_is_reproducible_for_the_same_seed(self):
        first = prepare_training_dataset(
            self.manifest_path, self.dataset_path, validation_fraction=0.2, seed=41
        )
        second = prepare_training_dataset(
            self.manifest_path, self.dataset_path, validation_fraction=0.2, seed=41
        )
        self.assertEqual(first.train_sequences, second.train_sequences)
        self.assertEqual(first.validation_sequences, second.validation_sequences)
        self.assertEqual(first.metadata["tokenizer_sha256"], second.metadata["tokenizer_sha256"])

    def test_rejects_pending_rights_before_preparing_any_tokens(self):
        self._write_manifest(RightsStatus.PENDING)
        with self.assertRaises(PermissionError):
            prepare_training_dataset(self.manifest_path, self.dataset_path)
        self.assertFalse(self.tokenizer_path.exists())

    def test_rejects_unreviewed_record_before_tokenizer_creation(self):
        rows = [json.loads(line) for line in self.dataset_path.read_text(encoding="utf-8").splitlines()]
        rows[0]["review_status"] = "pending_review"
        self.dataset_path.write_text(
            "".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows), encoding="utf-8"
        )
        self._write_manifest(RightsStatus.APPROVED)
        with self.assertRaisesRegex(ValueError, "review_not_approved"):
            prepare_training_dataset(self.manifest_path, self.dataset_path,
                                     tokenizer_path=self.tokenizer_path)
        self.assertFalse(self.tokenizer_path.exists())

    def test_rejects_missing_record_language_metadata(self):
        rows = [json.loads(line) for line in self.dataset_path.read_text(encoding="utf-8").splitlines()]
        del rows[0]["language_profile"]
        self.dataset_path.write_text(
            "".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows), encoding="utf-8"
        )
        self._write_manifest(RightsStatus.APPROVED)
        with self.assertRaisesRegex(ValueError, "missing_field:language_profile"):
            prepare_training_dataset(self.manifest_path, self.dataset_path)

    def test_rejects_content_hash_mismatch(self):
        self.dataset_path.write_text(self.dataset_path.read_text(encoding="utf-8") + "\n",
                                     encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "content hash"):
            prepare_training_dataset(self.manifest_path, self.dataset_path)

    def test_rejects_record_count_mismatch(self):
        self._write_manifest(RightsStatus.APPROVED, record_count=999)
        with self.assertRaisesRegex(ValueError, "record count"):
            prepare_training_dataset(self.manifest_path, self.dataset_path)

    def test_manifest_rejects_personal_data_marked_approved(self):
        with self.assertRaises(ValueError):
            self._write_manifest(RightsStatus.APPROVED, personal=True)

    def test_rejects_tokenizer_vocabulary_larger_than_model(self):
        with self.assertRaisesRegex(ValueError, "fit the configured model"):
            prepare_training_dataset(
                self.manifest_path, self.dataset_path, vocab_size=5000, model_vocab_size=4096
            )

    def test_prepared_dataset_trains_a_checkpoint_loadable_by_local_inference(self):
        prepared = prepare_training_dataset(
            self.manifest_path, self.dataset_path,
            tokenizer_path=self.tokenizer_path, validation_fraction=0.2, seed=29,
        )
        model_config = ModelConfig(
            vocab_size=4096, context_length=32, n_layers=1,
            d_model=16, n_heads=2, d_ff=32, dropout=0.0,
        )
        model = MessinhoTransformer(model_config, seed=7)
        training_config = TrainingConfig(
            seed=7, batch_size=2, learning_rate=0.01, max_steps=2,
            validation_interval=1, checkpoint_interval=1, warmup_steps=1,
            patience=2,
        )
        checkpoint_path = self.root / "messinho.pt"
        result = train_model(
            model, prepared.train_sequences, prepared.validation_sequences,
            training_config, checkpoint_path=checkpoint_path,
            tokenizer_sha256=prepared.metadata["tokenizer_sha256"],
        )
        self.assertEqual(result["steps_completed"], 2)
        checkpoint_manifest = verify_checkpoint(checkpoint_path)
        self.assertEqual(
            checkpoint_manifest["tokenizer_sha256"],
            prepared.metadata["tokenizer_sha256"],
        )
        restored = MessinhoTransformer(model_config, seed=99)
        load_checkpoint(checkpoint_path, restored)
        self.assertTrue(torch.equal(
            model.token_embedding.weight, restored.token_embedding.weight
        ))

    def test_project_curriculum_candidate_is_rejected_until_owner_approval(self):
        datasets = Path(__file__).resolve().parents[1] / "datasets"
        candidate_tokenizer = self.root / "must-not-be-created.json"
        with self.assertRaises(PermissionError):
            prepare_training_dataset(
                datasets / "synthetic_dialogue_v0_1.manifest.json",
                datasets / "synthetic_dialogue_v0_1.jsonl",
                tokenizer_path=candidate_tokenizer,
            )
        self.assertFalse(candidate_tokenizer.exists())

    def test_project_curriculum_has_explicit_task_labels_and_target_turns(self):
        datasets = Path(__file__).resolve().parents[1] / "datasets"
        candidate = datasets / "synthetic_dialogue_v0_1.jsonl"
        records = [json.loads(line)["text"] for line in candidate.read_text(encoding="utf-8").splitlines()
                   if line.strip()]
        self.assertEqual(len(records), 17)
        task_labels = []
        for record in records:
            lines = record.splitlines()
            task = next((line for line in lines if line.startswith("TASK: ")), None)
            self.assertIsNotNone(task)
            self.assertTrue(any(line.startswith("<|user|>") for line in lines))
            self.assertTrue(any(line.startswith("<|assistant|>") for line in lines))
            self.assertTrue(record.rsplit("<|assistant|>", 1)[-1].strip())
            task_labels.append(task)
        self.assertEqual(len(task_labels), len(set(task_labels)))


    def test_rejects_external_source_without_record_level_license_provenance(self):
        self._write_manifest(RightsStatus.APPROVED, record_level_rights_required=True)
        with self.assertRaisesRegex(ValueError, "missing_source_field:source_dataset_id"):
            prepare_training_dataset(
                self.manifest_path, self.dataset_path,
                tokenizer_path=self.tokenizer_path,
            )
        self.assertFalse(self.tokenizer_path.exists())

    def test_accepts_complete_approved_record_level_source_metadata(self):
        self._write_documents(self.documents, source_metadata=True)
        self._write_manifest(RightsStatus.APPROVED, record_level_rights_required=True)
        prepared = prepare_training_dataset(
            self.manifest_path, self.dataset_path, validation_fraction=0.2, seed=31
        )
        self.assertTrue(prepared.metadata["record_level_rights_required"])
        self.assertFalse(prepared.metadata["training_started"])

    def test_rejects_pending_record_level_source_rights_before_tokenizer_creation(self):
        self._write_documents(
            self.documents, source_metadata=True, source_rights_status="pending"
        )
        self._write_manifest(RightsStatus.APPROVED, record_level_rights_required=True)
        with self.assertRaisesRegex(ValueError, "source_rights_not_approved"):
            prepare_training_dataset(
                self.manifest_path, self.dataset_path,
                tokenizer_path=self.tokenizer_path,
            )
        self.assertFalse(self.tokenizer_path.exists())

    def test_rejects_noncommercial_or_unclear_record_license_before_tokenizer_creation(self):
        self._write_documents(self.documents, source_metadata=True)
        rows = [json.loads(line) for line in self.dataset_path.read_text(encoding="utf-8").splitlines()]
        rows[0]["source_license_identifiers"] = ["Various"]
        self.dataset_path.write_text(
            "".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows),
            encoding="utf-8",
        )
        self._write_manifest(RightsStatus.APPROVED, record_level_rights_required=True)
        with self.assertRaisesRegex(ValueError, "source_license_not_allowed_for_training"):
            prepare_training_dataset(
                self.manifest_path, self.dataset_path,
                tokenizer_path=self.tokenizer_path,
            )
        self.assertFalse(self.tokenizer_path.exists())


    def test_rejects_unrecognized_source_license_before_tokenizer_creation(self):
        self._write_documents(self.documents, source_metadata=True)
        rows = [json.loads(line) for line in self.dataset_path.read_text(encoding="utf-8").splitlines()]
        rows[0]["source_license_identifiers"] = ["CC-BY-4.0-UNVERIFIED"]
        self.dataset_path.write_text(
            "".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows),
            encoding="utf-8",
        )
        self._write_manifest(RightsStatus.APPROVED, record_level_rights_required=True)
        with self.assertRaisesRegex(ValueError, "source_license_not_allowed_for_training"):
            prepare_training_dataset(
                self.manifest_path, self.dataset_path,
                tokenizer_path=self.tokenizer_path,
            )
        self.assertFalse(self.tokenizer_path.exists())


    def test_rejects_duplicate_record_keys_before_tokenizer_creation(self):
        rows = self.dataset_path.read_text(encoding="utf-8").splitlines()
        rows[0] = rows[0].replace(
            '"review_status": "approved"',
            '"review_status": "pending_review", "review_status": "approved"',
            1,
        )
        self.dataset_path.write_text("\n".join(rows) + "\n", encoding="utf-8")
        self._write_manifest(RightsStatus.APPROVED)
        with self.assertRaisesRegex(ValueError, "duplicate JSON key: review_status"):
            prepare_training_dataset(
                self.manifest_path, self.dataset_path,
                tokenizer_path=self.tokenizer_path,
            )
        self.assertFalse(self.tokenizer_path.exists())

if __name__ == "__main__":
    unittest.main()
