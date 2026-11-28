import tempfile
import unittest
from pathlib import Path

import torch

from messinho_transformer import MessinhoTransformer, ModelConfig
from messinho_checkpoints import load_checkpoint, save_checkpoint, verify_checkpoint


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

    def test_model_config_mismatch_is_rejected(self):
        model = MessinhoTransformer(self.config(), seed=1)
        other = MessinhoTransformer(ModelConfig(vocab_size=301, context_length=8,
            n_layers=1, d_model=16, n_heads=2, d_ff=32, dropout=0.0), seed=2)
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "state.pt"
            save_checkpoint(path, model, 3)
            with self.assertRaisesRegex(ValueError, "configuration mismatch"):
                load_checkpoint(path, other)

    def test_invalid_step_and_tokenizer_hash_are_rejected(self):
        model = MessinhoTransformer(self.config(), seed=1)
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "state.pt"
            with self.assertRaises(ValueError):
                save_checkpoint(path, model, -1)
            with self.assertRaises(ValueError):
                save_checkpoint(path, model, 1, tokenizer_sha256="bad")


if __name__ == "__main__":
    unittest.main()
