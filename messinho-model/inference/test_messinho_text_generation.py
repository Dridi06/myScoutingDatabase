import unittest

from messinho_transformer import MessinhoTransformer, ModelConfig
from messinho_tokenizer import MessinhoTokenizer
from messinho_text_generation import generate_text


class TextGenerationBridgeTests(unittest.TestCase):
    def setUp(self):
        self.tokenizer = MessinhoTokenizer.train(
            ["Hallo MESSINHO. Fußball und Scouting.", "Guten Tag MESSINHO."] * 4,
            vocab_size=280, min_frequency=2)
        self.model = MessinhoTransformer(ModelConfig(
            vocab_size=300, context_length=32, n_layers=1,
            d_model=16, n_heads=2, d_ff=32, dropout=0.0), seed=13)

    def test_text_bridge_returns_decodable_text(self):
        result = generate_text(self.model, self.tokenizer, "Hallo",
                               max_new_tokens=5, seed=3)
        self.assertIsInstance(result, str)

    def test_text_generation_is_reproducible(self):
        a = generate_text(self.model, self.tokenizer, "MESSINHO",
                          max_new_tokens=6, temperature=0, seed=9)
        b = generate_text(self.model, self.tokenizer, "MESSINHO",
                          max_new_tokens=6, temperature=0, seed=9)
        self.assertEqual(a, b)

    def test_rejects_empty_prompt_and_vocab_mismatch(self):
        with self.assertRaises(ValueError):
            generate_text(self.model, self.tokenizer, "")
        small_model = MessinhoTransformer(ModelConfig(
            vocab_size=259, context_length=32, n_layers=1,
            d_model=16, n_heads=2, d_ff=32, dropout=0.0), seed=1)
        with self.assertRaises(ValueError):
            generate_text(small_model, self.tokenizer, "Hallo")

    def test_zero_generation_returns_empty_string(self):
        self.assertEqual(generate_text(self.model, self.tokenizer, "Hallo",
                                       max_new_tokens=0), "")


if __name__ == "__main__":
    unittest.main()
