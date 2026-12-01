import hashlib
import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import messinho_corpus_readiness
from messinho_corpus_readiness import audit, load_records
from messinho_dataset_schema import LANGUAGE_PROFILES, TASK_CATEGORIES


class CorpusReadinessTests(unittest.TestCase):
    def write_fixture(
        self, root: Path, status="approved", languages=None, personal=False,
        record_level_rights_required=False, source_metadata=False,
        source_rights_status="approved",
    ):
        dataset = root / "data.jsonl"
        payload = []
        index = 0
        for language in LANGUAGE_PROFILES:
            for category in TASK_CATEGORIES:
                row = {
                    "text": (
                        f"TASK: {category}.fixture\n<|system|>Test instruction\n"
                        f"<|user|>Question {index}?\n<|assistant|>Answer {index}."
                    ),
                    "language_profile": language,
                    "task_category": category,
                    "review_status": "approved",
                    "reviewed_by": f"reviewer-{language}",
                    "review_reference": f"REVIEW-{index:03d}",
                    "language_review_status": "approved",
                    "language_reviewed_by": f"native-reviewer-{language}",
                    "language_review_reference": f"LANG-{index:03d}",
                    "privacy_review_status": "cleared",
                    "privacy_reviewed_by": "privacy-reviewer",
                    "privacy_review_reference": f"PRIVACY-{index:03d}",
                }
                if source_metadata:
                    row.update({
                        "source_dataset_id": "fixture-source",
                        "source_record_id": f"fixture-record-{index:03d}",
                        "source_uri": f"https://example.invalid/source/{index}",
                        "source_license_identifiers": ["CC0-1.0"],
                        "source_license_evidence_uri": "https://example.invalid/license",
                        "source_attribution": "Synthetic fixture source attribution",
                        "source_rights_status": source_rights_status,
                        "source_approved_by": "source-reviewer" if source_rights_status == "approved" else "",
                        "source_approval_reference": "SOURCE-REVIEW-001" if source_rights_status == "approved" else "",
                    })
                payload.append(row)
                index += 1
        dataset.write_text("".join(json.dumps(row, ensure_ascii=False) + "\n" for row in payload),
                           encoding="utf-8")
        manifest = {
            "dataset_id": "fixture", "version": "1.0", "source_name": "authored",
            "source_uri": "internal://fixture", "provenance": "Original synthetic fixture",
            "license_name": "Project-authored", "license_evidence_uri": "internal://approval",
            "rights_status": status, "content_sha256": hashlib.sha256(dataset.read_bytes()).hexdigest(),
            "record_count": len(payload), "language_tags": languages or list(LANGUAGE_PROFILES),
            "contains_personal_data": personal, "approved_by": "reviewer",
            "approval_reference": "REVIEW-001",
            "record_level_rights_required": record_level_rights_required,
        }
        manifest_path = root / "manifest.json"
        manifest_path.write_text(json.dumps(manifest), encoding="utf-8")
        return dataset, manifest_path

    def test_complete_approved_fixture_passes_configurable_small_gate(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, manifest = self.write_fixture(Path(tmp))
            result = audit(dataset, manifest, min_tokens=1)
            self.assertTrue(result["trainable"])
            self.assertEqual(result["record_count"], 36)
            self.assertEqual(len(result["observed_language_counts"]), 6)
            self.assertEqual(len(result["observed_task_category_counts"]), 6)
            self.assertEqual(len(result["observed_language_task_counts"]), 36)
            self.assertEqual(result["missing_language_task_pairs"], [])
            self.assertEqual(sum(result["approximate_whitespace_tokens_by_language"].values()),
                             result["approximate_whitespace_tokens"])
            self.assertEqual(sum(result["approximate_whitespace_tokens_by_task_category"].values()),
                             result["approximate_whitespace_tokens"])
            self.assertEqual(sum(result["approximate_whitespace_tokens_by_language_task"].values()),
                             result["approximate_whitespace_tokens"])
            self.assertEqual(len(result["approximate_whitespace_tokens_by_language_task"]), 36)

    def test_missing_language_task_pair_is_blocked(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, manifest = self.write_fixture(Path(tmp))
            rows = [json.loads(line) for line in dataset.read_text(encoding="utf-8").splitlines()]
            rows = [row for row in rows if not (
                row["language_profile"] == "de" and row["task_category"] == "smalltalk"
            )]
            dataset.write_text("".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows),
                               encoding="utf-8")
            data = json.loads(manifest.read_text(encoding="utf-8"))
            data["record_count"] = len(rows)
            data["content_sha256"] = hashlib.sha256(dataset.read_bytes()).hexdigest()
            manifest.write_text(json.dumps(data), encoding="utf-8")
            result = audit(dataset, manifest, min_tokens=1)
            self.assertIn("missing_language_task_pairs:de:smalltalk",
                          result["blocking_reasons"])

    def test_task_label_must_match_record_task_category(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, manifest = self.write_fixture(Path(tmp))
            rows = [json.loads(line) for line in dataset.read_text(encoding="utf-8").splitlines()]
            rows[0]["text"] = rows[0]["text"].replace(
                "TASK: smalltalk.fixture", "TASK: reasoning_math.fixture"
            )
            dataset.write_text("".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows),
                               encoding="utf-8")
            data = json.loads(manifest.read_text(encoding="utf-8"))
            data["content_sha256"] = hashlib.sha256(dataset.read_bytes()).hexdigest()
            manifest.write_text(json.dumps(data), encoding="utf-8")
            result = audit(dataset, manifest, min_tokens=1)
            self.assertIn("record_validation:task_label_category_mismatch:1",
                          result["blocking_reasons"])

    def test_pending_manifest_is_blocked(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, manifest = self.write_fixture(Path(tmp), status="pending")
            result = audit(dataset, manifest, min_tokens=1)
            self.assertFalse(result["trainable"])
            self.assertIn("rights_status:pending", result["blocking_reasons"])

    def test_missing_declared_language_profiles_are_blocked(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, manifest = self.write_fixture(Path(tmp), languages=["de", "en"])
            result = audit(dataset, manifest, min_tokens=1)
            self.assertIn("missing_language_profiles:ar,ar-tn,es,fr", result["blocking_reasons"])

    def test_missing_observed_language_profile_is_blocked_even_if_manifest_declares_it(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, manifest = self.write_fixture(Path(tmp))
            rows = [json.loads(line) for line in dataset.read_text(encoding="utf-8").splitlines()]
            rows = [row for row in rows if row["language_profile"] != "es"]
            dataset.write_text("".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows),
                               encoding="utf-8")
            data = json.loads(manifest.read_text(encoding="utf-8"))
            data["record_count"] = len(rows)
            data["content_sha256"] = hashlib.sha256(dataset.read_bytes()).hexdigest()
            manifest.write_text(json.dumps(data), encoding="utf-8")
            result = audit(dataset, manifest, min_tokens=1)
            self.assertIn("missing_observed_language_profiles:es", result["blocking_reasons"])

    def test_unreviewed_record_is_blocked(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, manifest = self.write_fixture(Path(tmp))
            rows = [json.loads(line) for line in dataset.read_text(encoding="utf-8").splitlines()]
            rows[0]["review_status"] = "pending_review"
            dataset.write_text("".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows),
                               encoding="utf-8")
            data = json.loads(manifest.read_text(encoding="utf-8"))
            data["content_sha256"] = hashlib.sha256(dataset.read_bytes()).hexdigest()
            manifest.write_text(json.dumps(data), encoding="utf-8")
            result = audit(dataset, manifest, min_tokens=1)
            self.assertIn("record_validation:review_not_approved:1", result["blocking_reasons"])

    def test_missing_record_metadata_is_blocked(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, manifest = self.write_fixture(Path(tmp))
            rows = [json.loads(line) for line in dataset.read_text(encoding="utf-8").splitlines()]
            del rows[0]["language_profile"]
            dataset.write_text("".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows),
                               encoding="utf-8")
            data = json.loads(manifest.read_text(encoding="utf-8"))
            data["content_sha256"] = hashlib.sha256(dataset.read_bytes()).hexdigest()
            manifest.write_text(json.dumps(data), encoding="utf-8")
            result = audit(dataset, manifest, min_tokens=1)
            self.assertIn("record_validation:missing_field:language_profile:1",
                          result["blocking_reasons"])

    def test_personal_data_is_blocked(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, manifest = self.write_fixture(Path(tmp), personal=True)
            result = audit(dataset, manifest, min_tokens=1)
            self.assertIn("personal_data_not_cleared", result["blocking_reasons"])

    def test_hash_tampering_is_detected(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, manifest = self.write_fixture(Path(tmp))
            dataset.write_text(dataset.read_text(encoding="utf-8") + "\n", encoding="utf-8")
            result = audit(dataset, manifest, min_tokens=1)
            self.assertIn("content_sha256_mismatch", result["blocking_reasons"])

    def test_small_corpus_is_not_trainable(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, manifest = self.write_fixture(Path(tmp))
            result = audit(dataset, manifest, min_tokens=1000)
            self.assertTrue(any(item.startswith("below_minimum_tokens:") for item in result["blocking_reasons"]))



    def test_legacy_dialogue_review_queue_has_proposed_metadata_but_remains_blocked(self):
        datasets = Path(__file__).parent
        dataset = datasets / "legacy_dialogue_review_queue_v0_1.jsonl"
        manifest = datasets / "legacy_dialogue_review_queue_v0_1.manifest.json"
        result = audit(dataset, manifest, min_tokens=1)
        self.assertFalse(result["trainable"])
        self.assertEqual(result["record_count"], 17)
        self.assertEqual(result["record_validation_errors"], {
            "invalid_field:language_review_reference": 17,
            "invalid_field:language_reviewed_by": 17,
            "invalid_field:privacy_review_reference": 17,
            "invalid_field:privacy_reviewed_by": 17,
            "invalid_field:review_reference": 17,
            "invalid_field:reviewed_by": 17,
            "language_review_not_approved": 17,
            "missing_field:language_review_reference": 17,
            "missing_field:language_review_status": 17,
            "missing_field:language_reviewed_by": 17,
            "missing_field:privacy_review_reference": 17,
            "missing_field:privacy_review_status": 17,
            "missing_field:privacy_reviewed_by": 17,
            "privacy_review_not_cleared": 17,
            "review_not_approved": 17,
        })
        self.assertEqual(result["observed_language_counts"], {
            "ar": 1, "ar-tn": 1, "de": 14, "en": 1
        })
        self.assertEqual(result["observed_task_category_counts"], {
            "dialogue_context": 4,
            "football_scouting": 2,
            "reasoning_math": 2,
            "smalltalk": 6,
            "translation_explanation": 2,
            "uncertainty_safety": 1,
        })
        self.assertIn("rights_status:pending", result["blocking_reasons"])
        self.assertIn("missing_observed_language_profiles:es,fr", result["blocking_reasons"])
        self.assertFalse(any(
            reason in {
                "record_validation:missing_field:language_profile:17",
                "record_validation:missing_field:task_category:17",
                "record_validation:invalid_field:language_profile:17",
                "record_validation:invalid_field:task_category:17",
                "record_validation:task_label_category_mismatch:17",
            }
            for reason in result["blocking_reasons"]
        ))

    def test_authored_dialogue_draft_remains_blocked_until_real_review_and_rights_approval(self):
        datasets = Path(__file__).parent
        dataset = datasets / "authored_dialogue_draft_v0_1.jsonl"
        manifest = datasets / "authored_dialogue_draft_v0_1.manifest.json"
        result = audit(dataset, manifest, min_tokens=1)
        self.assertFalse(result["trainable"])
        self.assertIn("rights_status:pending", result["blocking_reasons"])
        self.assertIn("content_sha256_mismatch", result["blocking_reasons"])
        self.assertIn("missing_observed_language_profiles:ar,ar-tn,es,fr",
                      result["blocking_reasons"])
        self.assertIn("record_validation:review_not_approved:24",
                      result["blocking_reasons"])



    def test_multilingual_draft_stays_blocked_pending_language_review(self):
        datasets = Path(__file__).parent
        dataset = datasets / "multilingual_dialogue_draft_v0_1.jsonl"
        manifest = datasets / "multilingual_dialogue_draft_v0_1.manifest.json"
        result = audit(dataset, manifest, min_tokens=1)
        self.assertFalse(result["trainable"])
        self.assertIn("rights_status:pending", result["blocking_reasons"])
        self.assertIn("content_sha256_mismatch", result["blocking_reasons"])
        self.assertIn("missing_observed_language_profiles:de,en",
                      result["blocking_reasons"])
        self.assertIn("record_validation:review_not_approved:24",
                      result["blocking_reasons"])
        self.assertEqual(result["observed_language_counts"],
                         {"ar": 6, "ar-tn": 6, "es": 6, "fr": 6})
        self.assertEqual(len(result["observed_task_category_counts"]), 6)


    def test_record_level_source_metadata_is_required_when_manifest_enables_it(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, manifest = self.write_fixture(
                Path(tmp), record_level_rights_required=True
            )
            result = audit(dataset, manifest, min_tokens=1)
            self.assertFalse(result["trainable"])
            self.assertTrue(any(
                item.startswith("record_validation:missing_source_field:source_dataset_id:")
                for item in result["blocking_reasons"]
            ))

    def test_complete_approved_record_level_source_metadata_passes(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, manifest = self.write_fixture(
                Path(tmp), record_level_rights_required=True, source_metadata=True
            )
            result = audit(dataset, manifest, min_tokens=1)
            self.assertTrue(result["trainable"])
            self.assertTrue(result["record_level_rights_required"])

    def test_pending_record_level_source_rights_are_blocked(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, manifest = self.write_fixture(
                Path(tmp), record_level_rights_required=True, source_metadata=True,
                source_rights_status="pending"
            )
            result = audit(dataset, manifest, min_tokens=1)
            self.assertIn("record_validation:source_rights_not_approved:36",
                          result["blocking_reasons"])

    def test_unknown_external_license_field_is_not_silently_accepted(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, manifest = self.write_fixture(Path(tmp))
            rows = [json.loads(line) for line in dataset.read_text(encoding="utf-8").splitlines()]
            rows[0]["license"] = ["CC0-1.0"]
            dataset.write_text("".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows),
                               encoding="utf-8")
            data = json.loads(manifest.read_text(encoding="utf-8"))
            data["content_sha256"] = hashlib.sha256(dataset.read_bytes()).hexdigest()
            manifest.write_text(json.dumps(data), encoding="utf-8")
            result = audit(dataset, manifest, min_tokens=1)
            self.assertIn("record_validation:unsupported_field:license:1",
                          result["blocking_reasons"])

    def test_noncommercial_no_derivatives_and_unclear_licenses_are_blocked(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, manifest = self.write_fixture(
                Path(tmp), record_level_rights_required=True, source_metadata=True
            )
            rows = [json.loads(line) for line in dataset.read_text(encoding="utf-8").splitlines()]
            rows[0]["source_license_identifiers"] = ["https://spdx.org/licenses/CC-BY-NC-ND-4.0.html"]
            dataset.write_text("".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows),
                               encoding="utf-8")
            data = json.loads(manifest.read_text(encoding="utf-8"))
            data["content_sha256"] = hashlib.sha256(dataset.read_bytes()).hexdigest()
            manifest.write_text(json.dumps(data), encoding="utf-8")
            result = audit(dataset, manifest, min_tokens=1)
            self.assertIn("record_validation:source_license_not_allowed_for_training:1",
                          result["blocking_reasons"])

    def test_malformed_record_license_metadata_fails_closed_without_crashing(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, manifest = self.write_fixture(
                Path(tmp), record_level_rights_required=True, source_metadata=True
            )
            rows = [json.loads(line) for line in dataset.read_text(encoding="utf-8").splitlines()]
            rows[0]["source_license_identifiers"] = [None]
            dataset.write_text("".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows),
                               encoding="utf-8")
            data = json.loads(manifest.read_text(encoding="utf-8"))
            data["content_sha256"] = hashlib.sha256(dataset.read_bytes()).hexdigest()
            manifest.write_text(json.dumps(data), encoding="utf-8")
            result = audit(dataset, manifest, min_tokens=1)
            self.assertIn("record_validation:invalid_source_field:source_license_identifiers:1",
                          result["blocking_reasons"])


    def test_unrecognized_source_license_is_blocked_even_when_approved(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, manifest = self.write_fixture(
                Path(tmp), record_level_rights_required=True, source_metadata=True
            )
            rows = [json.loads(line) for line in dataset.read_text(encoding="utf-8").splitlines()]
            rows[0]["source_license_identifiers"] = ["CC-BY-4.0-UNVERIFIED"]
            dataset.write_text("".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows),
                               encoding="utf-8")
            data = json.loads(manifest.read_text(encoding="utf-8"))
            data["content_sha256"] = hashlib.sha256(dataset.read_bytes()).hexdigest()
            manifest.write_text(json.dumps(data), encoding="utf-8")
            result = audit(dataset, manifest, min_tokens=1)
            self.assertIn("record_validation:source_license_not_allowed_for_training:1",
                          result["blocking_reasons"])

    def test_canonical_spdx_license_url_is_accepted(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, manifest = self.write_fixture(
                Path(tmp), record_level_rights_required=True, source_metadata=True
            )
            rows = [json.loads(line) for line in dataset.read_text(encoding="utf-8").splitlines()]
            rows[0]["source_license_identifiers"] = [
                "https://spdx.org/licenses/CC-BY-4.0.html"
            ]
            dataset.write_text("".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows),
                               encoding="utf-8")
            data = json.loads(manifest.read_text(encoding="utf-8"))
            data["content_sha256"] = hashlib.sha256(dataset.read_bytes()).hexdigest()
            manifest.write_text(json.dumps(data), encoding="utf-8")
            result = audit(dataset, manifest, min_tokens=1)
            self.assertTrue(result["trainable"])

    def test_multiple_record_license_identifiers_are_blocked_as_ambiguous(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, manifest = self.write_fixture(
                Path(tmp), record_level_rights_required=True, source_metadata=True
            )
            rows = [json.loads(line) for line in dataset.read_text(encoding="utf-8").splitlines()]
            rows[0]["source_license_identifiers"] = ["CC0-1.0", "CC-BY-4.0"]
            dataset.write_text("".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows),
                               encoding="utf-8")
            data = json.loads(manifest.read_text(encoding="utf-8"))
            data["content_sha256"] = hashlib.sha256(dataset.read_bytes()).hexdigest()
            manifest.write_text(json.dumps(data), encoding="utf-8")
            result = audit(dataset, manifest, min_tokens=1)
            self.assertIn("record_validation:source_license_not_allowed_for_training:1",
                          result["blocking_reasons"])


    def test_duplicate_json_keys_in_manifest_are_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, manifest = self.write_fixture(Path(tmp))
            raw = manifest.read_text(encoding="utf-8")
            raw = raw.replace(
                '"rights_status": "approved"',
                '"rights_status": "pending", "rights_status": "approved"',
                1,
            )
            manifest.write_text(raw, encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "duplicate JSON key: rights_status"):
                audit(dataset, manifest, min_tokens=1)

    def test_duplicate_json_keys_in_jsonl_records_are_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, manifest = self.write_fixture(Path(tmp))
            lines = dataset.read_text(encoding="utf-8").splitlines()
            lines[0] = lines[0].replace(
                '"review_status": "approved"',
                '"review_status": "pending_review", "review_status": "approved"',
                1,
            )
            dataset.write_text("\n".join(lines) + "\n", encoding="utf-8")
            data = json.loads(manifest.read_text(encoding="utf-8"))
            data["content_sha256"] = hashlib.sha256(dataset.read_bytes()).hexdigest()
            manifest.write_text(json.dumps(data), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "duplicate JSON key: review_status"):
                audit(dataset, manifest, min_tokens=1)


    def test_non_string_approval_evidence_is_blocked(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, manifest = self.write_fixture(Path(tmp))
            data = json.loads(manifest.read_text(encoding="utf-8"))
            data["approved_by"] = ["reviewer"]
            data["approval_reference"] = {"reference": "REVIEW-001"}
            manifest.write_text(json.dumps(data), encoding="utf-8")
            result = audit(dataset, manifest, min_tokens=1)
            self.assertIn("missing_approver", result["blocking_reasons"])
            self.assertIn("missing_approval_reference", result["blocking_reasons"])

    def test_audit_hash_and_parsed_records_share_one_snapshot(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, manifest = self.write_fixture(Path(tmp))
            original_bytes = dataset.read_bytes()
            original_reader = messinho_corpus_readiness._load_records_from_snapshot

            def replace_path_then_parse(snapshot):
                replacement = dataset.with_name("replacement.jsonl")
                replacement.write_text('{"text":"unapproved replacement"}\\n', encoding="utf-8")
                replacement.replace(dataset)
                return original_reader(snapshot)

            with mock.patch.object(
                messinho_corpus_readiness,
                "_load_records_from_snapshot",
                side_effect=replace_path_then_parse,
            ):
                result = audit(dataset, manifest, min_tokens=1)

            self.assertNotIn("content_sha256_mismatch", result["blocking_reasons"])
            self.assertEqual(result["record_count"], 36)
            self.assertEqual(
                result["content_sha256"],
                hashlib.sha256(original_bytes).hexdigest(),
            )

    def test_load_records_rejects_symlinked_dataset(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, _manifest = self.write_fixture(Path(tmp))
            target = dataset.with_name("real.jsonl")
            dataset.replace(target)
            dataset.symlink_to(target)
            with self.assertRaisesRegex(ValueError, "regular non-symlink"):
                load_records(dataset)

    def test_non_integer_record_count_is_blocked(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, manifest = self.write_fixture(Path(tmp))
            data = json.loads(manifest.read_text(encoding="utf-8"))
            data["record_count"] = float(data["record_count"])
            manifest.write_text(json.dumps(data), encoding="utf-8")
            result = audit(dataset, manifest, min_tokens=1)
            self.assertIn("invalid_record_count", result["blocking_reasons"])

    def test_duplicate_and_unsupported_language_tags_are_blocked(self):
        with tempfile.TemporaryDirectory() as tmp:
            dataset, manifest = self.write_fixture(Path(tmp))
            data = json.loads(manifest.read_text(encoding="utf-8"))
            data["language_tags"] = list(LANGUAGE_PROFILES) + ["de", "xx"]
            manifest.write_text(json.dumps(data), encoding="utf-8")
            result = audit(dataset, manifest, min_tokens=1)
            self.assertIn("duplicate_language_profiles", result["blocking_reasons"])
            self.assertIn("unsupported_language_profiles:xx", result["blocking_reasons"])

    def test_project_authored_review_drafts_cover_all_36_pairs_and_remain_blocked(self):
        root = Path(__file__).resolve().parent
        authored_path = root / "authored_dialogue_draft_v0_1.jsonl"
        multilingual_path = root / "multilingual_dialogue_draft_v0_1.jsonl"
        legacy_path = root / "legacy_dialogue_review_queue_v0_1.jsonl"
        source_path = root / "synthetic_dialogue_v0_1.jsonl"

        authored = load_records(authored_path)
        multilingual = load_records(multilingual_path)
        legacy = load_records(legacy_path)
        source = load_records(source_path)

        self.assertEqual(len(authored), 24)
        self.assertEqual(len(multilingual), 24)
        self.assertEqual(len(legacy), 17)
        self.assertEqual(len(source), 17)
        training_candidates = source + authored + multilingual
        self.assertEqual(len(training_candidates), 65)
        self.assertEqual(sum(len(row["text"].split()) for row in training_candidates), 2576)
        source_bodies = sorted("\n".join(row["text"].splitlines()[1:]) for row in source)
        legacy_bodies = sorted("\n".join(row["text"].splitlines()[1:]) for row in legacy)
        self.assertEqual(source_bodies, legacy_bodies)

        expected_pairs = {
            (language, category)
            for language in LANGUAGE_PROFILES
            for category in TASK_CATEGORIES
        }
        observed_pairs = {
            (row["language_profile"], row["task_category"])
            for row in authored + multilingual
        }
        self.assertEqual(observed_pairs, expected_pairs)

        for row in authored + multilingual + legacy:
            self.assertEqual(row["review_status"], "pending_review")
            self.assertEqual(row["reviewed_by"], "")
            self.assertEqual(row["review_reference"], "")

        for filename in (
            "authored_dialogue_draft_v0_1.manifest.json",
            "multilingual_dialogue_draft_v0_1.manifest.json",
            "legacy_dialogue_review_queue_v0_1.manifest.json",
            "synthetic_dialogue_v0_1.manifest.json",
        ):
            manifest = json.loads((root / filename).read_text(encoding="utf-8"))
            self.assertEqual(manifest["rights_status"], "pending")
            self.assertEqual(manifest["approved_by"], "")
            self.assertEqual(manifest["approval_reference"], "")

        for dataset_name, manifest_name in (
            ("authored_dialogue_draft_v0_1.jsonl", "authored_dialogue_draft_v0_1.manifest.json"),
            ("multilingual_dialogue_draft_v0_1.jsonl", "multilingual_dialogue_draft_v0_1.manifest.json"),
            ("legacy_dialogue_review_queue_v0_1.jsonl", "legacy_dialogue_review_queue_v0_1.manifest.json"),
            ("synthetic_dialogue_v0_1.jsonl", "synthetic_dialogue_v0_1.manifest.json"),
        ):
            result = audit(root / dataset_name, root / manifest_name, min_tokens=1)
            self.assertFalse(result["trainable"], dataset_name)
            self.assertTrue(
                any(reason.startswith("rights_status:") for reason in result["blocking_reasons"]),
                dataset_name,
            )


if __name__ == "__main__":
    unittest.main()
