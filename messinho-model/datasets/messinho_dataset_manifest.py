"""Governed dataset manifests and safe local snapshots for MESSINHO training.

This module never downloads or scrapes data. It validates manifests and can
snapshot caller-supplied local files so hashes and parsed bytes remain identical.
A dataset is trainable only when its rights status is explicitly approved and
its provenance, license evidence, and content hash are present.
"""
from __future__ import annotations

from contextlib import contextmanager
from dataclasses import MISSING, asdict, dataclass, fields
from enum import Enum
import errno
import hashlib
import io
import json
import os
from pathlib import Path
import stat
import tempfile
from typing import BinaryIO, Iterable, Iterator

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


MAX_MANIFEST_BYTES = 1024 * 1024
MAX_DATASET_SNAPSHOT_BYTES = 1024 * 1024 * 1024
SNAPSHOT_MEMORY_LIMIT = 16 * 1024 * 1024


class _ReadOnlySnapshot(io.BufferedIOBase):
    """Read-only file-like view over a spooled snapshot."""

    def __init__(self, stream: BinaryIO) -> None:
        super().__init__()
        self._stream = stream

    def readable(self) -> bool:
        return not self.closed

    def writable(self) -> bool:
        return False

    def seekable(self) -> bool:
        return not self.closed

    def read(self, size: int = -1) -> bytes:
        self._checkClosed()
        return self._stream.read(size)

    def read1(self, size: int = -1) -> bytes:
        return self.read(size)

    def readinto(self, buffer) -> int:
        self._checkClosed()
        data = self._stream.read(len(buffer))
        buffer[:len(data)] = data
        return len(data)

    def seek(self, offset: int, whence: int = io.SEEK_SET) -> int:
        self._checkClosed()
        return self._stream.seek(offset, whence)

    def tell(self) -> int:
        self._checkClosed()
        return self._stream.tell()

    def fileno(self) -> int:
        self._checkClosed()
        return self._stream.fileno()

    def close(self) -> None:
        if not self.closed:
            try:
                self._stream.close()
            finally:
                super().close()


def _stat_signature(info: os.stat_result) -> tuple[int, int, int, int, int]:
    return (
        info.st_dev,
        info.st_ino,
        info.st_size,
        info.st_mtime_ns,
        info.st_ctime_ns,
    )


@contextmanager
def open_file_snapshot(
    path: str | Path,
    *,
    max_bytes: int,
    description: str = "file",
) -> Iterator[tuple[BinaryIO, str, int]]:
    """Yield an immutable read snapshot and its digest from one verified file open.

    The final path component must be a regular, non-symlink file. The bytes are
    copied once into a bounded spooled temporary file while hashing; callers
    must parse that snapshot rather than reopening the original path. This
    binds the content hash and the bytes consumed by a training/audit pipeline.
    """
    if type(max_bytes) is not int or max_bytes < 1:
        raise ValueError("max_bytes must be a positive integer")

    target = Path(path)
    before = target.lstat()
    if not stat.S_ISREG(before.st_mode):
        raise ValueError(f"{description} must be a regular non-symlink file")

    flags = os.O_RDONLY
    if hasattr(os, "O_CLOEXEC"):
        flags |= os.O_CLOEXEC
    if hasattr(os, "O_NOFOLLOW"):
        flags |= os.O_NOFOLLOW
    try:
        descriptor = os.open(target, flags)
    except OSError as exc:
        if exc.errno == errno.ELOOP:
            raise ValueError(f"{description} must not be a symlink") from exc
        raise

    try:
        opened = os.fstat(descriptor)
        if not stat.S_ISREG(opened.st_mode):
            raise ValueError(f"{description} must be a regular non-symlink file")
        if (opened.st_dev, opened.st_ino) != (before.st_dev, before.st_ino):
            raise ValueError(f"{description} changed while being opened")
        if opened.st_size > max_bytes:
            raise ValueError(f"{description} exceeds the {max_bytes}-byte limit")

        snapshot = tempfile.SpooledTemporaryFile(
            max_size=SNAPSHOT_MEMORY_LIMIT, mode="w+b"
        )
        try:
            digest = hashlib.sha256()
            total = 0
            source = os.fdopen(descriptor, "rb")
            descriptor = -1
            with source:
                while True:
                    chunk = source.read(1024 * 1024)
                    if not chunk:
                        break
                    total += len(chunk)
                    if total > max_bytes:
                        raise ValueError(
                            f"{description} exceeds the {max_bytes}-byte limit"
                        )
                    snapshot.write(chunk)
                    digest.update(chunk)

                after = os.fstat(source.fileno())
                if _stat_signature(opened) != _stat_signature(after):
                    raise ValueError(f"{description} changed while being read")
                if total != opened.st_size:
                    raise ValueError(f"{description} size changed while being read")

            snapshot.seek(0)
            reader = _ReadOnlySnapshot(snapshot)
            try:
                yield reader, digest.hexdigest(), total
            finally:
                reader.close()
                snapshot.close()
        finally:
            if not snapshot.closed:
                snapshot.close()
    finally:
        if descriptor >= 0:
            os.close(descriptor)


def sha256_file(path: str | Path) -> str:
    with open_file_snapshot(
        path,
        max_bytes=MAX_DATASET_SNAPSHOT_BYTES,
        description="file",
    ) as (_snapshot, digest, _size):
        return digest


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
    target.parent.mkdir(parents=True, exist_ok=True)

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
    with open_file_snapshot(
        path,
        max_bytes=MAX_MANIFEST_BYTES,
        description="dataset manifest",
    ) as (snapshot, _digest, _size):
        payload = snapshot.read().decode("utf-8", errors="strict")
    data = loads_json_strict(payload)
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
