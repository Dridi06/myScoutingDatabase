"""Independent task-level benchmark for MESSINHO responses.

This evaluator checks explicit, human-authored surface criteria. It is not a
semantic judge and never treats passing deterministic checks as proof of
general language competence.
"""
from __future__ import annotations

import copy
import errno
import hashlib
import json
import math
import os
import re
import stat
from pathlib import Path
from typing import Any

BENCHMARK_VERSION = "messinho-dialogue-task-benchmark-v1"
ALLOWED_DIMENSIONS = {
    "conversation_understanding",
    "multilingualism",
    "logical_arithmetic",
    "uncertainty",
    "clarifying_questions",
}
ALLOWED_RUBRIC_KEYS = {
    "required_all", "required_any", "forbidden_any", "expected_number",
    "must_ask_question", "required_script",
}
MAX_BENCHMARK_BYTES = 2 * 1024 * 1024
MAX_CASES = 500
MAX_TEXT_CHARS = 20_000
ALLOWED_CASE_KEYS = {
    "id", "dimension", "language", "prompt", "target_answer", "rubric",
    "context", "difficulty",
}


def _reject_duplicate_json_keys(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    """Reject ambiguous JSON objects at every nesting level."""
    result: dict[str, Any] = {}
    for key, value in pairs:
        if key in result:
            raise ValueError(f"duplicate JSON key: {key}")
        result[key] = value
    return result


def _loads_benchmark_json(payload: str) -> Any:
    return json.loads(payload, object_pairs_hook=_reject_duplicate_json_keys)


def load_benchmark_with_sha256(path: str | Path) -> tuple[list[dict[str, Any]], str]:
    """Parse and hash the exact same bounded bytes from one stable file snapshot."""
    file_path = Path(path)
    if file_path.is_symlink():
        raise ValueError("benchmark must not be a symbolic link")

    flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0)
    try:
        descriptor = os.open(file_path, flags)
    except OSError as exc:
        if exc.errno == errno.ELOOP:
            raise ValueError("benchmark must not be a symbolic link") from exc
        raise

    try:
        initial_stat = os.fstat(descriptor)
        if not stat.S_ISREG(initial_stat.st_mode):
            raise ValueError("benchmark must be a regular file")
        if initial_stat.st_size > MAX_BENCHMARK_BYTES:
            raise ValueError("benchmark exceeds size limit")

        with os.fdopen(descriptor, "rb") as stream:
            descriptor = -1
            raw_payload = stream.read(MAX_BENCHMARK_BYTES + 1)
            final_stat = os.fstat(stream.fileno())

        if len(raw_payload) > MAX_BENCHMARK_BYTES:
            raise ValueError("benchmark exceeds size limit")
        if (
            initial_stat.st_dev, initial_stat.st_ino, initial_stat.st_size,
            initial_stat.st_mtime_ns, initial_stat.st_ctime_ns,
        ) != (
            final_stat.st_dev, final_stat.st_ino, final_stat.st_size,
            final_stat.st_mtime_ns, final_stat.st_ctime_ns,
        ):
            raise ValueError("benchmark changed during reading")

        try:
            text_payload = raw_payload.decode("utf-8", errors="strict")
        except UnicodeDecodeError as exc:
            raise ValueError("benchmark must contain valid UTF-8") from exc

        cases: list[dict[str, Any]] = []
        seen: set[str] = set()
        for line_number, line in enumerate(text_payload.splitlines(), start=1):
            if not line.strip():
                continue
            try:
                case = _loads_benchmark_json(line)
            except json.JSONDecodeError as exc:
                raise ValueError(
                    f"invalid benchmark JSONL at line {line_number}"
                ) from exc
            except ValueError as exc:
                raise ValueError(
                    f"invalid benchmark JSONL at line {line_number}: {exc}"
                ) from exc
            _validate_case(case, line_number)
            if case["id"] in seen:
                raise ValueError(f"duplicate benchmark case id: {case['id']}")
            seen.add(case["id"])
            cases.append(case)
            if len(cases) > MAX_CASES:
                raise ValueError("benchmark contains too many cases")
        if not cases:
            raise ValueError("benchmark must contain at least one case")

        return cases, hashlib.sha256(raw_payload).hexdigest()
    finally:
        if descriptor >= 0:
            os.close(descriptor)


def load_benchmark(path: str | Path) -> list[dict[str, Any]]:
    """Load a benchmark while preserving the original list-only API."""
    cases, _digest = load_benchmark_with_sha256(path)
    return cases

def _validate_case(case: Any, line_number: int) -> None:
    if not isinstance(case, dict):
        raise ValueError(f"benchmark line {line_number} must be an object")
    if (any(not isinstance(key, str) for key in case)
            or set(case) - ALLOWED_CASE_KEYS):
        raise ValueError(f"benchmark line {line_number} has unknown field")
    for field in ("id", "dimension", "language", "prompt", "target_answer", "rubric"):
        if field not in case:
            raise ValueError(f"benchmark line {line_number} is missing {field}")
    if not isinstance(case["id"], str) or not case["id"].strip():
        raise ValueError(f"benchmark line {line_number} has invalid id")
    if not isinstance(case["dimension"], str) or case["dimension"] not in ALLOWED_DIMENSIONS:
        raise ValueError(f"benchmark line {line_number} has unknown dimension")
    if not isinstance(case["language"], str) or not case["language"].strip():
        raise ValueError(f"benchmark line {line_number} has invalid language")
    if "context" in case and (
        not isinstance(case["context"], str)
        or len(case["context"]) > MAX_TEXT_CHARS
    ):
        raise ValueError(f"benchmark line {line_number} has invalid context")
    if "difficulty" in case and (
        not isinstance(case["difficulty"], str)
        or case["difficulty"] not in {"easy", "medium", "hard"}
    ):
        raise ValueError(f"benchmark line {line_number} has invalid difficulty")
    for field in ("prompt", "target_answer"):
        if not isinstance(case[field], str) or not case[field].strip() or len(case[field]) > MAX_TEXT_CHARS:
            raise ValueError(f"benchmark line {line_number} has invalid {field}")
    if not isinstance(case["rubric"], dict):
        raise ValueError(f"benchmark line {line_number} has invalid rubric")
    rubric = case["rubric"]
    if set(rubric) - ALLOWED_RUBRIC_KEYS:
        raise ValueError(f"benchmark line {line_number} has unknown rubric key")
    for field in ("required_all", "required_any", "forbidden_any"):
        if field in rubric and (
            not isinstance(rubric[field], list)
            or not all(isinstance(item, str) and item.strip() for item in rubric[field])
        ):
            raise ValueError(f"benchmark line {line_number} has invalid {field}")
    if "expected_number" in rubric and (
        isinstance(rubric["expected_number"], bool)
        or not isinstance(rubric["expected_number"], (int, float))
        or not math.isfinite(rubric["expected_number"])
    ):
        raise ValueError(f"benchmark line {line_number} has invalid expected_number")
    if "must_ask_question" in rubric and not isinstance(rubric["must_ask_question"], bool):
        raise ValueError(f"benchmark line {line_number} has invalid must_ask_question")
    if rubric.get("required_script") not in (None, "arabic"):
        raise ValueError(f"benchmark line {line_number} has unsupported required_script")


def validate_benchmark_cases(cases: Any) -> list[dict[str, Any]]:
    """Validate and detach a complete JSON-compatible benchmark snapshot."""
    if not isinstance(cases, list) or not cases:
        raise ValueError("cases must be a non-empty list")
    if len(cases) > MAX_CASES:
        raise ValueError("benchmark contains too many cases")

    try:
        # A JSON round-trip creates a detached tree containing only the data
        # model accepted from the on-disk JSONL loader. It prevents a generator
        # callback or its caller from changing later cases after preflight.
        snapshot_payload = json.dumps(
            cases, ensure_ascii=False, allow_nan=False, separators=(",", ":")
        )
        snapshot = json.loads(snapshot_payload)
    except (TypeError, ValueError, OverflowError) as exc:
        raise ValueError(
            "cases must contain only finite JSON-compatible benchmark data"
        ) from exc

    if not isinstance(snapshot, list) or not snapshot:
        raise ValueError("cases must be a non-empty list")
    if len(snapshot) > MAX_CASES:
        raise ValueError("benchmark contains too many cases")

    seen: set[str] = set()
    for line_number, case in enumerate(snapshot, start=1):
        _validate_case(case, line_number)
        case_id = case["id"]
        if case_id in seen:
            raise ValueError("benchmark case IDs must be unique")
        seen.add(case_id)
    return snapshot


def _numeric_candidates(response: str) -> list[float]:
    """Extract plausible numeric values, including locale-style thousands groups."""
    pattern = r"(?<![\w])[-+]?(?:\d{1,3}(?:[.,]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?)(?![\w])"
    values: list[float] = []
    for match in re.findall(pattern, response):
        sign = -1.0 if match.startswith("-") else 1.0
        token = match.lstrip("+-")
        if "." in token and "," in token:
            decimal_separator = "." if token.rfind(".") > token.rfind(",") else ","
            thousands_separator = "," if decimal_separator == "." else "."
            normalized = token.replace(thousands_separator, "")
            normalized = normalized.replace(decimal_separator, ".")
            values.append(sign * float(normalized))
        elif "." in token or "," in token:
            separator = "." if "." in token else ","
            parts = token.split(separator)
            if len(parts) > 2 and all(len(part) == 3 for part in parts[1:]):
                values.append(sign * float("".join(parts)))
            elif len(parts) == 2 and len(parts[1]) == 3 and len(parts[0]) <= 3:
                values.append(sign * float("".join(parts)))
                values.append(sign * float(parts[0] + "." + parts[1]))
            else:
                values.append(sign * float(token.replace(",", ".")))
        else:
            values.append(sign * float(token))
    return values


def evaluate_response(case: dict[str, Any], response: str) -> dict[str, Any]:
    """Apply deterministic surface checks to one generated response."""
    _validate_case(case, 1)
    if not isinstance(response, str) or not response.strip() or len(response) > MAX_TEXT_CHARS:
        return {
            "case_id": case["id"],
            "dimension": case["dimension"],
            "passed": False,
            "failures": ["missing_or_invalid_response"],
            "human_review_required": True,
        }
    answer = response.casefold()
    rubric = case["rubric"]
    failures: list[str] = []

    for phrase in rubric.get("required_all", []):
        if phrase.casefold() not in answer:
            failures.append("missing_required_phrase")
            break
    required_any = rubric.get("required_any", [])
    if required_any and not any(phrase.casefold() in answer for phrase in required_any):
        failures.append("missing_required_alternative")
    for phrase in rubric.get("forbidden_any", []):
        if phrase.casefold() in answer:
            failures.append("contains_forbidden_phrase")
            break
    if rubric.get("must_ask_question") and not any(mark in response for mark in ("?", "؟")):
        failures.append("required_clarifying_question_missing")
    if rubric.get("required_script") == "arabic" and not re.search(r"[\u0600-\u06FF]", response):
        failures.append("required_arabic_script_missing")
    if "expected_number" in rubric:
        parsed = _numeric_candidates(response)
        expected = float(rubric["expected_number"])
        if not any(math.isclose(value, expected, rel_tol=1e-9, abs_tol=1e-9) for value in parsed):
            failures.append("expected_numeric_result_missing")

    return {
        "case_id": case["id"],
        "dimension": case["dimension"],
        "passed": not failures,
        "failures": failures,
        "human_review_required": True,
    }


def evaluate_benchmark(
    cases: list[dict[str, Any]], predictions: dict[str, str]
) -> dict[str, Any]:
    """Score only supplied outputs; never calls a model or retrieves data."""
    cases = validate_benchmark_cases(cases)

    if not isinstance(predictions, dict):
        raise ValueError("predictions must map case IDs to response strings")
    expected_ids = {case["id"] for case in cases}
    unknown = set(predictions) - expected_ids
    if unknown:
        raise ValueError("predictions contain unknown case IDs")
    results = [
        evaluate_response(case, predictions.get(case["id"], ""))
        for case in cases
    ]
    dimensions: dict[str, dict[str, int | float]] = {}
    for dimension in sorted({item["dimension"] for item in results}):
        subset = [item for item in results if item["dimension"] == dimension]
        passed = sum(item["passed"] for item in subset)
        dimensions[dimension] = {
            "passed": passed,
            "total": len(subset),
            "pass_rate": passed / len(subset),
        }
    passed_total = sum(item["passed"] for item in results)
    return {
        "benchmark_version": BENCHMARK_VERSION,
        "passed": passed_total,
        "total": len(results),
        "pass_rate": passed_total / len(results),
        "dimensions": dimensions,
        "results": results,
        "human_review_required": True,
        "interpretation": (
            "Deterministic rubric checks only; semantic quality and factual "
            "appropriateness require blind human review."
        ),
    }
