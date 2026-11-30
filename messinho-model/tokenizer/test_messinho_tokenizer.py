import json
import tempfile
import unittest
from pathlib import Path

from messinho_tokenizer import (
    BASE_VOCAB_SIZE, BOS_ID, BYTE_OFFSET, EOS_ID, PAD_ID, MessinhoTokenizer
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
        with self.assertRaises(ValueError):
            MessinhoTokenizer.train(["hello"], vocab_size=True)
        with self.assertRaises(TypeError):
            MessinhoTokenizer.train(["hello", None], vocab_size=300)

    def test_save_reload_preserves_encoding(self):
        tokenizer = MessinhoTokenizer.train(["Hallo MESSINHO", "Hallo Fußball"] * 5,
                                             vocab_size=300)
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "tokenizer.json"
            tokenizer.save(path)
            loaded = MessinhoTokenizer.load(path)
            self.assertEqual(loaded.to_dict(), tokenizer.to_dict())
            self.assertEqual(loaded.encode("Grüße 🌍"), tokenizer.encode("Grüße 🌍"))

    def test_load_rejects_unsupported_version_and_inconsistent_metadata(self):
        tokenizer = MessinhoTokenizer.train(["MESSINHO"] * 4, vocab_size=280, min_frequency=1)
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "tokenizer.json"
            payload = tokenizer.to_dict()

            path.write_text(json.dumps({**payload, "version": "0.2.0"}), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "version"):
                MessinhoTokenizer.load(path)

            path.write_text(json.dumps({
                **payload, "special_tokens": {"<pad>": 0, "<bos>": True, "<eos>": 2}
            }), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "special token"):
                MessinhoTokenizer.load(path)

            path.write_text(json.dumps({**payload, "byte_offset": 4}), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "byte offset"):
                MessinhoTokenizer.load(path)

    def test_load_rejects_extra_fields_and_duplicate_json_keys(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "tokenizer.json"
            payload = MessinhoTokenizer().to_dict()
            path.write_text(json.dumps({**payload, "external_vocab_uri": "https://example.invalid"}),
                            encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "metadata shape"):
                MessinhoTokenizer.load(path)

            path.write_text(
                '{"format":"messinho-byte-bpe","format":"messinho-byte-bpe"}',
                encoding="utf-8",
            )
            with self.assertRaisesRegex(ValueError, "duplicate tokenizer JSON key"):
                MessinhoTokenizer.load(path)

    def test_constructor_rejects_boolean_forward_and_duplicate_merge_ids(self):
        with self.assertRaisesRegex(ValueError, "invalid or future token"):
            MessinhoTokenizer([(True, BYTE_OFFSET)])
        with self.assertRaisesRegex(ValueError, "invalid or future token"):
            MessinhoTokenizer([(BASE_VOCAB_SIZE, BYTE_OFFSET)])
        with self.assertRaisesRegex(ValueError, "must be unique"):
            MessinhoTokenizer([(BYTE_OFFSET, BYTE_OFFSET + 1),
                               (BYTE_OFFSET, BYTE_OFFSET + 1)])

    def test_constructor_bounds_expanded_token_size(self):
        merges = []
        left = BYTE_OFFSET
        for rank in range(13):
            merges.append((left, left))
            left = BASE_VOCAB_SIZE + rank
        with self.assertRaisesRegex(ValueError, "expanded token exceeds"):
            MessinhoTokenizer(merges)


if __name__ == "__main__":
    unittest.main()
