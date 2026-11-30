import hashlib
import io
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import messinho_dataset_manifest

from messinho_dataset_manifest import (
    MAX_MANIFEST_BYTES,
    DatasetManifest,
    RightsStatus,
    assert_unique_dataset_ids,
    load_manifest,
    open_file_snapshot,
    save_manifest,
    sha256_file,
)


def sample(status=RightsStatus.PENDING, **overrides):
    values = dict(dataset_id="synthetic-demo", version="1.0.0",
        description="Synthetic test-only data", source_name="unit-test generator",
        source_uri="internal://synthetic", provenance="Generated deterministically for tests",
        license_name="Synthetic test fixture", license_evidence_uri="internal://fixture-rights",
        rights_status=status, content_sha256="a" * 64, record_count=3,
        language_tags=("de",), contains_personal_data=False,
        approved_by="reviewer" if status == RightsStatus.APPROVED else "",
        approval_reference="LEGAL-TEST-001" if status == RightsStatus.APPROVED else "")
    values.update(overrides)
    return DatasetManifest(**values)


class DatasetManifestTests(unittest.TestCase):
    def test_pending_manifest_is_not_trainable(self):
        manifest = sample()
        manifest.validate_metadata()
        with self.assertRaises(PermissionError):
            manifest.assert_trainable()

    def test_approved_manifest_requires_approval_evidence(self):
        with self.assertRaises(ValueError):
            sample(RightsStatus.APPROVED, approved_by="", approval_reference="").validate_metadata()

    def test_explicit_approval_allows_non_personal_fixture(self):
        sample(RightsStatus.APPROVED).assert_trainable()

    def test_personal_data_is_blocked_even_if_approved(self):
        manifest = sample(RightsStatus.APPROVED, contains_personal_data=True)
        with self.assertRaises(ValueError):
            manifest.validate_metadata()

    def test_hash_and_required_metadata_validation(self):
        with self.assertRaises(ValueError):
            sample(content_sha256="not-a-hash").validate_metadata()
        with self.assertRaises(ValueError):
            sample(source_uri="").validate_metadata()

    def test_save_load_roundtrip_and_unique_ids(self):
        a = sample()
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "manifest.json"
            save_manifest(a, path)
            restored = load_manifest(path)
            self.assertEqual(restored, a)
        with self.assertRaises(ValueError):
            assert_unique_dataset_ids([a, a])

    def test_file_sha256(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "payload.txt"
            path.write_text("synthetic", encoding="utf-8")
            self.assertEqual(len(sha256_file(path)), 64)


    def test_authored_synthetic_dialogue_candidate_matches_its_pending_manifest(self):
        root = Path(__file__).resolve().parent
        dataset_path = root / "synthetic_dialogue_v0_1.jsonl"
        manifest_path = root / "synthetic_dialogue_v0_1.manifest.json"
        manifest = load_manifest(manifest_path)
        self.assertEqual(manifest.rights_status, RightsStatus.PENDING)
        self.assertEqual(manifest.content_sha256, sha256_file(dataset_path))
        self.assertEqual(manifest.record_count, len(dataset_path.read_text(encoding="utf-8").splitlines()))
        self.assertFalse(manifest.contains_personal_data)
        with self.assertRaises(PermissionError):
            manifest.assert_trainable()


    def test_record_level_rights_flag_must_be_boolean(self):
        with self.assertRaises(ValueError):
            sample(record_level_rights_required="yes").validate_metadata()

    def test_save_load_roundtrip_preserves_record_level_rights_flag(self):
        manifest = sample(record_level_rights_required=True)
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "manifest.json"
            save_manifest(manifest, path)
            restored = load_manifest(path)
            self.assertEqual(restored.record_level_rights_required, True)
            self.assertEqual(restored, manifest)


    def test_load_manifest_rejects_duplicate_json_keys(self):
        manifest = sample()
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "manifest.json"
            save_manifest(manifest, path)
            raw = path.read_text(encoding="utf-8")
            raw = raw.replace(
                '"dataset_id": "synthetic-demo"',
                '"dataset_id": "forged", "dataset_id": "synthetic-demo"',
                1,
            )
            path.write_text(raw, encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "duplicate JSON key: dataset_id"):
                load_manifest(path)


    def test_record_count_requires_a_non_boolean_integer(self):
        for value in (True, 3.0, "3"):
            with self.subTest(value=value):
                with self.assertRaisesRegex(ValueError, "record_count"):
                    sample(record_count=value).validate_metadata()

    def test_language_tags_must_be_supported_and_unique(self):
        for value in (("de", "de"), ("de", "unknown"), "de"):
            with self.subTest(value=value):
                with self.assertRaisesRegex(ValueError, "language_tags"):
                    sample(language_tags=value).validate_metadata()

    def test_required_metadata_and_approval_evidence_are_type_checked(self):
        with self.assertRaisesRegex(ValueError, "source_uri"):
            sample(source_uri=["not-a-string"]).validate_metadata()
        with self.assertRaisesRegex(ValueError, "approval evidence"):
            sample(RightsStatus.APPROVED, approved_by=["reviewer"]).validate_metadata()



    def test_save_manifest_creates_missing_parent_directories(self):
        manifest = sample()
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "nested" / "manifests" / "manifest.json"
            save_manifest(manifest, path)
            self.assertEqual(load_manifest(path), manifest)

    def test_save_manifest_is_create_only_by_default(self):
        manifest = sample()
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "manifest.json"
            path.write_text("keep-existing", encoding="utf-8")
            with self.assertRaises(FileExistsError):
                save_manifest(manifest, path)
            self.assertEqual(path.read_text(encoding="utf-8"), "keep-existing")

    def test_save_manifest_explicit_overwrite_replaces_symlink_not_target(self):
        manifest = sample()
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            protected_target = root / "protected.json"
            protected_target.write_text("do-not-change", encoding="utf-8")
            destination = root / "manifest.json"
            destination.symlink_to(protected_target)
            save_manifest(manifest, destination, overwrite=True)
            self.assertFalse(destination.is_symlink())
            self.assertEqual(load_manifest(destination), manifest)
            self.assertEqual(protected_target.read_text(encoding="utf-8"), "do-not-change")

    def test_save_manifest_no_clobber_rejects_dangling_symlink(self):
        manifest = sample()
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            destination = root / "manifest.json"
            destination.symlink_to(root / "missing-target.json")
            with self.assertRaises(FileExistsError):
                save_manifest(manifest, destination)
            self.assertTrue(destination.is_symlink())

    def test_load_manifest_rejects_missing_and_unknown_fields_as_value_errors(self):
        manifest = sample()
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "manifest.json"
            payload = json.loads(json.dumps({
                **manifest.__dict__,
                "rights_status": manifest.rights_status.value,
                "language_tags": list(manifest.language_tags),
            }))
            payload.pop("dataset_id")
            path.write_text(json.dumps(payload), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "missing required"):
                load_manifest(path)
            payload["dataset_id"] = manifest.dataset_id
            payload["unreviewed_extra"] = "must-not-be-ignored"
            path.write_text(json.dumps(payload), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "unsupported dataset manifest fields"):
                load_manifest(path)


    def test_load_manifest_rejects_symlink_and_non_regular_paths(self):
        manifest = sample()
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            target = root / "target.json"
            save_manifest(manifest, target)
            link = root / "linked.json"
            link.symlink_to(target)
            with self.assertRaisesRegex(ValueError, "regular non-symlink"):
                load_manifest(link)
            with self.assertRaisesRegex(ValueError, "regular non-symlink"):
                load_manifest(root)

    def test_load_manifest_enforces_a_bounded_file_size(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "oversized.json"
            path.write_bytes(b" " * (MAX_MANIFEST_BYTES + 1))
            with self.assertRaisesRegex(ValueError, "exceeds the"):
                load_manifest(path)

    def test_snapshot_bytes_and_digest_remain_bound_after_path_replacement(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            path = root / "dataset.jsonl"
            original = b'{"text":"approved snapshot"}\\n'
            path.write_bytes(original)
            with open_file_snapshot(
                path, max_bytes=1024, description="test dataset"
            ) as (snapshot, digest, size):
                replacement = root / "replacement.jsonl"
                replacement.write_bytes(b'{"text":"unapproved replacement"}\\n')
                os.replace(replacement, path)
                self.assertEqual(snapshot.read(), original)
                self.assertEqual(digest, hashlib.sha256(original).hexdigest())
                self.assertEqual(size, len(original))
            self.assertNotEqual(path.read_bytes(), original)

    def test_snapshot_rejects_symlink_and_oversized_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            target = root / "target.bin"
            target.write_bytes(b"safe")
            link = root / "link.bin"
            link.symlink_to(target)
            with self.assertRaisesRegex(ValueError, "regular non-symlink"):
                with open_file_snapshot(link, max_bytes=16):
                    pass
            with self.assertRaisesRegex(ValueError, "exceeds the"):
                with open_file_snapshot(target, max_bytes=2):
                    pass


    def test_snapshot_rejects_in_place_mutation_during_copy(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "dataset.jsonl"
            path.write_bytes(b"approved")
            original_fdopen = os.fdopen

            class MutatingReader:
                def __init__(self, stream):
                    self.stream = stream
                    self.mutated = False

                def __enter__(self):
                    return self

                def __exit__(self, exc_type, exc_value, traceback):
                    return self.stream.__exit__(exc_type, exc_value, traceback)

                def read(self, size=-1):
                    chunk = self.stream.read(size)
                    if not self.mutated:
                        path.write_bytes(b"tampered-content")
                        self.mutated = True
                    return chunk

                def fileno(self):
                    return self.stream.fileno()

            def wrapped_fdopen(descriptor, mode):
                return MutatingReader(original_fdopen(descriptor, mode))

            with mock.patch.object(
                messinho_dataset_manifest.os,
                "fdopen",
                side_effect=wrapped_fdopen,
            ):
                with self.assertRaisesRegex(ValueError, "changed while being read"):
                    with open_file_snapshot(
                        path, max_bytes=1024, description="test dataset"
                    ):
                        self.fail("A mutated source file must not yield a snapshot")


    def test_snapshot_is_read_only(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "dataset.jsonl"
            original = b'{"text":"approved"}\\n'
            path.write_bytes(original)
            with open_file_snapshot(
                path, max_bytes=1024, description="test dataset"
            ) as (snapshot, digest, size):
                with self.assertRaises(io.UnsupportedOperation):
                    snapshot.write(b'{"text":"tampered"}\\n')
                self.assertEqual(snapshot.read(), original)
                self.assertEqual(digest, hashlib.sha256(original).hexdigest())
                self.assertEqual(size, len(original))


if __name__ == "__main__":
    unittest.main()
