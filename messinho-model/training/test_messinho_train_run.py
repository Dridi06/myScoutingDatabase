import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from messinho_dataset_manifest import DatasetManifest, RightsStatus, save_manifest
from messinho_checkpoints import verify_checkpoint
from messinho_transformer import ModelConfig
from messinho_training import TrainingConfig
from messinho_train_run import run_governed_training
from messinho_pretraining_run import run_governed_pretraining


class GovernedTrainingRunTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.dataset = self.root / "approved.jsonl"
        self.manifest = self.root / "approved.manifest.json"
        self.tokenizer = self.root / "tokenizer.json"
        self.checkpoint = self.root / "messinho.pt"
        languages = ["de", "en", "fr", "es", "ar", "ar-tn"]
        categories = [
            "smalltalk", "dialogue_context", "reasoning_math",
            "translation_explanation", "uncertainty_safety", "football_scouting",
        ]
        rows = []
        index = 0
        for language in languages:
            for category in categories:
                rows.append({
                    "text": f"TASK: {category}.fixture\nExample {index}: MESSINHO learns a short original sentence.",
                    "language_profile": language,
                    "task_category": category,
                    "review_status": "approved",
                    "reviewed_by": f"fixture-reviewer-{index}",
                    "review_reference": f"FIXTURE-{index:03d}",
                    "language_review_status": "approved",
                    "language_reviewed_by": f"native-reviewer-{language}",
                    "language_review_reference": f"LANG-FIXTURE-{index:03d}",
                    "privacy_review_status": "cleared",
                    "privacy_reviewed_by": "fixture-privacy-reviewer",
                    "privacy_review_reference": f"PRIVACY-FIXTURE-{index:03d}",
                })
                index += 1
        self.dataset.write_text(
            "".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows),
            encoding="utf-8",
        )
        self._write_manifest(RightsStatus.APPROVED)

    def tearDown(self):
        self.temp.cleanup()

    def _write_manifest(self, status):
        manifest = DatasetManifest(
            dataset_id="messinho-governed-fixture",
            version="1.0.0",
            description="Tiny synthetic test fixture for orchestration gates",
            source_name="MESSINHO test fixture",
            source_uri="https://example.invalid/messinho-fixture",
            provenance="Original synthetic test sentences",
            license_name="Project-authored test fixture",
            license_evidence_uri="https://example.invalid/fixture-rights",
            rights_status=status,
            content_sha256=hashlib.sha256(self.dataset.read_bytes()).hexdigest(),
            record_count=len(self.dataset.read_text(encoding="utf-8").splitlines()),
            language_tags=("de", "en", "fr", "es", "ar", "ar-tn"),
            contains_personal_data=False,
            approved_by="test-fixture-reviewer" if status == RightsStatus.APPROVED else "",
            approval_reference="TEST-FIXTURE-APPROVAL" if status == RightsStatus.APPROVED else "",
        )
        save_manifest(manifest, self.manifest, overwrite=True)

    def _configs(self):
        return (
            ModelConfig(vocab_size=300, context_length=32, n_layers=1,
                        d_model=16, n_heads=2, d_ff=32, dropout=0.0),
            TrainingConfig(seed=5, batch_size=1, max_steps=2,
                           validation_interval=1, checkpoint_interval=1,
                           warmup_steps=1, patience=2, learning_rate=0.01),
        )

    def test_context_below_chat_minimum_blocks_before_training_artifacts(self):
        _, training_config = self._configs()
        short_config = ModelConfig(
            vocab_size=300, context_length=16, n_layers=1,
            d_model=16, n_heads=2, d_ff=32, dropout=0.0,
        )
        with self.assertRaisesRegex(ValueError, "model_context_too_small_for_chat"):
            run_governed_training(
                self.dataset, self.manifest, self.tokenizer, self.checkpoint,
                min_tokens=1, model_config=short_config,
                training_config=training_config,
            )
        self.assertFalse(self.tokenizer.exists())
        self.assertFalse(self.checkpoint.exists())

    def test_pending_rights_block_before_tokenizer_or_checkpoint_creation(self):
        self._write_manifest(RightsStatus.PENDING)
        model_config, training_config = self._configs()
        with self.assertRaises(PermissionError):
            run_governed_training(
                self.dataset, self.manifest, self.tokenizer, self.checkpoint,
                min_tokens=1, model_config=model_config,
                training_config=training_config,
            )
        self.assertFalse(self.tokenizer.exists())
        self.assertFalse(self.checkpoint.exists())

    def test_minimum_corpus_gate_blocks_before_tokenizer_or_checkpoint_creation(self):
        model_config, training_config = self._configs()
        with self.assertRaisesRegex(PermissionError, "minimum exact MESSINHO tokenizer-token gate"):
            run_governed_training(
                self.dataset, self.manifest, self.tokenizer, self.checkpoint,
                min_tokens=10_000, model_config=model_config,
                training_config=training_config,
            )
        self.assertFalse(self.tokenizer.exists())
        self.assertFalse(self.checkpoint.exists())

    def test_approved_fixture_runs_end_to_end_and_writes_provenance(self):
        model_config, training_config = self._configs()
        report = run_governed_training(
            self.dataset, self.manifest, self.tokenizer, self.checkpoint,
            min_tokens=1, validation_fraction=1 / 6,
            model_config=model_config, training_config=training_config,
        )
        self.assertEqual(report["status"], "completed")
        self.assertTrue(report["provider_independent"])
        self.assertEqual(report["external_provider_calls"], 0)
        self.assertEqual(report["dataset"]["rights_status"], "approved")
        self.assertEqual(report["dataset"]["approved_by"], "test-fixture-reviewer")
        self.assertEqual(report["dataset"]["license_name"], "Project-authored test fixture")
        self.assertEqual(report["dataset"]["record_count"], 36)
        self.assertGreater(report["dataset"]["exact_token_count"], 0)
        self.assertEqual(report["dataset"]["minimum_exact_tokens"], 1)
        self.assertTrue(report["dataset"]["split_before_tokenization"])
        self.assertEqual(report["checkpoint"]["tokenizer_sha256"], report["tokenizer"]["sha256"])
        self.assertTrue(Path(report["run_report_path"]).is_file())
        saved = json.loads(Path(report["run_report_path"]).read_text(encoding="utf-8"))
        self.assertEqual(saved["dataset"]["sha256"], report["dataset"]["sha256"])
        self.assertTrue(self.checkpoint.is_file())
        self.assertTrue(self.tokenizer.is_file())

    def test_trained_checkpoint_runs_through_the_real_local_inference_worker(self):
        model_config, training_config = self._configs()
        run_governed_training(
            self.dataset, self.manifest, self.tokenizer, self.checkpoint,
            min_tokens=1, validation_fraction=1 / 6,
            model_config=model_config, training_config=training_config,
        )
        worker = Path(__file__).resolve().parents[2] / "messinho-model" / "inference" / "messinho_scratch_worker.py"
        env = os.environ.copy()
        env["MESSINHO_SCRATCH_CHECKPOINT"] = str(self.checkpoint)
        env["MESSINHO_SCRATCH_TOKENIZER"] = str(self.tokenizer)
        request = {
            "messages": [{"role": "user", "content": "Hallo MESSINHO."}],
            "max_new_tokens": 4,
        }
        process = subprocess.run(
            [sys.executable, "-u", str(worker)],
            input=json.dumps(request, ensure_ascii=False),
            text=True, capture_output=True, timeout=30,
            cwd=worker.parents[2], env=env, check=False,
        )
        self.assertEqual(process.returncode, 0, msg=process.stderr[-2000:])
        result = json.loads(process.stdout.strip())
        self.assertEqual(result.get("status"), "completed")
        self.assertIsInstance(result.get("content"), str)

    def test_existing_artifacts_are_never_overwritten(self):
        self.tokenizer.write_text("existing", encoding="utf-8")
        model_config, training_config = self._configs()
        with self.assertRaises(FileExistsError):
            run_governed_training(
                self.dataset, self.manifest, self.tokenizer, self.checkpoint,
                min_tokens=1, model_config=model_config,
                training_config=training_config,
            )
        self.assertEqual(self.tokenizer.read_text(encoding="utf-8"), "existing")


    def test_existing_checkpoint_manifest_is_never_overwritten(self):
        sidecar = self.checkpoint.with_suffix(self.checkpoint.suffix + ".json")
        sidecar.write_text("pre-existing manifest", encoding="utf-8")
        model_config, training_config = self._configs()
        with self.assertRaisesRegex(FileExistsError, "checkpoint manifest"):
            run_governed_training(
                self.dataset, self.manifest, self.tokenizer, self.checkpoint,
                min_tokens=1, model_config=model_config,
                training_config=training_config,
            )
        self.assertEqual(sidecar.read_text(encoding="utf-8"), "pre-existing manifest")
        self.assertFalse(self.tokenizer.exists())
        self.assertFalse(self.checkpoint.exists())

    def test_artifact_path_collisions_are_rejected_before_training(self):
        sidecar = self.checkpoint.with_suffix(self.checkpoint.suffix + ".json")
        model_config, training_config = self._configs()
        with self.assertRaisesRegex(ValueError, "training artifact paths collide"):
            run_governed_training(
                self.dataset, self.manifest, self.checkpoint, self.checkpoint,
                min_tokens=1, model_config=model_config,
                training_config=training_config,
            )
        with self.assertRaisesRegex(ValueError, "training artifact paths collide"):
            run_governed_training(
                self.dataset, self.manifest, sidecar, self.checkpoint,
                min_tokens=1, model_config=model_config,
                training_config=training_config,
            )
        self.assertFalse(self.tokenizer.exists())
        self.assertFalse(self.checkpoint.exists())
        self.assertFalse(sidecar.exists())

    def test_training_outputs_cannot_overwrite_dataset_or_manifest_inputs(self):
        original_dataset = self.dataset.read_bytes()
        original_manifest = self.manifest.read_bytes()
        model_config, training_config = self._configs()
        with self.assertRaisesRegex(ValueError, "collides with a training input"):
            run_governed_training(
                self.dataset, self.manifest, self.dataset, self.checkpoint,
                min_tokens=1, model_config=model_config,
                training_config=training_config,
            )
        with self.assertRaisesRegex(ValueError, "collides with a training input"):
            run_governed_training(
                self.dataset, self.manifest, self.manifest, self.checkpoint,
                min_tokens=1, model_config=model_config,
                training_config=training_config,
            )
        self.assertEqual(self.dataset.read_bytes(), original_dataset)
        self.assertEqual(self.manifest.read_bytes(), original_manifest)



class GovernedPretrainingRunTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.dataset = self.root / "approved-pretraining.jsonl"
        self.manifest = self.root / "approved-pretraining.manifest.json"
        self.tokenizer = self.root / "pretraining-tokenizer.json"
        self.checkpoint = self.root / "messinho-pretraining.pt"
        self.languages = ("de", "en", "fr", "es", "ar", "ar-tn")
        self.rows = []
        for language in self.languages:
            for index in range(2):
                self.rows.append({
                    "text": f"Original synthetic {language} pretraining sentence number {index} for MESSINHO.",
                    "language_profile": language,
                    "review_status": "approved",
                    "reviewed_by": f"content-reviewer-{language}",
                    "review_reference": f"CONTENT-{language}-001",
                    "language_review_status": "approved",
                    "language_reviewed_by": f"native-reviewer-{language}",
                    "language_review_reference": f"LANG-{language}-001",
                    "privacy_review_status": "cleared",
                    "privacy_reviewed_by": "privacy-reviewer",
                    "privacy_review_reference": "PRIVACY-FIXTURE-001",
                    "source_dataset_id": f"fixture-source-{language}",
                    "source_record_id": f"{language}-{index:03d}",
                    "source_language_tag": "aeb" if language == "ar-tn" else language,
                    "source_uri": f"https://example.invalid/source/{language}/{index}",
                    "source_license_identifiers": ["ODC-BY-1.0"],
                    "source_license_evidence_uri": "https://example.invalid/licenses/ODC-BY-1.0",
                    "source_attribution": "Original synthetic fixture; no external source.",
                    "source_rights_status": "approved",
                    "source_approved_by": "source-rights-reviewer",
                    "source_approval_reference": "RIGHTS-FIXTURE-001",
                })
        self._write_dataset()
        self._write_manifest(RightsStatus.APPROVED)

    def tearDown(self):
        self.temp.cleanup()

    def _write_dataset(self):
        self.dataset.write_text(
            "".join(json.dumps(row, ensure_ascii=False) + "\n" for row in self.rows),
            encoding="utf-8",
        )

    def _write_manifest(self, status):
        manifest = DatasetManifest(
            dataset_id="messinho-pretraining-run-fixture",
            version="1.0.0",
            description="Tiny synthetic fixture for governed pretraining runner",
            source_name="MESSINHO synthetic pretraining fixture",
            source_uri="https://example.invalid/pretraining-run-fixture",
            provenance="Original synthetic test sentences; no user or third-party data",
            license_name="Composite per-record ODC-BY-1.0 fixture",
            license_evidence_uri="https://example.invalid/pretraining-run-license",
            rights_status=status,
            content_sha256=hashlib.sha256(self.dataset.read_bytes()).hexdigest(),
            record_count=len(self.rows),
            language_tags=self.languages,
            contains_personal_data=False,
            approved_by="fixture-owner" if status == RightsStatus.APPROVED else "",
            approval_reference="FIXTURE-APPROVAL-001" if status == RightsStatus.APPROVED else "",
            record_level_rights_required=True,
        )
        save_manifest(manifest, self.manifest, overwrite=True)

    def _configs(self):
        return (
            ModelConfig(
                vocab_size=300, context_length=32, n_layers=1,
                d_model=16, n_heads=2, d_ff=32, dropout=0.0,
            ),
            TrainingConfig(
                seed=5, batch_size=1, max_steps=2,
                validation_interval=1, checkpoint_interval=1,
                warmup_steps=1, patience=2, learning_rate=0.01,
            ),
        )

    def test_context_below_chat_minimum_blocks_before_pretraining_artifacts(self):
        _, training_config = self._configs()
        short_config = ModelConfig(
            vocab_size=300, context_length=16, n_layers=1,
            d_model=16, n_heads=2, d_ff=32, dropout=0.0,
        )
        with self.assertRaisesRegex(ValueError, "model_context_too_small_for_chat"):
            run_governed_pretraining(
                self.dataset, self.manifest, self.tokenizer, self.checkpoint,
                min_tokens=1, model_config=short_config,
                training_config=training_config,
            )
        self.assertFalse(self.tokenizer.exists())
        self.assertFalse(self.checkpoint.exists())

    def test_exact_token_floor_blocks_before_pretraining_artifacts(self):
        model_config, training_config = self._configs()
        with self.assertRaisesRegex(
            PermissionError, "minimum exact MESSINHO tokenizer-token gate"
        ):
            run_governed_pretraining(
                self.dataset, self.manifest, self.tokenizer, self.checkpoint,
                min_tokens=100_000, model_config=model_config,
                training_config=training_config,
            )
        self.assertFalse(self.tokenizer.exists())
        self.assertFalse(self.checkpoint.exists())

    def test_pending_rights_block_before_any_pretraining_artifact(self):
        self._write_manifest(RightsStatus.PENDING)
        model_config, training_config = self._configs()
        with self.assertRaises(PermissionError):
            run_governed_pretraining(
                self.dataset, self.manifest, self.tokenizer, self.checkpoint,
                min_tokens=1, model_config=model_config,
                training_config=training_config,
            )
        self.assertFalse(self.tokenizer.exists())
        self.assertFalse(self.checkpoint.exists())

    def test_approved_fixture_trains_and_reports_a_local_checkpoint(self):
        model_config, training_config = self._configs()
        report = run_governed_pretraining(
            self.dataset, self.manifest, self.tokenizer, self.checkpoint,
            min_tokens=1, validation_fraction=0.25,
            model_config=model_config, training_config=training_config,
        )
        self.assertEqual(report["status"], "completed")
        self.assertEqual(report["objective"], "causal_language_model_pretraining")
        self.assertTrue(report["provider_independent"])
        self.assertEqual(report["external_provider_calls"], 0)
        self.assertEqual(report["dataset"]["rights_status"], "approved")
        self.assertTrue(report["dataset"]["record_level_rights_required"])
        screening = report["dataset"]["near_duplicate_screening"]
        self.assertEqual(screening["status"], "completed")
        self.assertEqual(screening["records_scanned"], len(self.rows))
        self.assertFalse(screening["is_exhaustive"])
        self.assertEqual(set(report["dataset"]["train_language_counts"]), set(self.languages))
        self.assertEqual(set(report["dataset"]["validation_language_counts"]), set(self.languages))
        self.assertEqual(
            sum(report["dataset"]["language_token_counts"].values()),
            report["dataset"]["approximate_whitespace_tokens"],
        )
        self.assertEqual(
            sum(report["dataset"]["exact_token_counts_by_language"].values()),
            report["dataset"]["exact_token_count"],
        )
        self.assertEqual(report["dataset"]["minimum_exact_tokens"], 1)
        self.assertEqual(
            report["checkpoint"]["tokenizer_sha256"],
            report["tokenizer"]["sha256"],
        )
        self.assertTrue(self.tokenizer.is_file())
        self.assertTrue(self.checkpoint.is_file())
        self.assertTrue(Path(report["run_report_path"]).is_file())
        # Import locally at the pretraining assertion boundary so the test is
        # independent of module-level import ordering in unittest discovery.
        from messinho_checkpoints import verify_checkpoint as verify_pretraining_checkpoint
        checkpoint_manifest = verify_pretraining_checkpoint(self.checkpoint)
        self.assertEqual(
            checkpoint_manifest["tokenizer_sha256"],
            report["tokenizer"]["sha256"],
        )
        worker = Path(__file__).resolve().parents[2] / "messinho-model" / "inference" / "messinho_scratch_worker.py"
        env = os.environ.copy()
        env["MESSINHO_SCRATCH_CHECKPOINT"] = str(self.checkpoint)
        env["MESSINHO_SCRATCH_TOKENIZER"] = str(self.tokenizer)
        request = {
            "messages": [{"role": "user", "content": "Hallo MESSINHO."}],
            "max_new_tokens": 4,
        }
        process = subprocess.run(
            [sys.executable, "-u", str(worker)],
            input=json.dumps(request, ensure_ascii=False),
            text=True, capture_output=True, timeout=30,
            cwd=worker.parents[2], env=env, check=False,
        )
        self.assertEqual(process.returncode, 0, msg=process.stderr[-2000:])
        inference_result = json.loads(process.stdout.strip())
        self.assertEqual(inference_result.get("status"), "completed")
        self.assertIsInstance(inference_result.get("content"), str)


if __name__ == "__main__":
    unittest.main()
