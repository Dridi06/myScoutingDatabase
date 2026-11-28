"""Validated, bounded linguistic context contract for the MESSINHO scratch model.

The adapter accepts metadata only. It never rewrites or stores the user's source text,
and it never treats heuristic linguistic signals as verified facts.
"""
from __future__ import annotations

import json
from typing import Any

CONTRACT_VERSION = "messinho-linguistic-context-v1"
LANGUAGES = {"de", "en", "fr", "es", "ar", "ar-tn"}
SCRIPTS = {"Latin", "Arabic", "unknown"}
CUE_KEYS = {
    "negation_scope_cues": {"not_necessarily", "not_yet", "not_bad", "not_enough", "not_only"},
    "qualified_evaluation_cues": {"not_necessarily", "not_bad", "not_enough"},
    "uncertainty_cues": {"uncertainty"},
    "contrast_cues": {"contrast"},
}
FOLLOW_UP_SIGNALS = {
    "none", "discourse_connector", "referential_question",
    "short_reply", "pending_question_reply",
}


def _bounded_string(value: Any, allowed: set[str], field: str) -> str:
    if not isinstance(value, str) or value not in allowed:
        raise ValueError(f"invalid {field}")
    return value


def validate_linguistic_context(value: Any) -> dict:
    """Validate and return a detached, allow-listed context object."""
    if not isinstance(value, dict):
        raise ValueError("linguistic context must be an object")
    allowed_top = {"version", "language", "segments", "semantic_cues",
                   "grammar_finding_codes", "dialogue"}
    if set(value) != allowed_top:
        raise ValueError("linguistic context has missing or unknown fields")
    if value["version"] != CONTRACT_VERSION:
        raise ValueError("unsupported linguistic context version")

    language = value["language"]
    if not isinstance(language, dict) or set(language) != {
        "primary_language", "response_language", "confidence", "scripts"
    }:
        raise ValueError("invalid language context shape")
    primary = language["primary_language"]
    response = language["response_language"]
    if primary is not None:
        _bounded_string(primary, LANGUAGES, "primary language")
    if response is not None:
        _bounded_string(response, LANGUAGES, "response language")
    confidence = language["confidence"]
    if not isinstance(confidence, (int, float)) or isinstance(confidence, bool) or not 0 <= confidence <= 1:
        raise ValueError("language confidence must be between 0 and 1")
    scripts = language["scripts"]
    if not isinstance(scripts, list) or len(scripts) > 2:
        raise ValueError("scripts must be a list of at most two values")
    clean_scripts = []
    for script in scripts:
        clean_scripts.append(_bounded_string(script, SCRIPTS, "script"))

    segments = value["segments"]
    if not isinstance(segments, list) or len(segments) > 4:
        raise ValueError("segments must contain at most four items")
    clean_segments = []
    for segment in segments:
        if not isinstance(segment, dict) or set(segment) != {"language", "script", "confidence"}:
            raise ValueError("invalid segment shape")
        lang = segment["language"]
        if lang is not None:
            _bounded_string(lang, LANGUAGES, "segment language")
        script = _bounded_string(segment["script"], SCRIPTS, "segment script")
        score = segment["confidence"]
        if not isinstance(score, (int, float)) or isinstance(score, bool) or not 0 <= score <= 1:
            raise ValueError("segment confidence must be between 0 and 1")
        clean_segments.append({"language": lang, "script": script, "confidence": float(score)})

    cues = value["semantic_cues"]
    if not isinstance(cues, dict) or set(cues) != set(CUE_KEYS):
        raise ValueError("invalid semantic cue shape")
    clean_cues = {}
    for key, allowed in CUE_KEYS.items():
        items = cues[key]
        if not isinstance(items, list) or len(items) > 5:
            raise ValueError(f"{key} must contain at most five cues")
        if any(not isinstance(item, str) or item not in allowed for item in items):
            raise ValueError(f"unsupported cue in {key}")
        clean_cues[key] = list(dict.fromkeys(items))

    findings = value["grammar_finding_codes"]
    if not isinstance(findings, list) or len(findings) > 12:
        raise ValueError("grammar findings must contain at most twelve codes")
    clean_findings = []
    for code in findings:
        if not isinstance(code, str) or not code or len(code) > 80:
            raise ValueError("invalid grammar finding code")
        if not all(ch.isalnum() or ch in "_-" for ch in code):
            raise ValueError("grammar finding codes must be identifiers")
        clean_findings.append(code)

    dialogue = value["dialogue"]
    if not isinstance(dialogue, dict) or set(dialogue) != {
        "follow_up_signal", "assistant_awaiting_answer"
    }:
        raise ValueError("invalid dialogue context shape")
    signal = _bounded_string(dialogue["follow_up_signal"], FOLLOW_UP_SIGNALS, "follow-up signal")
    awaiting = dialogue["assistant_awaiting_answer"]
    if not isinstance(awaiting, bool):
        raise ValueError("assistant_awaiting_answer must be boolean")

    return {
        "version": CONTRACT_VERSION,
        "language": {
            "primary_language": primary,
            "response_language": response,
            "confidence": float(confidence),
            "scripts": clean_scripts,
        },
        "segments": clean_segments,
        "semantic_cues": clean_cues,
        "grammar_finding_codes": list(dict.fromkeys(clean_findings)),
        "dialogue": {
            "follow_up_signal": signal,
            "assistant_awaiting_answer": awaiting,
        },
    }


def format_linguistic_context(value: Any) -> str:
    """Render validated metadata as a compact, deterministic system message."""
    context = validate_linguistic_context(value)
    payload = json.dumps(context, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return (
        "Bounded linguistic metadata (heuristic hints, not verified meaning or facts). "
        "Preserve the user's original wording; do not silently correct or translate it. "
        "Use these hints only when relevant: " + payload
    )
