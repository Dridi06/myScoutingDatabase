import tempfile
import unittest
from unittest.mock import patch
from pathlib import Path

import torch

from messinho_transformer import MessinhoTransformer, ModelConfig
from messinho_checkpoints import verify_checkpoint
from messinho_training import (TrainingConfig, learning_rate_at, load_training_state,
                               save_training_state, shifted_batch, split_documents,
                               train_model)


class TrainingTests(unittest.TestCase):
    def setUp(self):
        self.model_config = ModelConfig(vocab_size=300, context_length=8, n_layers=1,
                                        d_model=16, n_heads=2, d_ff=32, dropout=0.0)
        self.training_config = TrainingConfig(batch_size=2, max_steps=8,
            validation_interval=2, checkpoint_interval=4, warmup_steps=2,
            patience=5, learning_rate=0.01)

    def test_document_split_is_disjoint_and_reproducible(self):
        docs = [f"doc-{i}" for i in range(10)]
        train, val = split_documents(docs, 0.2, 42)
        self.assertEqual(set(train) & set(val), set())
        self.assertEqual(set(train) | set(val), set(docs))
        self.assertEqual((train, val), split_documents(docs, 0.2, 42))

    def test_shifted_targets_and_padding_ignore_index(self):
        x, y = shifted_batch([[1, 2, 3, 4]], 1, 4, torch.device("cpu"),
                             torch.Generator().manual_seed(1))
        self.assertEqual(x.shape, (1, 4))
        self.assertEqual(y.shape, (1, 4))
        self.assertTrue(torch.equal(x[0, :3] + 1, y[0, :3]))
        self.assertEqual(int(y[0, 3]), -100)

    def test_scheduler_warmup_and_decay(self):
        self.assertLess(learning_rate_at(0, self.training_config),
                        learning_rate_at(1, self.training_config))
        self.assertGreater(learning_rate_at(2, self.training_config),
                           learning_rate_at(7, self.training_config))

    def test_synthetic_smoke_training_finite_and_reproducible(self):
        sequences = [[10, 11, 12, 13, 14, 15, 16, 17] for _ in range(8)]
        a = MessinhoTransformer(self.model_config, seed=3)
        result = train_model(a, sequences, sequences[:2], self.training_config)
        self.assertTrue(all(torch.isfinite(torch.tensor(row["train_loss"]))
                            for row in result["history"]))
        b = MessinhoTransformer(self.model_config, seed=3)
        result_b = train_model(b, sequences, sequences[:2], self.training_config)
        self.assertEqual(result["history"], result_b["history"])

    def test_checkpoint_roundtrip_restores_model_and_optimizer(self):
        model = MessinhoTransformer(self.model_config, seed=5)
        optimizer = torch.optim.AdamW(model.parameters(), lr=0.001)
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "state.pt"
            save_training_state(path, model, optimizer, 3, self.training_config, 2.5)
            with self.assertRaisesRegex(ValueError, "training_status"):
                save_training_state(
                    path, model, optimizer, 3, self.training_config, 2.5,
                    training_status=[],
                )
            with self.assertRaisesRegex(ValueError, "finite non-negative"):
                save_training_state(
                    path, model, optimizer, 3, self.training_config, float("nan"),
                    training_status="completed",
                )
            restored = MessinhoTransformer(self.model_config, seed=9)
            restored_optimizer = torch.optim.AdamW(restored.parameters(), lr=0.5)
            state = load_training_state(path, restored, restored_optimizer)
            self.assertEqual(state["step"], 3)
            self.assertTrue(torch.equal(model.token_embedding.weight,
                                        restored.token_embedding.weight))

    def test_early_stopping_saves_the_actual_final_training_step(self):
        model = MessinhoTransformer(self.model_config, seed=13)
        config = TrainingConfig(
            seed=13, batch_size=2, max_steps=8, validation_interval=1,
            checkpoint_interval=100, warmup_steps=1, patience=1,
            learning_rate=0.01,
        )
        with tempfile.TemporaryDirectory() as tmp:
            checkpoint = Path(tmp) / "early-stop.pt"
            with patch("messinho_training.evaluate", side_effect=[1.0, 2.0]):
                result = train_model(
                    model, [[10, 11, 12, 13] for _ in range(4)],
                    [[10, 11, 12, 13] for _ in range(2)],
                    config, checkpoint_path=checkpoint,
                )
            manifest = verify_checkpoint(checkpoint)
            self.assertEqual(result["steps_completed"], 2)
            self.assertEqual(manifest["step"], result["steps_completed"])
            restored = MessinhoTransformer(self.model_config, seed=99)
            restored_optimizer = torch.optim.AdamW(restored.parameters(), lr=0.01)
            state = load_training_state(checkpoint, restored, restored_optimizer)
            self.assertEqual(state["extra_metadata"]["training_status"], "completed")
            self.assertTrue(torch.isfinite(torch.tensor(
                state["extra_metadata"]["best_validation_loss"]
            )))

    def test_training_config_rejects_invalid_numeric_types_and_non_finite_values(self):
        invalid_configs = (
            {"seed": True},
            {"seed": 1 << 64},
            {"batch_size": True},
            {"batch_size": 1.5},
            {"max_steps": 1.5},
            {"validation_interval": False},
            {"checkpoint_interval": 0.5},
            {"gradient_accumulation_steps": True},
            {"warmup_steps": False},
            {"patience": 1.0},
            {"learning_rate": float("nan")},
            {"learning_rate": float("inf")},
            {"learning_rate": 10 ** 400},
            {"weight_decay": float("nan")},
            {"gradient_clip_norm": float("inf")},
            {"min_learning_rate_ratio": float("nan")},
            {"min_learning_rate_ratio": 0.0},
            {"min_learning_rate_ratio": 1.1},
        )
        for overrides in invalid_configs:
            with self.subTest(overrides=overrides):
                with self.assertRaises(ValueError):
                    TrainingConfig(**overrides).validate()

        # Integral values remain accepted for floating-point hyperparameters.
        TrainingConfig(seed=-1).validate()
        TrainingConfig(
            learning_rate=1, weight_decay=0, gradient_clip_norm=1,
            min_learning_rate_ratio=1,
        ).validate()

    def test_document_split_rejects_non_finite_fraction_and_non_integer_seed(self):
        for fraction in (float("nan"), float("inf"), 10 ** 400, True, "0.2"):
            with self.subTest(fraction=fraction):
                with self.assertRaises(ValueError):
                    split_documents(["one", "two"], validation_fraction=fraction)
        with self.assertRaises(ValueError):
            split_documents(["one", "two"], seed=1.5)

    def test_invalid_config_and_missing_split_are_rejected(self):
        with self.assertRaises(ValueError):
            TrainingConfig(batch_size=0).validate()
        with self.assertRaises(ValueError):
            split_documents(["only-one"])
        with self.assertRaises(ValueError):
            train_model(MessinhoTransformer(self.model_config), [[1, 2]], [],
                        self.training_config)


if __name__ == "__main__":
    unittest.main()
