"""Project-owned byte-level BPE tokenizer for MESSINHO.

No pretrained vocabulary or external tokenizer package is used. IDs 0..2 are
reserved special tokens; IDs 3..258 represent the 256 possible UTF-8 bytes.
Learned merge tokens are appended deterministically from a supplied corpus.
"""
from __future__ import annotations

import errno
import hashlib
import json
import os
import stat
import tempfile
from collections import Counter
from pathlib import Path
from typing import Iterable

PAD_ID = 0
BOS_ID = 1
EOS_ID = 2
BYTE_OFFSET = 3
BASE_VOCAB_SIZE = 259
MAX_VOCAB_SIZE = 65_536
MAX_MERGES = MAX_VOCAB_SIZE - BASE_VOCAB_SIZE
MAX_TOKEN_BYTES = 4_096
MAX_TOTAL_MERGED_BYTES = 16 * 1024 * 1024
MAX_TOKENIZER_FILE_BYTES = 8 * 1024 * 1024
SPECIAL_TOKENS = {"<pad>": PAD_ID, "<bos>": BOS_ID, "<eos>": EOS_ID}


def _is_int(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _unique_json_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("duplicate tokenizer JSON key")
        result[key] = value
    return result


class MessinhoTokenizer:
    VERSION = "0.1.0"

    def __init__(self, merges: list[tuple[int, int]] | None = None):
        if merges is None:
            merges = []
        if not isinstance(merges, (list, tuple)):
            raise ValueError("Tokenizer merges must be a list")
        if len(merges) > MAX_MERGES:
            raise ValueError("Tokenizer merge count exceeds the vocabulary limit")

        self.merges: list[tuple[int, int]] = []
        self._merge_rank: dict[tuple[int, int], int] = {}
        self._token_bytes: dict[int, bytes] = {
            BYTE_OFFSET + value: bytes([value]) for value in range(256)
        }
        seen_pairs: set[tuple[int, int]] = set()
        total_merged_bytes = 0

        for rank, raw_pair in enumerate(merges):
            if not isinstance(raw_pair, (list, tuple)) or len(raw_pair) != 2:
                raise ValueError("Each tokenizer merge must contain exactly two token IDs")
            left, right = raw_pair
            upper_bound = BASE_VOCAB_SIZE + rank
            if (not _is_int(left) or not _is_int(right)
                    or not BYTE_OFFSET <= left < upper_bound
                    or not BYTE_OFFSET <= right < upper_bound):
                raise ValueError("Tokenizer merge references an invalid or future token")
            pair = (left, right)
            if pair in seen_pairs:
                raise ValueError("Tokenizer merge pairs must be unique")

            merged_bytes = self._token_bytes[left] + self._token_bytes[right]
            if len(merged_bytes) > MAX_TOKEN_BYTES:
                raise ValueError("Tokenizer expanded token exceeds the byte limit")
            total_merged_bytes += len(merged_bytes)
            if total_merged_bytes > MAX_TOTAL_MERGED_BYTES:
                raise ValueError("Tokenizer expanded vocabulary exceeds the memory limit")

            seen_pairs.add(pair)
            self._merge_rank[pair] = rank
            self.merges.append(pair)
            self._token_bytes[BASE_VOCAB_SIZE + rank] = merged_bytes

    @property
    def vocab_size(self) -> int:
        return BASE_VOCAB_SIZE + len(self.merges)

    @staticmethod
    def _initial_ids(text: str) -> list[int]:
        return [BYTE_OFFSET + value for value in text.encode("utf-8")]

    @classmethod
    def train(cls, texts: Iterable[str], vocab_size: int = 4096,
              min_frequency: int = 2) -> "MessinhoTokenizer":
        if not _is_int(vocab_size) or not BASE_VOCAB_SIZE <= vocab_size <= MAX_VOCAB_SIZE:
            raise ValueError(f"vocab_size must be between {BASE_VOCAB_SIZE} and {MAX_VOCAB_SIZE}")
        if not _is_int(min_frequency) or min_frequency < 1:
            raise ValueError("min_frequency must be a positive integer")

        sequences = []
        for text in texts:
            if not isinstance(text, str):
                raise TypeError("Tokenizer training documents must be strings")
            if text:
                sequences.append(cls._initial_ids(text))
        if not sequences:
            raise ValueError("Tokenizer training requires at least one non-empty text")

        merges: list[tuple[int, int]] = []
        next_id = BASE_VOCAB_SIZE
        while next_id < vocab_size:
            counts: Counter[tuple[int, int]] = Counter()
            for sequence in sequences:
                counts.update(zip(sequence, sequence[1:]))
            if not counts:
                break
            best_count = max(counts.values())
            if best_count < min_frequency:
                break
            # Stable tie break: lexicographically smallest token-ID pair.
            best_pair = min(pair for pair, count in counts.items() if count == best_count)
            merges.append(best_pair)
            new_sequence_id = next_id
            updated_sequences = []
            for sequence in sequences:
                merged: list[int] = []
                index = 0
                while index < len(sequence):
                    if (index + 1 < len(sequence)
                            and (sequence[index], sequence[index + 1]) == best_pair):
                        merged.append(new_sequence_id)
                        index += 2
                    else:
                        merged.append(sequence[index])
                        index += 1
                updated_sequences.append(merged)
            sequences = updated_sequences
            next_id += 1
        return cls(merges)

    def encode(self, text: str, add_bos: bool = False,
               add_eos: bool = False) -> list[int]:
        if not isinstance(text, str):
            raise TypeError("text must be str")
        tokens = self._initial_ids(text)
        while len(tokens) > 1:
            candidates = [
                (self._merge_rank[(tokens[i], tokens[i + 1])], i)
                for i in range(len(tokens) - 1)
                if (tokens[i], tokens[i + 1]) in self._merge_rank
            ]
            if not candidates:
                break
            rank = min(item[0] for item in candidates)
            pair = self.merges[rank]
            merged_id = BASE_VOCAB_SIZE + rank
            output: list[int] = []
            index = 0
            while index < len(tokens):
                if index + 1 < len(tokens) and (tokens[index], tokens[index + 1]) == pair:
                    output.append(merged_id)
                    index += 2
                else:
                    output.append(tokens[index])
                    index += 1
            tokens = output
        if add_bos:
            tokens.insert(0, BOS_ID)
        if add_eos:
            tokens.append(EOS_ID)
        return tokens

    def decode(self, token_ids: Iterable[int], skip_special: bool = True) -> str:
        if type(skip_special) is not bool:
            raise TypeError("skip_special must be a boolean")
        try:
            iterator = iter(token_ids)
        except TypeError as exc:
            raise TypeError("token_ids must be an iterable of integers") from exc

        output = bytearray()
        for raw_id in iterator:
            # Do not coerce floats, strings, or booleans: silent int() coercion
            # can turn malformed token streams into different valid text.
            if not _is_int(raw_id):
                raise TypeError("token IDs must be integers")
            token_id = raw_id
            if token_id in (PAD_ID, BOS_ID, EOS_ID):
                if skip_special:
                    continue
                raise ValueError("Special tokens do not represent text bytes")
            token_bytes = self._token_bytes.get(token_id)
            if token_bytes is None:
                raise ValueError(f"Unknown token id: {token_id}")
            output.extend(token_bytes)
        return output.decode("utf-8", errors="strict")

    def to_dict(self) -> dict:
        return {
            "format": "messinho-byte-bpe",
            "version": self.VERSION,
            "vocab_size": self.vocab_size,
            "special_tokens": SPECIAL_TOKENS,
            "byte_offset": BYTE_OFFSET,
            "base_vocab_size": BASE_VOCAB_SIZE,
            "merges": [list(pair) for pair in self.merges],
        }

    def save(self, path: str | Path, *, overwrite: bool = False) -> None:
        """Persist a tokenizer atomically without replacing an artifact by default.

        overwrite=True explicitly replaces the directory entry itself. If the
        existing target is a symlink, os.replace replaces that link rather than
        following it to the referenced file.
        """
        if type(overwrite) is not bool:
            raise ValueError("overwrite must be a boolean")
        target = Path(path)
        payload = json.dumps(self.to_dict(), ensure_ascii=False, indent=2) + "\n"
        encoded = payload.encode("utf-8")
        if len(encoded) > MAX_TOKENIZER_FILE_BYTES:
            raise ValueError("Tokenizer serialization exceeds the file size limit")
        target.parent.mkdir(parents=True, exist_ok=True)

        fd, temp_name = tempfile.mkstemp(
            prefix=target.name + ".", suffix=".tmp", dir=str(target.parent)
        )
        try:
            with os.fdopen(fd, "wb") as stream:
                stream.write(encoded)
                stream.flush()
                os.fsync(stream.fileno())
            if overwrite:
                os.replace(temp_name, target)
            else:
                # A same-directory hard link installs the completed inode
                # atomically and fails if any entry already occupies target,
                # including a dangling symlink or a file created concurrently.
                os.link(temp_name, target)
                os.unlink(temp_name)

            try:
                directory_fd = os.open(
                    str(target.parent),
                    os.O_RDONLY | getattr(os, "O_DIRECTORY", 0),
                )
            except OSError:
                directory_fd = None
            if directory_fd is not None:
                try:
                    os.fsync(directory_fd)
                except OSError:
                    pass
                finally:
                    os.close(directory_fd)
        finally:
            try:
                os.unlink(temp_name)
            except FileNotFoundError:
                pass

    @classmethod
    def from_bytes(cls, raw_payload: bytes) -> "MessinhoTokenizer":
        """Load a tokenizer from immutable bytes already verified by the caller."""
        if not isinstance(raw_payload, bytes):
            raise TypeError("Tokenizer payload must be bytes")
        if len(raw_payload) > MAX_TOKENIZER_FILE_BYTES:
            raise ValueError("Tokenizer file exceeds the size limit")
        try:
            text_payload = raw_payload.decode("utf-8")
        except UnicodeDecodeError as exc:
            raise ValueError("Tokenizer file must contain valid UTF-8") from exc
        data = json.loads(
            text_payload,
            object_pairs_hook=_unique_json_object,
        )
        expected_fields = {
            "format", "version", "vocab_size", "special_tokens",
            "byte_offset", "base_vocab_size", "merges",
        }
        if not isinstance(data, dict) or set(data) != expected_fields:
            raise ValueError("Invalid tokenizer metadata shape")
        if data.get("format") != "messinho-byte-bpe":
            raise ValueError("Unsupported tokenizer format")
        if data.get("version") != cls.VERSION:
            raise ValueError("Unsupported tokenizer version")

        special_tokens = data.get("special_tokens")
        if (not isinstance(special_tokens, dict)
                or set(special_tokens) != set(SPECIAL_TOKENS)
                or any(not _is_int(value) for value in special_tokens.values())
                or special_tokens != SPECIAL_TOKENS):
            raise ValueError("Incompatible special token mapping")
        if not _is_int(data.get("byte_offset")) or data["byte_offset"] != BYTE_OFFSET:
            raise ValueError("Incompatible byte offset")
        if (not _is_int(data.get("base_vocab_size"))
                or data["base_vocab_size"] != BASE_VOCAB_SIZE):
            raise ValueError("Incompatible byte vocabulary")
        if not _is_int(data.get("vocab_size")):
            raise ValueError("Invalid tokenizer vocabulary size")
        if not isinstance(data.get("merges"), list):
            raise ValueError("Invalid tokenizer merge table")

        tokenizer = cls(data["merges"])
        if tokenizer.vocab_size != data["vocab_size"]:
            raise ValueError("Tokenizer vocabulary size mismatch")
        return tokenizer

    @classmethod
    def load_with_sha256(cls, path: str | Path) -> tuple["MessinhoTokenizer", str]:
        """Load and hash the exact same bounded bytes from one regular-file snapshot."""
        target = Path(path)
        try:
            target_mode = target.lstat().st_mode
        except FileNotFoundError as exc:
            raise FileNotFoundError("Tokenizer file does not exist") from exc
        if not stat.S_ISREG(target_mode):
            raise ValueError("Tokenizer file must be a regular non-symlink file")

        flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0)
        try:
            descriptor = os.open(str(target), flags)
        except OSError as exc:
            if exc.errno == errno.ELOOP:
                raise ValueError(
                    "Tokenizer file must be a regular non-symlink file"
                ) from exc
            raise
        try:
            initial_stat = os.fstat(descriptor)
            if not stat.S_ISREG(initial_stat.st_mode):
                raise ValueError("Tokenizer file must be a regular non-symlink file")
            if initial_stat.st_size > MAX_TOKENIZER_FILE_BYTES:
                raise ValueError("Tokenizer file exceeds the size limit")
            with os.fdopen(descriptor, "rb") as stream:
                descriptor = -1
                raw_payload = stream.read(MAX_TOKENIZER_FILE_BYTES + 1)
                final_stat = os.fstat(stream.fileno())
        finally:
            if descriptor >= 0:
                os.close(descriptor)

        if len(raw_payload) > MAX_TOKENIZER_FILE_BYTES:
            raise ValueError("Tokenizer file exceeds the size limit")
        if (
            initial_stat.st_dev, initial_stat.st_ino, initial_stat.st_size,
            initial_stat.st_mtime_ns, initial_stat.st_ctime_ns,
        ) != (
            final_stat.st_dev, final_stat.st_ino, final_stat.st_size,
            final_stat.st_mtime_ns, final_stat.st_ctime_ns,
        ):
            raise ValueError("Tokenizer file changed during reading")

        tokenizer = cls.from_bytes(raw_payload)
        return tokenizer, hashlib.sha256(raw_payload).hexdigest()

    @classmethod
    def load(cls, path: str | Path) -> "MessinhoTokenizer":
        tokenizer, _digest = cls.load_with_sha256(path)
        return tokenizer
