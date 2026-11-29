"""Shared per-record governance schema for MESSINHO training examples."""
from __future__ import annotations

import re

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
REQUIRED_SOURCE_RECORD_FIELDS = (
    "source_dataset_id",
    "source_record_id",
    "source_uri",
    "source_license_identifiers",
    "source_license_evidence_uri",
    "source_attribution",
    "source_rights_status",
    "source_approved_by",
    "source_approval_reference",
)
ALLOWED_RECORD_FIELDS = frozenset(REQUIRED_RECORD_FIELDS + REQUIRED_SOURCE_RECORD_FIELDS)


def record_metadata_errors(record: dict, *, require_source_metadata: bool = False) -> list[str]:
    """Return stable validation codes; never mutates the input record."""
    errors: list[str] = []
    unexpected = sorted(set(record) - ALLOWED_RECORD_FIELDS)
    errors.extend(f"unsupported_field:{field}" for field in unexpected)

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

    source_metadata_present = any(field in record for field in REQUIRED_SOURCE_RECORD_FIELDS)
    if require_source_metadata or source_metadata_present:
        for field in REQUIRED_SOURCE_RECORD_FIELDS:
            if field not in record:
                errors.append(f"missing_source_field:{field}")
        for field in (
            "source_dataset_id",
            "source_record_id",
            "source_uri",
            "source_license_evidence_uri",
            "source_attribution",
            "source_approved_by",
            "source_approval_reference",
        ):
            value = record.get(field)
            if not isinstance(value, str) or not value.strip():
                errors.append(f"invalid_source_field:{field}")
        identifiers = record.get("source_license_identifiers")
        if (
            not isinstance(identifiers, list)
            or not identifiers
            or any(not isinstance(item, str) or not item.strip() for item in identifiers)
        ):
            errors.append("invalid_source_field:source_license_identifiers")
        if record.get("source_rights_status") != "approved":
            errors.append("source_rights_not_approved")
        else:
            license_parts = [
                part
                for item in (identifiers if isinstance(identifiers, list) else [])
                if isinstance(item, str)
                for part in re.split(r"[^a-z0-9]+", item.casefold())
                if part
            ]
            unclear = {"various", "noassertion", "none", "unknown", "unspecified", "nolicense"}
            if any(part in unclear or part in {"nc", "nd", "noncommercial", "noderivatives"}
                   for part in license_parts):
                errors.append("source_license_not_allowed_for_training")

    return errors
