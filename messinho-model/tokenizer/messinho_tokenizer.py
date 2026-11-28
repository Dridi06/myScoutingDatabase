"""Project-owned byte-level BPE tokenizer for MESSINHO.

No pretrained vocabulary or external tokenizer package is used. IDs 0..2 are
reserved special tokens; IDs 3..258 represent the 256 possible UTF-8 bytes.
Learned merge tokens are appended deterministically from a supplied corpus.
"""
from __future__ import annotations

import json
from collections import Counter
from pathlib import Path
from typing import Iterable

PAD_ID = 0
BOS_ID = 1
EOS_ID = 2
BYTE_OFFSET = 3
BASE_VOCAB_SIZE = 259
SPECIAL_TOKENS = {"<pad>": PAD_ID, "<bos>": BOS_ID, "<eos>": EOS_ID}


class MessinhoTokenizer:
    VERSION = "0.1.0"

    def __init__(self, merges: list[tuple[int, int]] | None = None):
        self.merges = [(int(a), int(b)) for a, b in (merges or [])]
        self._merge_rank = {pair: rank for rank, pair in enumerate(self.merges)}
        self._token_bytes: dict[int, bytes] = {
            BYTE_OFFSET + value: bytes([value]) for value in range(256)
        }
        for rank, (left, right) in enumerate(self.merges):
            token_id = BASE_VOCAB_SIZE + rank
            if left not in self._token_bytes or right not in self._token_bytes:
                raise ValueError("Merge references an unknown token")
            self._token_bytes[token_id] = self._token_bytes[left] + self._token_bytes[right]

    @property
    def vocab_size(self) -> int:
        return BASE_VOCAB_SIZE + len(self.merges)

    @staticmethod
    def _initial_ids(text: str) -> list[int]:
        return [BYTE_OFFSET + value for value in text.encode("utf-8")]

    @classmethod
    def train(cls, texts: Iterable[str], vocab_size: int = 4096,
              min_frequency: int = 2) -> "MessinhoTokenizer":
        if vocab_size < BASE_VOCAB_SIZE:
            raise ValueError(f"vocab_size must be >= {BASE_VOCAB_SIZE}")
        if min_frequency < 1:
            raise ValueError("min_frequency must be >= 1")
        sequences = [cls._initial_ids(text) for text in texts if isinstance(text, str) and text]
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
        output = bytearray()
        for raw_id in token_ids:
            token_id = int(raw_id)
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

    def save(self, path: str | Path) -> None:
        target = Path(path)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(json.dumps(self.to_dict(), ensure_ascii=False, indent=2) + "\n",
                          encoding="utf-8")

    @classmethod
    def load(cls, path: str | Path) -> "MessinhoTokenizer":
        data = json.loads(Path(path).read_text(encoding="utf-8"))
        if data.get("format") != "messinho-byte-bpe":
            raise ValueError("Unsupported tokenizer format")
        if data.get("base_vocab_size") != BASE_VOCAB_SIZE:
            raise ValueError("Incompatible byte vocabulary")
        tokenizer = cls([tuple(pair) for pair in data.get("merges", [])])
        if tokenizer.vocab_size != data.get("vocab_size"):
            raise ValueError("Tokenizer vocabulary size mismatch")
        return tokenizer
