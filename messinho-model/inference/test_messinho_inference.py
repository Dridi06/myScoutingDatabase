import unittest

import torch

from messinho_transformer import MessinhoTransformer, ModelConfig
from messinho_inference import generate_tokens


class InferenceTests(unittest.TestCase):
    def model(self):
        return MessinhoTransformer(ModelConfig(
            vocab_size=300, context_length=6, n_layers=1,
            d_model=16, n_heads=2, d_ff=32, dropout=0.2), seed=11)

    def test_greedy_generation_is_reproducible_and_bounded(self):
        model = self.model()
        a = generate_tokens(model, [3, 4], max_new_tokens=5, temperature=0)
        b = generate_tokens(model, [3, 4], max_new_tokens=5, temperature=0)
        self.assertEqual(a, b)
        self.assertLessEqual(len(a), 5)
        self.assertTrue(all(0 <= token < 300 for token in a))

    def test_sampling_is_seeded(self):
        model = self.model()
        a = generate_tokens(model, [3, 4], max_new_tokens=5,
                            temperature=0.8, top_k=10, seed=123)
        b = generate_tokens(model, [3, 4], max_new_tokens=5,
                            temperature=0.8, top_k=10, seed=123)
        self.assertEqual(a, b)

    def test_eos_stops_generation(self):
        model = self.model()
        generated = generate_tokens(model, [3], max_new_tokens=10,
                                     eos_token_id=0)
        # EOS may or may not be predicted; if predicted, it must be last.
        if 0 in generated:
            self.assertEqual(generated[-1], 0)

    def test_restores_model_mode(self):
        model = self.model()
        model.train()
        generate_tokens(model, [3], max_new_tokens=2)
        self.assertTrue(model.training)
        model.eval()
        generate_tokens(model, [3], max_new_tokens=2)
        self.assertFalse(model.training)

    def test_invalid_inputs_rejected(self):
        model = self.model()
        for kwargs in ({"input_ids": []}, {"input_ids": [300]},
                       {"input_ids": [1], "max_new_tokens": -1},
                       {"input_ids": [1], "temperature": -0.1},
                       {"input_ids": [1], "top_k": 0}):
            args = kwargs.pop("input_ids")
            with self.assertRaises(ValueError):
                generate_tokens(model, args, **kwargs)

    def test_zero_new_tokens(self):
        self.assertEqual(generate_tokens(self.model(), [1], max_new_tokens=0), [])


if __name__ == "__main__":
    unittest.main()
