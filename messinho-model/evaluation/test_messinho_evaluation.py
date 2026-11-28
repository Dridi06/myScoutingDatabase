import math
import unittest

import torch

from messinho_transformer import MessinhoTransformer, ModelConfig
from messinho_evaluation import evaluate_token_sequences


class EvaluationTests(unittest.TestCase):
    def model(self):
        config = ModelConfig(vocab_size=300, context_length=4, n_layers=1,
                             d_model=16, n_heads=2, d_ff=32, dropout=0.2)
        return MessinhoTransformer(config, seed=7)

    def test_metrics_are_finite_and_count_every_target(self):
        model = self.model()
        result = evaluate_token_sequences(model, [[3, 4, 5, 6, 7], [8, 9]])
        self.assertEqual(result["token_count"], 5)
        self.assertEqual(result["sequence_count"], 2)
        self.assertTrue(math.isfinite(result["loss"]))
        self.assertGreater(result["perplexity"], 0)
        self.assertGreaterEqual(result["next_token_accuracy"], 0)
        self.assertLessEqual(result["next_token_accuracy"], 1)

    def test_preserves_training_mode(self):
        model = self.model()
        model.train()
        evaluate_token_sequences(model, [[1, 2, 3]])
        self.assertTrue(model.training)
        model.eval()
        evaluate_token_sequences(model, [[1, 2, 3]])
        self.assertFalse(model.training)

    def test_invalid_or_empty_inputs_rejected(self):
        model = self.model()
        with self.assertRaises(ValueError):
            evaluate_token_sequences(model, [])
        with self.assertRaises(ValueError):
            evaluate_token_sequences(model, [[1]])
        with self.assertRaises(ValueError):
            evaluate_token_sequences(model, [[1, 300]])

    def test_repeated_evaluation_is_deterministic(self):
        model = self.model()
        first = evaluate_token_sequences(model, [[1, 2, 3, 4, 5, 6]])
        second = evaluate_token_sequences(model, [[1, 2, 3, 4, 5, 6]])
        self.assertAlmostEqual(first["loss"], second["loss"], places=7)
        self.assertEqual(first["correct_tokens"], second["correct_tokens"])


if __name__ == "__main__":
    unittest.main()
