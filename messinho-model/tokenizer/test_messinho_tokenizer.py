import hashlib
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from messinho_tokenizer import (
    BASE_VOCAB_SIZE, BOS_ID, BYTE_OFFSET, EOS_ID, MAX_TOKENIZER_FILE_BYTES,
    PAD_ID, MessinhoTokenizer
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

    def test_decode_rejects_non_integer_token_ids_without_coercion(self):
        tokenizer = MessinhoTokenizer()
        for invalid in (True, 3.5, "3"):
            with self.subTest(token_id=invalid):
                with self.assertRaisesRegex(TypeError, "token IDs must be integers"):
                    tokenizer.decode([invalid])

        with self.assertRaisesRegex(TypeError, "iterable of integers"):
            tokenizer.decode(None)
        with self.assertRaisesRegex(TypeError, "skip_special must be a boolean"):
            tokenizer.decode([PAD_ID], skip_special=1)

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

    def test_from_bytes_loads_the_exact_serialized_tokenizer(self):
        tokenizer = MessinhoTokenizer.train(["MESSINHO spricht Deutsch"] * 5, vocab_size=300)
        raw_payload = json.dumps(tokenizer.to_dict(), ensure_ascii=False).encode("utf-8")
        loaded = MessinhoTokenizer.from_bytes(raw_payload)
        self.assertEqual(loaded.to_dict(), tokenizer.to_dict())
        with self.assertRaisesRegex(TypeError, "payload must be bytes"):
            MessinhoTokenizer.from_bytes(bytearray(raw_payload))

    def test_load_with_sha256_binds_digest_to_the_exact_loaded_bytes(self):
        original_tokenizer = MessinhoTokenizer.train(
            ["MESSINHO spricht Deutsch"] * 5, vocab_size=300
        )
        replacement_tokenizer = MessinhoTokenizer.train(
            ["A different tokenizer snapshot"] * 5, vocab_size=300
        )
        original_payload = json.dumps(
            original_tokenizer.to_dict(), ensure_ascii=False
        ).encode("utf-8")
        replacement_payload = json.dumps(
            replacement_tokenizer.to_dict(), ensure_ascii=False
        ).encode("utf-8")

        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "tokenizer.json"
            path.write_bytes(original_payload)
            real_from_bytes = MessinhoTokenizer.from_bytes

            def replace_path_after_snapshot(raw_payload):
                path.write_bytes(replacement_payload)
                return real_from_bytes(raw_payload)

            with patch(
                "messinho_tokenizer.MessinhoTokenizer.from_bytes",
                side_effect=replace_path_after_snapshot,
            ):
                loaded, digest = MessinhoTokenizer.load_with_sha256(path)

            self.assertEqual(loaded.to_dict(), original_tokenizer.to_dict())
            self.assertEqual(digest, hashlib.sha256(original_payload).hexdigest())
            self.assertEqual(path.read_bytes(), replacement_payload)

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



    def test_save_is_create_only_and_preserves_existing_tokenizer(self):
        first = MessinhoTokenizer.train(["first tokenizer"] * 4, vocab_size=280)
        second = MessinhoTokenizer.train(["different tokenizer"] * 4, vocab_size=280)
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "tokenizer.json"
            first.save(path)
            original = path.read_bytes()
            with self.assertRaises(FileExistsError):
                second.save(path)
            self.assertEqual(path.read_bytes(), original)
            self.assertEqual(list(Path(directory).iterdir()), [path])

    def test_save_rejects_existing_and_dangling_symlinks(self):
        tokenizer = MessinhoTokenizer()
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            victim = root / "victim.json"
            victim.write_text("do not change", encoding="utf-8")
            linked = root / "linked.json"
            linked.symlink_to(victim)
            with self.assertRaises(FileExistsError):
                tokenizer.save(linked)
            self.assertTrue(linked.is_symlink())
            self.assertEqual(victim.read_text(encoding="utf-8"), "do not change")

            dangling = root / "dangling.json"
            dangling.symlink_to(root / "missing.json")
            with self.assertRaises(FileExistsError):
                tokenizer.save(dangling)
            self.assertTrue(dangling.is_symlink())

    def test_explicit_overwrite_replaces_symlink_without_following_it(self):
        tokenizer = MessinhoTokenizer.train(["replacement tokenizer"] * 4, vocab_size=280)
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            victim = root / "victim.json"
            victim.write_text("do not change", encoding="utf-8")
            target = root / "tokenizer.json"
            target.symlink_to(victim)

            tokenizer.save(target, overwrite=True)

            self.assertFalse(target.is_symlink())
            self.assertEqual(MessinhoTokenizer.load(target).to_dict(), tokenizer.to_dict())
            self.assertEqual(victim.read_text(encoding="utf-8"), "do not change")

    def test_load_rejects_regular_and_dangling_symlink_targets(self):
        tokenizer = MessinhoTokenizer.train(["valid tokenizer"] * 4, vocab_size=280)
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            valid = root / "valid.json"
            tokenizer.save(valid)

            linked = root / "linked.json"
            linked.symlink_to(valid)
            with self.assertRaisesRegex(ValueError, "non-symlink"):
                MessinhoTokenizer.load(linked)

            dangling = root / "dangling.json"
            dangling.symlink_to(root / "missing.json")
            with self.assertRaisesRegex(ValueError, "non-symlink"):
                MessinhoTokenizer.load(dangling)

    def test_save_cleans_temporary_file_when_atomic_install_fails(self):
        tokenizer = MessinhoTokenizer.train(["atomic install"] * 4, vocab_size=280)
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / "tokenizer.json"
            with patch("messinho_tokenizer.os.link", side_effect=OSError("link failed")):
                with self.assertRaisesRegex(OSError, "link failed"):
                    tokenizer.save(target)
            self.assertFalse(target.exists())
            self.assertEqual(list(Path(directory).iterdir()), [])

    def test_load_rejects_oversized_tokenizer_file(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "oversized.json"
            path.write_bytes(b" " * (MAX_TOKENIZER_FILE_BYTES + 1))
            with self.assertRaisesRegex(ValueError, "size limit"):
                MessinhoTokenizer.load(path)

if __name__ == "__main__":
    unittest.main()
