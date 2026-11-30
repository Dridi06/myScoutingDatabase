"""Governed dataset manifests for MESSINHO model training.

This module validates metadata only. It never downloads, scrapes, or opens datasets.
A dataset is trainable only when its rights status is explicitly approved and
its provenance, license evidence, and content hash are present.
"""
from __future__ import annotations

from dataclasses import MISSING, asdict, dataclass, fields
from enum import Enum
import hashlib
import json
import os
from pathlib import Path
import tempfile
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


def save_manifest(
    manifest: DatasetManifest,
    path: str | Path,
    *,
    overwrite: bool = False,
) -> None:
    """Atomically save a manifest; replacing an existing entry requires opt-in.

    The default is create-only. A same-directory temporary file is flushed and
    fsynced before installation. Explicit overwrite replaces the directory
    entry itself (including a symlink), never follows a symlink to its target.
    """
    manifest.validate_metadata()
    if not isinstance(overwrite, bool):
        raise ValueError("overwrite must be a boolean")
    target = Path(path)
    if not target.parent.is_dir():
        raise FileNotFoundError(f"manifest directory does not exist: {target.parent}")

    data = asdict(manifest)
    data["rights_status"] = manifest.rights_status.value
    data["language_tags"] = list(manifest.language_tags)
    payload = (json.dumps(data, ensure_ascii=False, indent=2) + "\n").encode("utf-8")

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=target.name + ".", suffix=".tmp", dir=str(target.parent)
    )
    temporary = Path(temporary_name)
    try:
        with os.fdopen(descriptor, "wb") as stream:
            stream.write(payload)
            stream.flush()
            os.fsync(stream.fileno())

        if overwrite:
            # os.replace swaps the symlink entry itself; it does not follow it.
            os.replace(temporary, target)
        else:
            # A hard-link install provides atomic no-clobber semantics, including
            # when the destination is a dangling symlink.
            os.link(temporary, target)
            temporary.unlink()

        try:
            directory_fd = os.open(target.parent, os.O_RDONLY)
            try:
                os.fsync(directory_fd)
            finally:
                os.close(directory_fd)
        except OSError:
            # Some filesystems do not support directory fsync. The file itself
            # has already been flushed and atomically installed.
            pass
    except Exception:
        try:
            temporary.unlink(missing_ok=True)
        except OSError:
            pass
        raise


def load_manifest(path: str | Path) -> DatasetManifest:
    data = loads_json_strict(Path(path).read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError("dataset manifest must be a JSON object")

    manifest_fields = {item.name: item for item in fields(DatasetManifest)}
    unknown = sorted(set(data) - set(manifest_fields))
    if unknown:
        raise ValueError("unsupported dataset manifest fields: " + ", ".join(unknown))
    missing = sorted(
        name for name, item in manifest_fields.items()
        if item.default is MISSING and item.default_factory is MISSING and name not in data
    )
    if missing:
        raise ValueError("missing required dataset manifest fields: " + ", ".join(missing))

    if not isinstance(data.get("rights_status"), str):
        raise ValueError("rights_status must be a string")
    if not isinstance(data.get("language_tags"), list):
        raise ValueError("language_tags must be a JSON array")
    try:
        data["rights_status"] = RightsStatus(data["rights_status"])
    except ValueError as exc:
        raise ValueError("rights_status must be a known RightsStatus value") from exc
    data["language_tags"] = tuple(data["language_tags"])
    try:
        manifest = DatasetManifest(**data)
    except TypeError as exc:
        raise ValueError("dataset manifest fields have an invalid shape") from exc
    manifest.validate_metadata()
    return manifest


def assert_unique_dataset_ids(manifests: Iterable[DatasetManifest]) -> None:
    seen: set[str] = set()
    for manifest in manifests:
        manifest.validate_metadata()
        if manifest.dataset_id in seen:
            raise ValueError(f"duplicate dataset_id: {manifest.dataset_id}")
        seen.add(manifest.dataset_id)
