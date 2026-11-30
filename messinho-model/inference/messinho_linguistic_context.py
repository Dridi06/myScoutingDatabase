"""Validated, bounded linguistic context contract for the MESSINHO scratch model.

The adapter accepts metadata only. It never rewrites or stores the user's source text,
and it never treats heuristic linguistic signals as verified facts.
"""
from __future__ import annotations

import json
from typing import Any

CONTRACT_VERSION = "messinho-linguistic-context-v5"
LANGUAGES = {"de", "en", "fr", "es", "ar", "ar-tn"}
SCRIPTS = {"Latin", "Arabic", "unknown"}
CUE_KEYS = {
    "negation_scope_cues": {"not_necessarily", "not_yet", "not_bad", "not_enough", "not_only"},
    "qualified_evaluation_cues": {"not_necessarily", "not_bad", "not_enough"},
    "uncertainty_cues": {"uncertainty"},
    "contrast_cues": {"contrast"},
    "causal_cues": {"causal"},
    "conditional_cues": {"conditional"},
    "comparative_cues": {"comparative"},
    "temporal_cues": {"temporal"},
}
ACTION_MODES = {"answer", "translate", "correct", "explain", "rephrase"}
TARGET_LANGUAGES = LANGUAGES | {None}
SEMANTIC_RELATIONS = {"qualification_candidate", "contrast_candidate", "concept_recurrence_candidate", "causal_candidate", "conditional_candidate", "comparative_candidate", "temporal_candidate"}
SEMANTIC_CONCEPTS = {"player_readiness", "performance_quality", "development", "capability", "availability"}
SENTENCE_STRUCTURE_CODES = {
    "clause_main_or_initial", "clause_subordinate", "clause_coordinate", "clause_unclassified",
    "order_verb_not_detected", "order_verb_detected_subject_uncertain",
    "order_subject_before_verb_candidate", "order_verb_before_subject_candidate",
    "word_insufficient_lexical_evidence", "word_finite_verb_final_candidate",
    "word_subordinate_verb_position_uncertain", "word_subject_verb_order_candidate",
    "word_noncanonical_subject_verb_order_candidate", "word_verb_subject_order_candidate",
}
QUESTION_FORMS = {"none", "direct", "indirect"}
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
                   "grammar_finding_codes", "sentence_structure_codes",
                   "semantic_concept_types", "semantic_relation_types", "action", "dialogue"}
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

    structure_codes = value["sentence_structure_codes"]
    if not isinstance(structure_codes, list) or len(structure_codes) > 24:
        raise ValueError("sentence structure codes must contain at most 24 values")
    if any(not isinstance(code, str) or code not in SENTENCE_STRUCTURE_CODES for code in structure_codes):
        raise ValueError("unsupported sentence structure code")

    concepts = value["semantic_concept_types"]
    if not isinstance(concepts, list) or len(concepts) > 10:
        raise ValueError("semantic concept types must contain at most ten values")
    if any(not isinstance(item, str) or item not in SEMANTIC_CONCEPTS for item in concepts):
        raise ValueError("unsupported semantic concept type")

    relation_types = value["semantic_relation_types"]
    if not isinstance(relation_types, list) or len(relation_types) > 8:
        raise ValueError("semantic relation types must contain at most eight values")
    if any(not isinstance(item, str) or item not in SEMANTIC_RELATIONS for item in relation_types):
        raise ValueError("unsupported semantic relation type")

    action = value["action"]
    if not isinstance(action, dict) or set(action) != {
        "mode", "explicit", "target_language", "requires_clarification"
    }:
        raise ValueError("invalid linguistic action shape")
    mode = _bounded_string(action["mode"], ACTION_MODES, "action mode")
    explicit = action["explicit"]
    clarification = action["requires_clarification"]
    target = action["target_language"]
    if not isinstance(explicit, bool) or not isinstance(clarification, bool):
        raise ValueError("action flags must be boolean")
    if target is not None:
        _bounded_string(target, LANGUAGES, "target language")
    if explicit != (mode != "answer"):
        raise ValueError("explicit action flag does not match action mode")
    if clarification and not (mode == "translate" and target is None):
        raise ValueError("clarification is only valid for translation without a target")
    if mode == "translate" and target is None and not clarification:
        raise ValueError("translation without a target requires clarification")

    dialogue = value["dialogue"]
    if not isinstance(dialogue, dict) or set(dialogue) != {
        "follow_up_signal", "assistant_awaiting_answer", "question_form"
    }:
        raise ValueError("invalid dialogue context shape")
    signal = _bounded_string(dialogue["follow_up_signal"], FOLLOW_UP_SIGNALS, "follow-up signal")
    awaiting = dialogue["assistant_awaiting_answer"]
    question_form = _bounded_string(dialogue["question_form"], QUESTION_FORMS, "question form")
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
        "sentence_structure_codes": list(dict.fromkeys(structure_codes)),
        "semantic_concept_types": list(dict.fromkeys(concepts)),
        "semantic_relation_types": list(dict.fromkeys(relation_types)),
        "action": {
            "mode": mode, "explicit": explicit,
            "target_language": target, "requires_clarification": clarification,
        },
        "dialogue": {
            "follow_up_signal": signal,
            "assistant_awaiting_answer": awaiting,
            "question_form": question_form,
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
