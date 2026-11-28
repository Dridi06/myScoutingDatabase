import json
import tempfile
import unittest
from pathlib import Path

from messinho_tokenizer import (
    BASE_VOCAB_SIZE, BOS_ID, EOS_ID, PAD_ID, MessinhoTokenizer
)


class MessinhoTokenizerTests(unittest.TestCase):
    def test_byte_fallback_round_trip_unicode_and_unknown_scripts(self):
        tokenizer = MessinhoTokenizer()
        samples = [
            "Grüße, Fußball und Straße! ß ä ö ü",
            "مرحبا بالعالم",
            "こんにちは 🌍",
            "Tunisian Derja: chnowa, labes?",
            "unknown 🧬 symbols"
        ]
        for sample in samples:
            self.assertEqual(tokenizer.decode(tokenizer.encode(sample)), sample)

    def test_special_tokens_are_added_and_skipped(self):
        tokenizer = MessinhoTokenizer()
        ids = tokenizer.encode("Hallo", add_bos=True, add_eos=True)
        self.assertEqual(ids[0], BOS_ID)
        self.assertEqual(ids[-1], EOS_ID)
        self.assertEqual(tokenizer.decode([PAD_ID, *ids]), "Hallo")

    def test_training_is_deterministic_and_learns_merges(self):
        corpus = ["MESSINHO spricht Deutsch."] * 8 + ["Fußball und Scouting."] * 8
        first = MessinhoTokenizer.train(corpus, vocab_size=300, min_frequency=2)
        second = MessinhoTokenizer.train(corpus, vocab_size=300, min_frequency=2)
        self.assertGreater(first.vocab_size, BASE_VOCAB_SIZE)
        self.assertEqual(first.to_dict(), second.to_dict())
        for sample in corpus:
            self.assertEqual(first.decode(first.encode(sample)), sample)

    def test_vocab_limit_and_invalid_training_data(self):
        with self.assertRaises(ValueError):
            MessinhoTokenizer.train(["hello"], vocab_size=100)
        with self.assertRaises(ValueError):
            MessinhoTokenizer.train(["", ""], vocab_size=300)

    def test_save_reload_preserves_encoding(self):
        tokenizer = MessinhoTokenizer.train(["Hallo MESSINHO", "Hallo Fußball"] * 5,
                                             vocab_size=300)
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "tokenizer.json"
            tokenizer.save(path)
            loaded = MessinhoTokenizer.load(path)
            self.assertEqual(loaded.to_dict(), tokenizer.to_dict())
            self.assertEqual(loaded.encode("Grüße 🌍"), tokenizer.encode("Grüße 🌍"))


if __name__ == "__main__":
    unittest.main()
