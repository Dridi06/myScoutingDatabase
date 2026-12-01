"""Shared per-record governance schema for MESSINHO training examples."""
from __future__ import annotations

import json
import re


def loads_json_strict(payload: str):
    """Parse JSON while rejecting duplicate object keys at every nesting level."""
    def reject_duplicate_keys(pairs):
        result = {}
        for key, value in pairs:
            if key in result:
                raise ValueError(f"duplicate JSON key: {key}")
            result[key] = value
        return result

    return json.loads(payload, object_pairs_hook=reject_duplicate_keys)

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
    "language_review_status",
    "language_reviewed_by",
    "language_review_reference",
    "privacy_review_status",
    "privacy_reviewed_by",
    "privacy_review_reference",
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
OPTIONAL_REVIEW_FIELDS = (
    "reviewed_at", "review_result", "review_notes",
    "language_reviewed_at", "language_review_result", "language_review_notes",
    "privacy_reviewed_at", "privacy_review_result", "privacy_review_notes",
    "source_rights_reviewed_at", "source_rights_review_result", "source_rights_review_notes",
)
ALLOWED_RECORD_FIELDS = frozenset(
    REQUIRED_RECORD_FIELDS + REQUIRED_SOURCE_RECORD_FIELDS + OPTIONAL_REVIEW_FIELDS
)

# Deliberately narrow training-data allowlist. Share-alike, non-commercial,
# no-derivatives, software-only, unknown and custom licenses stay blocked until
# a separate legal review explicitly expands this policy.
ALLOWED_SOURCE_LICENSE_IDENTIFIERS = frozenset({
    "CC0-1.0",
    "CC-BY-4.0",
    "ODC-BY-1.0",
    "PDDL-1.0",
})
SPDX_LICENSE_URL = re.compile(
    r"https://spdx\.org/licenses/([A-Za-z0-9.+-]+)\.html"
)


def normalize_source_license_identifier(value: object) -> str | None:
    if not isinstance(value, str) or value != value.strip():
        return None
    if value in ALLOWED_SOURCE_LICENSE_IDENTIFIERS:
        return value
    match = SPDX_LICENSE_URL.fullmatch(value)
    if not match:
        return None
    identifier = match.group(1)
    return identifier if identifier in ALLOWED_SOURCE_LICENSE_IDENTIFIERS else None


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
    if record.get("language_review_status") != "approved":
        errors.append("language_review_not_approved")
    if record.get("privacy_review_status") != "cleared":
        errors.append("privacy_review_not_cleared")
    for field in (
        "reviewed_by", "review_reference",
        "language_reviewed_by", "language_review_reference",
        "privacy_reviewed_by", "privacy_review_reference",
    ):
        value = record.get(field)
        if not isinstance(value, str) or not value.strip():
            errors.append(f"invalid_field:{field}")

    for field in OPTIONAL_REVIEW_FIELDS:
        if field in record and not isinstance(record[field], str):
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
            # Fail closed: only explicitly reviewed, data-oriented SPDX licenses
            # are accepted. A plausible-looking or unknown identifier is not enough.
            normalized_identifiers = [
                normalize_source_license_identifier(item)
                for item in identifiers
            ] if isinstance(identifiers, list) else []
            if (
                not isinstance(identifiers, list)
                or len(identifiers) != 1
                or len(normalized_identifiers) != 1
                or normalized_identifiers[0] is None
            ):
                errors.append("source_license_not_allowed_for_training")

    return errors
