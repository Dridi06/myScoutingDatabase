"""Governed dataset manifests for MESSINHO model training.

This module validates metadata only. It never downloads, scrapes, or opens datasets.
A dataset is trainable only when its rights status is explicitly approved and
its provenance, license evidence, and content hash are present.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass
from enum import Enum
import hashlib
import json
from pathlib import Path
from typing import Iterable

from messinho_dataset_schema import LANGUAGE_PROFILES, loads_json_strict


class RightsStatus(str, Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"


@dataclass(frozen=True)
class DatasetManifest:
    dataset_id: str
    version: str
    description: str
    source_name: str
    source_uri: str
    provenance: str
    license_name: str
    license_evidence_uri: str
    rights_status: RightsStatus
    content_sha256: str
    record_count: int
    language_tags: tuple[str, ...]
    contains_personal_data: bool = False
    approved_by: str = ""
    approval_reference: str = ""
    record_level_rights_required: bool = False

    def validate_metadata(self) -> None:
        required = {
            "dataset_id": self.dataset_id,
            "version": self.version,
            "description": self.description,
            "source_name": self.source_name,
            "source_uri": self.source_uri,
            "provenance": self.provenance,
            "license_name": self.license_name,
            "license_evidence_uri": self.license_evidence_uri,
            "content_sha256": self.content_sha256,
        }
        invalid = [
            key for key, value in required.items()
            if not isinstance(value, str) or not value.strip()
        ]
        if invalid:
            raise ValueError("missing or invalid required metadata: " + ", ".join(invalid))
        if not isinstance(self.rights_status, RightsStatus):
            raise ValueError("rights_status must be a known RightsStatus value")
        if (
            len(self.content_sha256) != 64
            or any(character not in "0123456789abcdef" for character in self.content_sha256)
        ):
            raise ValueError("content_sha256 must be a canonical lowercase SHA-256 hex digest")
        if type(self.record_count) is not int or self.record_count < 0:
            raise ValueError("record_count must be a non-negative integer")
        if not isinstance(self.contains_personal_data, bool):
            raise ValueError("contains_personal_data must be a boolean")
        if not isinstance(self.record_level_rights_required, bool):
            raise ValueError("record_level_rights_required must be a boolean")
        if (
            not isinstance(self.language_tags, tuple)
            or not self.language_tags
            or any(
                not isinstance(language, str) or language not in LANGUAGE_PROFILES
                for language in self.language_tags
            )
        ):
            raise ValueError("language_tags must be a non-empty tuple of supported language profiles")
        if len(set(self.language_tags)) != len(self.language_tags):
            raise ValueError("language_tags cannot contain duplicates")
        if not isinstance(self.approved_by, str) or not isinstance(self.approval_reference, str):
            raise ValueError("approval evidence fields must be strings")
        if self.rights_status == RightsStatus.APPROVED:
            if not self.approved_by.strip() or not self.approval_reference.strip():
                raise ValueError("approved datasets require approver and approval reference")
        if self.contains_personal_data and self.rights_status == RightsStatus.APPROVED:
            raise ValueError("personal-data datasets require a separate privacy/legal gate")

    def assert_trainable(self) -> None:
        self.validate_metadata()
        if self.rights_status != RightsStatus.APPROVED:
            raise PermissionError("dataset is not approved for model training")
        if self.contains_personal_data:
            raise PermissionError("personal-data dataset is blocked pending separate review")


def sha256_file(path: str | Path) -> str:
    digest = hashlib.sha256()
    with Path(path).open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def save_manifest(manifest: DatasetManifest, path: str | Path) -> None:
    manifest.validate_metadata()
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    data = asdict(manifest)
    data["rights_status"] = manifest.rights_status.value
    data["language_tags"] = list(manifest.language_tags)
    target.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n",
                      encoding="utf-8")


def load_manifest(path: str | Path) -> DatasetManifest:
    data = loads_json_strict(Path(path).read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError("dataset manifest must be a JSON object")
    data["rights_status"] = RightsStatus(data["rights_status"])
    data["language_tags"] = tuple(data["language_tags"])
    manifest = DatasetManifest(**data)
    manifest.validate_metadata()
    return manifest


def assert_unique_dataset_ids(manifests: Iterable[DatasetManifest]) -> None:
    seen: set[str] = set()
    for manifest in manifests:
        manifest.validate_metadata()
        if manifest.dataset_id in seen:
            raise ValueError(f"duplicate dataset_id: {manifest.dataset_id}")
        seen.add(manifest.dataset_id)
