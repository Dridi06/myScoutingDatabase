"""Shared per-record governance schema for MESSINHO training examples."""
from __future__ import annotations

LANGUAGE_PROFILES = ("de", "en", "fr", "es", "ar", "ar-tn")
TASK_CATEGORIES = (
    "smalltalk",
    "dialogue_context",
    "reasoning_math",
    "translation_explanation",
    "uncertainty_safety",
    "football_scouting",
)
REQUIRED_RECORD_FIELDS = (
    "text",
    "language_profile",
    "task_category",
    "review_status",
    "reviewed_by",
    "review_reference",
)
ALLOWED_RECORD_FIELDS = frozenset(REQUIRED_RECORD_FIELDS)


def record_metadata_errors(record: dict) -> list[str]:
    """Return stable validation codes; never mutates the input record."""
    errors: list[str] = []
    for field in REQUIRED_RECORD_FIELDS:
        if field not in record:
            errors.append(f"missing_field:{field}")
    if not isinstance(record.get("text"), str) or not record.get("text", "").strip():
        errors.append("invalid_field:text")
    language = record.get("language_profile")
    if language not in LANGUAGE_PROFILES:
        errors.append("invalid_field:language_profile")
    category = record.get("task_category")
    if category not in TASK_CATEGORIES:
        errors.append("invalid_field:task_category")
    if record.get("review_status") != "approved":
        errors.append("review_not_approved")
    for field in ("reviewed_by", "review_reference"):
        value = record.get(field)
        if not isinstance(value, str) or not value.strip():
            errors.append(f"invalid_field:{field}")
    return errors
