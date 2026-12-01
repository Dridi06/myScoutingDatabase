import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import torch

from messinho_transformer import MessinhoTransformer, ModelConfig
from messinho_checkpoints import (
    load_checkpoint, save_checkpoint, validate_completed_training_checkpoint,
    verify_checkpoint,
)


class CheckpointTests(unittest.TestCase):
    def config(self):
        return ModelConfig(vocab_size=300, context_length=8, n_layers=1,
                           d_model=16, n_heads=2, d_ff=32, dropout=0.0)

    def test_save_verify_and_restore_model_optimizer(self):
        model = MessinhoTransformer(self.config(), seed=4)
        optimizer = torch.optim.AdamW(model.parameters(), lr=0.001)
        original = model.token_embedding.weight.detach().clone()
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "messinho-step-00001.pt"
            manifest = save_checkpoint(path, model, 1, optimizer=optimizer,
                                       extra_metadata={"purpose": "synthetic-test"})
            self.assertEqual(verify_checkpoint(path)["sha256"], manifest["sha256"])
            restored = MessinhoTransformer(self.config(), seed=99)
            restored_optimizer = torch.optim.AdamW(restored.parameters(), lr=0.5)
            state = load_checkpoint(path, restored, restored_optimizer)
            self.assertEqual(state["step"], 1)
            self.assertEqual(state["extra_metadata"]["purpose"], "synthetic-test")
            self.assertTrue(torch.equal(original, restored.token_embedding.weight))

    def test_completed_training_checkpoint_contract_rejects_untrained_or_invalid_metadata(self):
        config = {
            "seed": 17, "batch_size": 2, "learning_rate": 0.001,
            "weight_decay": 0.01, "max_steps": 8, "validation_interval": 1,
            "checkpoint_interval": 2, "gradient_accumulation_steps": 1,
            "gradient_clip_norm": 1.0, "warmup_steps": 1,
            "min_learning_rate_ratio": 0.1, "patience": 3,
        }
        valid = {
            "step": 2,
            "training_config": config,
            "extra_metadata": {
                "training_status": "completed",
                "best_validation_loss": 1.25,
            },
        }
        validate_completed_training_checkpoint(valid)

        invalid_states = (
            {**valid, "step": 0},
            {**valid, "step": True},
            {**valid, "step": 9},
            {**valid, "training_config": None},
            {**valid, "training_config": {"max_steps": 8}},
            {**valid, "training_config": {**config, "max_steps": True}},
            {**valid, "extra_metadata": {"training_status": "in_progress",
                                         "best_validation_loss": 1.25}},
            {**valid, "extra_metadata": {"training_status": "completed",
                                         "best_validation_loss": float("nan")}},
            {**valid, "extra_metadata": {"training_status": "completed",
                                         "best_validation_loss": 10 ** 400}},
        )
        for state in invalid_states:
            with self.subTest(state=state):
                with self.assertRaisesRegex(ValueError, "completed trained"):
                    validate_completed_training_checkpoint(state)

    def test_corruption_is_detected_before_deserialization(self):
        model = MessinhoTransformer(self.config(), seed=1)
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "state.pt"
            save_checkpoint(path, model, 0)
            path.write_bytes(path.read_bytes() + b"tamper")
            with self.assertRaisesRegex(ValueError, "SHA-256"):
                verify_checkpoint(path)

    def test_missing_manifest_is_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "missing.pt"
            path.write_bytes(b"not-a-checkpoint")
            with self.assertRaises(FileNotFoundError):
                verify_checkpoint(path)

    def test_load_deserializes_the_exact_snapshot_that_was_verified(self):
        model = MessinhoTransformer(self.config(), seed=11)
        expected = model.token_embedding.weight.detach().clone()
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "snapshot.pt"
            save_checkpoint(path, model, 11)
            restored = MessinhoTransformer(self.config(), seed=99)
            real_torch_load = torch.load

            def replace_path_after_snapshot(source, *args, **kwargs):
                # Simulate a concurrent path mutation after verification has
                # finished but before deserialization starts.
                path.write_bytes(b"replaced after verification")
                return real_torch_load(source, *args, **kwargs)

            with patch(
                "messinho_checkpoints.torch.load",
                side_effect=replace_path_after_snapshot,
            ):
                state = load_checkpoint(path, restored)

            self.assertEqual(state["step"], 11)
            self.assertTrue(torch.equal(
                expected, restored.token_embedding.weight.detach()
            ))
            self.assertEqual(path.read_bytes(), b"replaced after verification")

    def test_expected_manifest_mismatch_is_rejected_before_deserialization(self):
        model = MessinhoTransformer(self.config(), seed=1)
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "expected-manifest.pt"
            manifest = save_checkpoint(path, model, 3)
            restored = MessinhoTransformer(self.config(), seed=2)
            changed_expected_manifest = {**manifest, "step": manifest["step"] + 1}

            with patch("messinho_checkpoints.torch.load") as deserialize:
                with self.assertRaisesRegex(
                    ValueError, "checkpoint changed between verification and loading"
                ):
                    load_checkpoint(
                        path, restored, expected_manifest=changed_expected_manifest
                    )
                deserialize.assert_not_called()

    def test_caller_checkpoint_size_limit_is_enforced_before_deserialization(self):
        model = MessinhoTransformer(self.config(), seed=1)
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "bounded.pt"
            save_checkpoint(path, model, 3)
            limit = path.stat().st_size - 1
            restored = MessinhoTransformer(self.config(), seed=2)

            with self.assertRaisesRegex(ValueError, "checkpoint exceeds size limit"):
                verify_checkpoint(path, max_bytes=limit)

            with patch("messinho_checkpoints.torch.load") as deserialize:
                with self.assertRaisesRegex(ValueError, "checkpoint exceeds size limit"):
                    load_checkpoint(path, restored, max_bytes=limit)
                deserialize.assert_not_called()

    def test_checkpoint_size_limit_rejects_boolean_and_out_of_range_values(self):
        model = MessinhoTransformer(self.config(), seed=1)
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "limit.pt"
            save_checkpoint(path, model, 1)
            for invalid_limit in (True, False, 0, -1, 1024 * 1024 * 1024 + 1):
                with self.subTest(max_bytes=invalid_limit):
                    with self.assertRaisesRegex(ValueError, "max_bytes must be"):
                        verify_checkpoint(path, max_bytes=invalid_limit)

    def test_model_config_mismatch_is_rejected(self):
        model = MessinhoTransformer(self.config(), seed=1)
        other = MessinhoTransformer(ModelConfig(vocab_size=301, context_length=8,
            n_layers=1, d_model=16, n_heads=2, d_ff=32, dropout=0.0), seed=2)
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "state.pt"
            save_checkpoint(path, model, 3)
            with self.assertRaisesRegex(ValueError, "configuration mismatch"):
                load_checkpoint(path, other)

    def test_manifest_tokenizer_binding_tampering_is_rejected(self):
        model = MessinhoTransformer(self.config(), seed=1)
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "bound.pt"
            save_checkpoint(path, model, 4, tokenizer_sha256="a" * 64)
            manifest_path = path.with_suffix(path.suffix + ".json")
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            manifest["tokenizer_sha256"] = "b" * 64
            manifest_path.write_text(json.dumps(manifest), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "manifest tokenizer_sha256 mismatch"):
                load_checkpoint(path, model)

    def test_manifest_step_and_model_configuration_tampering_are_rejected(self):
        model = MessinhoTransformer(self.config(), seed=1)
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "metadata.pt"
            save_checkpoint(path, model, 7)
            manifest_path = path.with_suffix(path.suffix + ".json")
            original = json.loads(manifest_path.read_text(encoding="utf-8"))

            changed_step = {**original, "step": 8}
            manifest_path.write_text(json.dumps(changed_step), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "manifest step mismatch"):
                load_checkpoint(path, model)

            changed_config = {**original, "model_config": {**original["model_config"], "d_model": 32}}
            manifest_path.write_text(json.dumps(changed_config), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "manifest model_config mismatch"):
                load_checkpoint(path, model)

    def test_manifest_rejects_invalid_file_and_digest_metadata(self):
        model = MessinhoTransformer(self.config(), seed=1)
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "metadata.pt"
            save_checkpoint(path, model, 2)
            manifest_path = path.with_suffix(path.suffix + ".json")
            original = json.loads(manifest_path.read_text(encoding="utf-8"))

            manifest_path.write_text(json.dumps({**original, "file": "other.pt"}), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "manifest file mismatch"):
                verify_checkpoint(path)

            manifest_path.write_text(json.dumps({**original, "sha256": "not-a-digest"}), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "invalid checkpoint manifest SHA-256"):
                verify_checkpoint(path)

    def test_invalid_step_and_tokenizer_hash_are_rejected(self):
        model = MessinhoTransformer(self.config(), seed=1)
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "state.pt"
            for invalid_step in (-1, True, 1.0, "1"):
                with self.subTest(step=invalid_step):
                    with self.assertRaises(ValueError):
                        save_checkpoint(path, model, invalid_step)
            for invalid_hash in ("bad", "A" * 64, "g" * 64):
                with self.subTest(tokenizer_sha256=invalid_hash):
                    with self.assertRaises(ValueError):
                        save_checkpoint(path, model, 1, tokenizer_sha256=invalid_hash)
            self.assertFalse(path.exists())

    def test_manifest_rejects_duplicate_json_keys(self):
        model = MessinhoTransformer(self.config(), seed=1)
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "state.pt"
            save_checkpoint(path, model, 2)
            manifest_path = path.with_suffix(path.suffix + ".json")
            manifest_path.write_text(
                '{"format":"messinho-checkpoint-v1","format":"messinho-checkpoint-v1"}',
                encoding="utf-8",
            )
            with self.assertRaisesRegex(ValueError, "duplicate checkpoint manifest JSON key"):
                verify_checkpoint(path)

    def test_manifest_requires_exact_schema_and_timezone_aware_timestamp(self):
        model = MessinhoTransformer(self.config(), seed=1)
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "state.pt"
            save_checkpoint(path, model, 2)
            manifest_path = path.with_suffix(path.suffix + ".json")
            original = json.loads(manifest_path.read_text(encoding="utf-8"))

            manifest_path.write_text(
                json.dumps({**original, "unexpected": True}), encoding="utf-8"
            )
            with self.assertRaisesRegex(ValueError, "manifest shape"):
                verify_checkpoint(path)

            manifest_path.write_text(
                json.dumps({**original, "created_at": "2026-11-29T07:00:00"}),
                encoding="utf-8",
            )
            with self.assertRaisesRegex(ValueError, "must include a timezone"):
                verify_checkpoint(path)

    def test_checkpoint_save_is_create_only_and_preserves_existing_pair(self):
        model = MessinhoTransformer(self.config(), seed=1)
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "state.pt"
            save_checkpoint(path, model, 1)
            checkpoint_before = path.read_bytes()
            manifest_path = path.with_suffix(path.suffix + ".json")
            manifest_before = manifest_path.read_bytes()

            changed = MessinhoTransformer(self.config(), seed=2)
            with self.assertRaisesRegex(FileExistsError, "refusing to overwrite existing checkpoint"):
                save_checkpoint(path, changed, 2)

            self.assertEqual(path.read_bytes(), checkpoint_before)
            self.assertEqual(manifest_path.read_bytes(), manifest_before)
            self.assertEqual(verify_checkpoint(path)["step"], 1)

    def test_checkpoint_create_only_rejects_dangling_symlink(self):
        model = MessinhoTransformer(self.config(), seed=1)
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            path = root / "state.pt"
            missing_target = root / "not-created.pt"
            path.symlink_to(missing_target)
            with self.assertRaises(FileExistsError):
                save_checkpoint(path, model, 1)
            self.assertTrue(path.is_symlink())
            self.assertFalse(missing_target.exists())

    def test_explicit_overwrite_replaces_symlink_without_following_target(self):
        model = MessinhoTransformer(self.config(), seed=1)
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            protected = root / "protected.bin"
            protected.write_bytes(b"keep this target unchanged")
            path = root / "state.pt"
            path.symlink_to(protected)

            save_checkpoint(path, model, 2, overwrite=True)

            self.assertFalse(path.is_symlink())
            self.assertEqual(protected.read_bytes(), b"keep this target unchanged")
            self.assertEqual(verify_checkpoint(path)["step"], 2)

    def test_verify_rejects_checkpoint_and_manifest_symlinks(self):
        model = MessinhoTransformer(self.config(), seed=1)
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            path = root / "state.pt"
            save_checkpoint(path, model, 1)
            manifest_path = path.with_suffix(path.suffix + ".json")
            other_manifest = root / "other.json"
            other_manifest.write_bytes(manifest_path.read_bytes())

            checkpoint_alias = root / "checkpoint-alias.pt"
            checkpoint_alias.symlink_to(path)
            alias_manifest = checkpoint_alias.with_suffix(checkpoint_alias.suffix + ".json")
            alias_manifest.write_text(
                json.dumps({**json.loads(manifest_path.read_text()), "file": checkpoint_alias.name}),
                encoding="utf-8",
            )
            with self.assertRaisesRegex(ValueError, "regular non-symlink"):
                verify_checkpoint(checkpoint_alias)

            manifest_path.unlink()
            manifest_path.symlink_to(other_manifest)
            with self.assertRaisesRegex(ValueError, "manifest must be a regular non-symlink"):
                verify_checkpoint(path)


if __name__ == "__main__":
    unittest.main()
