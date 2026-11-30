"""Rights-gated multilingual raw-text pretraining preparation for MESSINHO.

This is separate from supervised dialogue/SFT preparation. It never downloads
or imports a corpus, never approves data, and never starts model training.
"""
from __future__ import annotations

from collections import Counter
from dataclasses import dataclass
import hashlib
import io
import json
import math
from pathlib import Path
import random
import os
import re
import unicodedata
from typing import Any, BinaryIO
from urllib.parse import urlsplit

from messinho_dataset_manifest import load_manifest, open_file_snapshot, sha256_file
from messinho_dataset_schema import (
    LANGUAGE_PROFILES,
    loads_json_strict,
    normalize_source_license_identifier,
)
from messinho_tokenizer import MessinhoTokenizer

MAX_DATASET_BYTES = 1024 * 1024 * 1024
MAX_DOCUMENT_CHARS = 500_000

REQUIRED_PRETRAINING_FIELDS = frozenset({
    "text",
    "language_profile",
    "review_status",
    "reviewed_by",
    "review_reference",
    "language_review_status",
    "language_reviewed_by",
    "language_review_reference",
    "privacy_review_status",
    "privacy_reviewed_by",
    "privacy_review_reference",
    "source_dataset_id",
    "source_record_id",
    "source_language_tag",
    "source_uri",
    "source_license_identifiers",
    "source_license_evidence_uri",
    "source_attribution",
    "source_rights_status",
    "source_approved_by",
    "source_approval_reference",
})
OPTIONAL_PRETRAINING_FIELDS = frozenset({
    "source_dump",
    "source_date",
    "language_confidence",
    "language_script",
    "minhash_cluster_size",
})
ALLOWED_PRETRAINING_FIELDS = (
    REQUIRED_PRETRAINING_FIELDS | OPTIONAL_PRETRAINING_FIELDS
)


@dataclass(frozen=True)
class PreparedPretrainingDataset:
    train_sequences: list[list[int]]
    validation_sequences: list[list[int]]
    tokenizer: MessinhoTokenizer
    metadata: dict[str, Any]


def _nonempty_string(record: dict[str, Any], field: str, line_number: int) -> str:
    value = record.get(field)
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"record at line {line_number} has invalid {field}")
    return value.strip()


def _validate_url(value: str, *, https_only: bool, field: str, line_number: int) -> None:
    parsed = urlsplit(value)
    allowed_schemes = {"https"} if https_only else {"http", "https"}
    if parsed.scheme not in allowed_schemes or not parsed.netloc:
        raise ValueError(f"record at line {line_number} has invalid {field}")


MINHASH_PERMUTATIONS = 32
MINHASH_BANDS = 8
MINHASH_ROWS_PER_BAND = MINHASH_PERMUTATIONS // MINHASH_BANDS
NEAR_DUPLICATE_JACCARD_THRESHOLD = 0.92
MAX_NEAR_DUPLICATE_CANDIDATE_PAIRS = 250_000
MAX_UNIQUE_SHINGLES_PER_DOCUMENT = 100_000
_UINT64_MASK = (1 << 64) - 1


def _minhash_coefficients() -> tuple[tuple[int, int], ...]:
    coefficients = []
    for index in range(MINHASH_PERMUTATIONS):
        digest = hashlib.sha256(
            f"messinho-pretraining-minhash-v1:{index}".encode("ascii")
        ).digest()
        multiplier = int.from_bytes(digest[:8], "big") | 1
        offset = int.from_bytes(digest[8:16], "big")
        coefficients.append((multiplier, offset))
    return tuple(coefficients)


_MINHASH_COEFFICIENTS = _minhash_coefficients()


def _document_shingle_hashes(text: str) -> tuple[set[int], bool]:
    """Return normalized 3-word-shingle hashes and whether exact-only fallback applies."""
    normalized = unicodedata.normalize("NFKC", text).casefold()
    normalized = "".join(
        character
        for character in normalized
        if unicodedata.category(character) not in {"Mn", "Me"}
    )
    tokens = re.findall(r"[^\W_]+", normalized, flags=re.UNICODE)
    short_document = len(tokens) < 3
    if short_document:
        shingles = {" ".join(tokens) or normalized.strip()}
    else:
        shingles = {
            "\x1f".join(tokens[index:index + 3])
            for index in range(len(tokens) - 2)
        }
    if len(shingles) > MAX_UNIQUE_SHINGLES_PER_DOCUMENT:
        raise ValueError(
            "document exceeds the near-duplicate screening shingle limit"
        )
    hashes = {
        int.from_bytes(
            hashlib.blake2b(
                shingle.encode("utf-8"),
                digest_size=8,
                person=b"messinho-v1",
            ).digest(),
            "big",
        )
        for shingle in shingles
    }
    return hashes, short_document


def _minhash_signature(shingle_hashes: set[int]) -> tuple[int, ...]:
    signature = [_UINT64_MASK] * MINHASH_PERMUTATIONS
    for shingle_hash in shingle_hashes:
        for index, (multiplier, offset) in enumerate(_MINHASH_COEFFICIENTS):
            candidate = (multiplier * shingle_hash + offset) & _UINT64_MASK
            if candidate < signature[index]:
                signature[index] = candidate
    return tuple(signature)


def _scan_near_duplicates(
    documents: list[tuple[str, str]],
    *,
    max_candidate_pairs: int = MAX_NEAR_DUPLICATE_CANDIDATE_PAIRS,
) -> dict[str, Any]:
    """Fail closed on high-similarity records before splitting or tokenizer fitting.

    The MinHash/LSH index narrows candidate pairs. Jaccard similarity over
    normalized word trigrams makes the final decision. Documents with fewer
    than three tokens receive normalized exact-only screening.
    """
    if type(max_candidate_pairs) is not int or max_candidate_pairs < 0:
        raise ValueError("max_candidate_pairs must be a non-negative integer")

    buckets: dict[tuple[int, tuple[int, ...]], list[int]] = {}
    candidate_pairs_checked = 0
    short_records_exact_only = 0

    for document_index, (text, _language) in enumerate(documents):
        shingle_hashes, is_short = _document_shingle_hashes(text)
        if is_short:
            short_records_exact_only += 1
        signature = _minhash_signature(shingle_hashes)
        candidates: set[int] = set()

        for band_index in range(MINHASH_BANDS):
            start = band_index * MINHASH_ROWS_PER_BAND
            band_key = (band_index, signature[start:start + MINHASH_ROWS_PER_BAND])
            candidates.update(buckets.get(band_key, ()))

        candidate_pairs_checked += len(candidates)
        if candidate_pairs_checked > max_candidate_pairs:
            raise ValueError(
                "near-duplicate screening exceeded the candidate-pair safety limit; "
                "reduce or partition the corpus before pretraining"
            )

        for previous_index in sorted(candidates):
            previous_hashes, _previous_is_short = _document_shingle_hashes(
                documents[previous_index][0]
            )
            union_size = len(shingle_hashes | previous_hashes)
            similarity = (
                len(shingle_hashes & previous_hashes) / union_size
                if union_size
                else 1.0
            )
            if similarity >= NEAR_DUPLICATE_JACCARD_THRESHOLD:
                raise ValueError(
                    "near-duplicate content detected between records "
                    f"{previous_index + 1} and {document_index + 1} "
                    f"(Jaccard={similarity:.3f}); exclude or review the pair "
                    "before pretraining"
                )

        for band_index in range(MINHASH_BANDS):
            start = band_index * MINHASH_ROWS_PER_BAND
            band_key = (band_index, signature[start:start + MINHASH_ROWS_PER_BAND])
            buckets.setdefault(band_key, []).append(document_index)

    return {
        "status": "completed",
        "algorithm": "word-trigram-minhash-lsh-v1",
        "screening_mode": "approximate_lsh_candidate_screen",
        "is_exhaustive": False,
        "decision_scope": "candidate_pairs_only",
        "records_scanned": len(documents),
        "similarity_metric": "jaccard",
        "similarity_threshold": NEAR_DUPLICATE_JACCARD_THRESHOLD,
        "candidate_probability_at_threshold": round(
            1 - (1 - NEAR_DUPLICATE_JACCARD_THRESHOLD ** MINHASH_ROWS_PER_BAND)
            ** MINHASH_BANDS,
            6,
        ),
        "minhash_permutations": MINHASH_PERMUTATIONS,
        "lsh_bands": MINHASH_BANDS,
        "lsh_rows_per_band": MINHASH_ROWS_PER_BAND,
        "candidate_pairs_checked": candidate_pairs_checked,
        "near_duplicate_pairs": 0,
        "short_records_exact_only_count": short_records_exact_only,
    }


def _read_pretraining_records(
    snapshot: BinaryIO,
    *,
    required_languages: tuple[str, ...],
) -> tuple[list[tuple[str, str]], dict[str, int], dict[str, int], dict[str, int], int]:
    documents: list[tuple[str, str]] = []
    language_counts: Counter[str] = Counter()
    source_counts: Counter[str] = Counter()
    source_language_tag_counts: Counter[str] = Counter()
    seen_source_records: set[tuple[str, str]] = set()
    seen_text_hashes: set[str] = set()
    approximate_whitespace_tokens = 0

    stream = io.TextIOWrapper(snapshot, encoding="utf-8", errors="strict")
    try:
        for line_number, line in enumerate(stream, start=1):
            if not line.strip():
                continue
            try:
                record = loads_json_strict(line)
            except (json.JSONDecodeError, ValueError) as exc:
                raise ValueError(
                    f"invalid JSONL record at line {line_number}: {exc}"
                ) from exc
            if not isinstance(record, dict):
                raise ValueError(
                    f"record at line {line_number} must be a JSON object"
                )

            unexpected = sorted(set(record) - ALLOWED_PRETRAINING_FIELDS)
            missing = sorted(REQUIRED_PRETRAINING_FIELDS - set(record))
            if unexpected:
                raise ValueError(
                    f"record at line {line_number} has unsupported fields: "
                    + ",".join(unexpected)
                )
            if missing:
                raise ValueError(
                    f"record at line {line_number} is missing required fields: "
                    + ",".join(missing)
                )

            text = record.get("text")
            if not isinstance(text, str) or not text.strip():
                raise ValueError(f"record at line {line_number} has invalid text")
            text = text.strip()
            if len(text) > MAX_DOCUMENT_CHARS:
                raise ValueError(
                    f"record at line {line_number} exceeds the document size limit"
                )
            if "\x00" in text:
                raise ValueError(f"record at line {line_number} contains a null byte")

            language = record.get("language_profile")
            if language not in required_languages:
                raise ValueError(
                    f"record at line {line_number} has unsupported language_profile"
                )
            if record.get("review_status") != "approved":
                raise ValueError(f"record at line {line_number} is not content-reviewed")
            if record.get("language_review_status") != "approved":
                raise ValueError(f"record at line {line_number} is not language-reviewed")
            if record.get("privacy_review_status") != "cleared":
                raise ValueError(f"record at line {line_number} is not privacy-cleared")

            for field in (
                "reviewed_by", "review_reference",
                "language_reviewed_by", "language_review_reference",
                "privacy_reviewed_by", "privacy_review_reference",
                "source_dataset_id", "source_record_id", "source_language_tag", "source_uri",
                "source_license_evidence_uri", "source_attribution",
                "source_approved_by", "source_approval_reference",
            ):
                _nonempty_string(record, field, line_number)

            _validate_url(
                record["source_uri"], https_only=False,
                field="source_uri", line_number=line_number,
            )
            _validate_url(
                record["source_license_evidence_uri"], https_only=True,
                field="source_license_evidence_uri", line_number=line_number,
            )

            if record.get("source_rights_status") != "approved":
                raise PermissionError(
                    f"record at line {line_number} has no approved source rights"
                )
            identifiers = record.get("source_license_identifiers")
            if (
                not isinstance(identifiers, list)
                or len(identifiers) != 1
                or not isinstance(identifiers[0], str)
                or normalize_source_license_identifier(identifiers[0]) is None
            ):
                raise PermissionError(
                    f"record at line {line_number} has a missing, mixed or disallowed source license"
                )

            confidence = record.get("language_confidence")
            if confidence is not None:
                if (
                    isinstance(confidence, bool)
                    or not isinstance(confidence, (int, float))
                    or not math.isfinite(float(confidence))
                    or not 0 <= float(confidence) <= 1
                ):
                    raise ValueError(
                        f"record at line {line_number} has invalid language_confidence"
                    )
            cluster_size = record.get("minhash_cluster_size")
            if cluster_size is not None and (
                type(cluster_size) is not int or cluster_size < 1
            ):
                raise ValueError(
                    f"record at line {line_number} has invalid minhash_cluster_size"
                )
            if cluster_size is not None and cluster_size > 1:
                raise ValueError(
                    f"record at line {line_number} belongs to a near-duplicate "
                    f"cluster of size {cluster_size}; exclude or review the cluster "
                    "before pretraining"
                )
            for field in ("source_dump", "source_date", "language_script"):
                if field in record and (
                    not isinstance(record[field], str) or not record[field].strip()
                ):
                    raise ValueError(
                        f"record at line {line_number} has invalid {field}"
                    )

            source_key = (record["source_dataset_id"], record["source_record_id"])
            if source_key in seen_source_records:
                raise ValueError(
                    f"duplicate source record at line {line_number}"
                )
            seen_source_records.add(source_key)

            text_hash = hashlib.sha256(text.encode("utf-8")).hexdigest()
            if text_hash in seen_text_hashes:
                raise ValueError(f"duplicate text at line {line_number}")
            seen_text_hashes.add(text_hash)

            documents.append((text, language))
            language_counts[language] += 1
            source_counts[record["source_dataset_id"]] += 1
            source_language_tag_counts[record["source_language_tag"].strip()] += 1
            approximate_whitespace_tokens += len(text.split())
    finally:
        stream.detach()

    if not documents:
        raise ValueError("pretraining dataset contains no non-empty records")
    missing_languages = sorted(set(required_languages) - set(language_counts))
    if missing_languages:
        raise ValueError(
            "pretraining dataset is missing language profiles: "
            + ",".join(missing_languages)
        )
    thin_languages = sorted(
        language for language in required_languages if language_counts[language] < 2
    )
    if thin_languages:
        raise ValueError(
            "each language needs at least two records for an isolated split: "
            + ",".join(thin_languages)
        )

    return (
        documents,
        dict(sorted(language_counts.items())),
        dict(sorted(source_counts.items())),
        dict(sorted(source_language_tag_counts.items())),
        approximate_whitespace_tokens,
    )


def _validate_split_options(validation_fraction: float, seed: int) -> None:
    if type(seed) is not int:
        raise ValueError("seed must be an integer")
    if (isinstance(validation_fraction, bool)
            or type(validation_fraction) not in (int, float)):
        raise ValueError("validation_fraction must be a finite number")
    try:
        finite_fraction = math.isfinite(validation_fraction)
    except (OverflowError, TypeError, ValueError):
        finite_fraction = False
    if not finite_fraction:
        raise ValueError("validation_fraction must be a finite number")
    if not 0 < validation_fraction < 1:
        raise ValueError("validation_fraction must be between zero and one")


def _stratified_document_split(
    documents: list[tuple[str, str]],
    *,
    validation_fraction: float,
    seed: int,
    required_languages: tuple[str, ...],
) -> tuple[list[tuple[str, str]], list[tuple[str, str]]]:
    _validate_split_options(validation_fraction, seed)
    groups: dict[str, list[tuple[int, str, str]]] = {
        language: [] for language in required_languages
    }
    for index, (text, language) in enumerate(documents):
        groups[language].append((index, text, language))

    train: list[tuple[int, str, str]] = []
    validation: list[tuple[int, str, str]] = []
    for language_index, language in enumerate(required_languages):
        group = list(groups[language])
        random.Random(seed + language_index).shuffle(group)
        validation_count = max(
            1, min(len(group) - 1, round(len(group) * validation_fraction))
        )
        validation.extend(group[:validation_count])
        train.extend(group[validation_count:])

    train.sort(key=lambda item: item[0])
    validation.sort(key=lambda item: item[0])
    return (
        [(text, language) for _index, text, language in train],
        [(text, language) for _index, text, language in validation],
    )


def prepare_pretraining_dataset(
    manifest_path: str | Path,
    dataset_path: str | Path,
    *,
    tokenizer_path: str | Path | None = None,
    validation_fraction: float = 0.1,
    seed: int = 17,
    vocab_size: int = 4096,
    model_vocab_size: int = 4096,
    min_tokens: int = 5_000_000,
    required_languages: tuple[str, ...] = LANGUAGE_PROFILES,
) -> PreparedPretrainingDataset:
    """Verify all rights/review gates, split by language, then fit tokenizer on train only.

    This pipeline is for raw causal-LM pretraining, not supervised dialogue/SFT.
    It requires per-record source rights, content review, native-language review,
    and privacy clearance. It never downloads data or starts training.
    """
    _validate_split_options(validation_fraction, seed)
    if type(min_tokens) is not int or min_tokens < 1:
        raise ValueError("min_tokens must be a positive integer")
    if (
        not isinstance(required_languages, tuple)
        or not required_languages
        or len(set(required_languages)) != len(required_languages)
        or any(language not in LANGUAGE_PROFILES for language in required_languages)
    ):
        raise ValueError("required_languages must be a unique tuple of supported profiles")

    manifest = load_manifest(manifest_path)
    manifest.assert_trainable()
    if not manifest.record_level_rights_required:
        raise PermissionError(
            "raw pretraining requires explicit per-record source rights metadata"
        )
    if set(manifest.language_tags) != set(required_languages):
        raise ValueError(
            "manifest language_tags must match the required pretraining profiles"
        )
    _validate_url(
        manifest.source_uri, https_only=True,
        field="manifest source_uri", line_number=0,
    )
    _validate_url(
        manifest.license_evidence_uri, https_only=True,
        field="manifest license_evidence_uri", line_number=0,
    )

    dataset_file = Path(dataset_path)
    with open_file_snapshot(
        dataset_file,
        max_bytes=MAX_DATASET_BYTES,
        description="pretraining dataset",
    ) as (snapshot, actual_hash, _dataset_size):
        if actual_hash != manifest.content_sha256:
            raise ValueError("pretraining dataset content hash does not match manifest")

        (
            documents,
            language_counts,
            source_counts,
            source_language_tag_counts,
            approximate_whitespace_tokens,
        ) = _read_pretraining_records(
            snapshot, required_languages=required_languages
        )
    if len(documents) != manifest.record_count:
        raise ValueError("pretraining dataset record count does not match manifest")
    near_duplicate_screening = _scan_near_duplicates(documents)
    if vocab_size < 259 or vocab_size > model_vocab_size:
        raise ValueError("tokenizer vocabulary must fit the configured model vocabulary")

    train_items, validation_items = _stratified_document_split(
        documents,
        validation_fraction=validation_fraction,
        seed=seed,
        required_languages=required_languages,
    )
    train_documents = [text for text, _language in train_items]
    validation_documents = [text for text, _language in validation_items]
    train_language_counts = dict(sorted(Counter(
        language for _text, language in train_items
    ).items()))
    validation_language_counts = dict(sorted(Counter(
        language for _text, language in validation_items
    ).items()))
    language_token_counts = dict(sorted(Counter({
        language: sum(len(text.split()) for text, profile in documents if profile == language)
        for language in required_languages
    }).items()))
    train_language_token_counts = dict(sorted(Counter({
        language: sum(len(text.split()) for text, profile in train_items if profile == language)
        for language in required_languages
    }).items()))
    validation_language_token_counts = dict(sorted(Counter({
        language: sum(len(text.split()) for text, profile in validation_items if profile == language)
        for language in required_languages
    }).items()))
    tokenizer = MessinhoTokenizer.train(
        train_documents,
        vocab_size=vocab_size,
        min_frequency=2,
    )
    if tokenizer.vocab_size > model_vocab_size:
        raise ValueError("trained tokenizer exceeds the model vocabulary")

    train_sequences = [
        tokenizer.encode(text, add_bos=True, add_eos=True)
        for text in train_documents
    ]
    validation_sequences = [
        tokenizer.encode(text, add_bos=True, add_eos=True)
        for text in validation_documents
    ]
    if not train_sequences or not validation_sequences:
        raise ValueError("pretraining train and validation splits must both be non-empty")

    # Count exact content tokens with the fitted project tokenizer. BOS/EOS
    # framing is excluded so the threshold measures corpus content only.
    train_exact_token_counts_by_language = {
        language: sum(
            len(sequence) - 2
            for sequence, (_text, profile) in zip(train_sequences, train_items)
            if profile == language
        )
        for language in required_languages
    }
    validation_exact_token_counts_by_language = {
        language: sum(
            len(sequence) - 2
            for sequence, (_text, profile) in zip(validation_sequences, validation_items)
            if profile == language
        )
        for language in required_languages
    }
    exact_token_counts_by_language = {
        language: train_exact_token_counts_by_language[language]
        + validation_exact_token_counts_by_language[language]
        for language in required_languages
    }
    exact_token_count = sum(exact_token_counts_by_language.values())
    if exact_token_count < min_tokens:
        raise PermissionError(
            "pretraining corpus is below the minimum exact MESSINHO tokenizer-token gate"
        )

    tokenizer_payload = json.dumps(
        tokenizer.to_dict(), ensure_ascii=False, sort_keys=True, separators=(",", ":")
    ).encode("utf-8")
    tokenizer_hash = hashlib.sha256(tokenizer_payload).hexdigest()
    if tokenizer_path is not None:
        tokenizer_file = Path(tokenizer_path)
        if os.path.lexists(str(tokenizer_file)):
            raise FileExistsError(
                f"refusing to overwrite existing tokenizer: {tokenizer_file}"
            )
        tokenizer_file.parent.mkdir(parents=True, exist_ok=True)
        tokenizer.save(tokenizer_file)
        tokenizer_hash = sha256_file(tokenizer_file)

    metadata = {
        "status": "prepared_only",
        "training_started": False,
        "provider_independent": True,
        "external_provider_calls": 0,
        "dataset_id": manifest.dataset_id,
        "dataset_version": manifest.version,
        "dataset_sha256": actual_hash,
        "record_count": len(documents),
        "approximate_whitespace_tokens": approximate_whitespace_tokens,
        "exact_token_count": exact_token_count,
        "minimum_exact_tokens": min_tokens,
        "language_counts": language_counts,
        "language_token_counts": language_token_counts,
        "approximate_whitespace_tokens_by_language": language_token_counts,
        "exact_token_counts_by_language": exact_token_counts_by_language,
        "train_exact_token_counts_by_language": train_exact_token_counts_by_language,
        "validation_exact_token_counts_by_language": validation_exact_token_counts_by_language,
        "train_language_counts": train_language_counts,
        "validation_language_counts": validation_language_counts,
        "train_language_token_counts": train_language_token_counts,
        "validation_language_token_counts": validation_language_token_counts,
        "source_dataset_counts": source_counts,
        "source_language_tag_counts": source_language_tag_counts,
        "near_duplicate_screening": near_duplicate_screening,
        "train_document_count": len(train_documents),
        "validation_document_count": len(validation_documents),
        "validation_fraction": validation_fraction,
        "split_seed": seed,
        "split_before_tokenization": True,
        "language_stratified_split": True,
        "tokenizer_trained_on": "train_split_only",
        "tokenizer_vocab_size": tokenizer.vocab_size,
        "tokenizer_sha256": tokenizer_hash,
        "record_level_rights_required": True,
        "content_review_required": True,
        "language_review_required": True,
        "privacy_review_required": True,
    }
    return PreparedPretrainingDataset(
        train_sequences=train_sequences,
        validation_sequences=validation_sequences,
        tokenizer=tokenizer,
        metadata=metadata,
    )
