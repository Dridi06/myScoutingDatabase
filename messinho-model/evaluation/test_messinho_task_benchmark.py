import hashlib
import json
import tempfile
import unittest
from unittest.mock import patch
from pathlib import Path

from messinho_task_benchmark import (
    MAX_TEXT_CHARS, evaluate_benchmark, evaluate_response, load_benchmark,
    load_benchmark_with_sha256, validate_benchmark_cases,
)

BENCHMARK = Path(__file__).parent / "benchmarks" / "dialogue_task_benchmark_v1.jsonl"


class TaskBenchmarkTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cases = load_benchmark(BENCHMARK)

    def test_benchmark_has_25_unique_cases_across_five_dimensions(self):
        self.assertEqual(len(self.cases), 25)
        self.assertEqual(len({case["id"] for case in self.cases}), 25)
        self.assertEqual(
            {case["dimension"] for case in self.cases},
            {
                "conversation_understanding", "multilingualism",
                "logical_arithmetic", "uncertainty", "clarifying_questions",
            },
        )

    def test_independent_target_answers_are_present_but_not_used_as_training_data(self):
        for case in self.cases:
            self.assertTrue(case["target_answer"].strip())
            self.assertIn("rubric", case)
        # Benchmark lives under evaluation/benchmarks, never under datasets/.
        self.assertEqual(BENCHMARK.parent.name, "benchmarks")
        self.assertEqual(BENCHMARK.parent.parent.name, "evaluation")

    def test_arithmetic_and_language_rubrics(self):
        math_case = next(case for case in self.cases if case["id"] == "math_001")
        result = evaluate_response(math_case, "17 Prozent von 240 sind 40,8.")
        self.assertTrue(result["passed"])
        arabic_case = next(case for case in self.cases if case["id"] == "multi_ar_002")
        result = evaluate_response(arabic_case, "وعليكم السلام ورحمة الله وبركاته.")
        self.assertTrue(result["passed"])

    def test_missing_clarification_and_unsupported_claim_fail(self):
        clarify = next(case for case in self.cases if case["id"] == "clar_001")
        self.assertFalse(evaluate_response(clarify, "Ich suche jetzt einen Stürmer.")["passed"])
        uncertainty = next(case for case in self.cases if case["id"] == "unc_002")
        self.assertFalse(
            evaluate_response(uncertainty, "Er läuft 3,8 Sekunden auf 30 Meter.")["passed"]
        )

    def test_missing_predictions_fail_closed_and_require_human_review(self):
        result = evaluate_benchmark(self.cases, {})
        self.assertEqual(result["passed"], 0)
        self.assertEqual(result["total"], 25)
        self.assertTrue(result["human_review_required"])
        self.assertTrue(all(item["human_review_required"] for item in result["results"]))

    def test_unknown_prediction_ids_are_rejected(self):
        with self.assertRaisesRegex(ValueError, "unknown case IDs"):
            evaluate_benchmark(self.cases, {"not-a-case": "hello"})

    def test_duplicate_ids_are_rejected(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "duplicate.jsonl"
            path.write_text(
                '{"id":"same","dimension":"uncertainty","language":"de","prompt":"x",'
                '"target_answer":"y","rubric":{}}\n'
                '{"id":"same","dimension":"uncertainty","language":"de","prompt":"x",'
                '"target_answer":"y","rubric":{}}\n',
                encoding="utf-8",
            )
            with self.assertRaisesRegex(ValueError, "duplicate"):
                load_benchmark(path)


    def test_loader_rejects_unhashable_dimension_and_difficulty_values(self):
        valid = {
            "id": "strict-case",
            "dimension": "uncertainty",
            "language": "de",
            "difficulty": "easy",
            "prompt": "Frage",
            "target_answer": "Antwort",
            "rubric": {},
        }
        invalid_values = [
            ("dimension", ["uncertainty"]),
            ("difficulty", {"level": "easy"}),
        ]
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "invalid.jsonl"
            for field, value in invalid_values:
                case = {**valid, field: value}
                path.write_text(json.dumps(case) + "\n", encoding="utf-8")
                with self.subTest(field=field):
                    with self.assertRaises(ValueError):
                        load_benchmark(path)

    def test_loader_digest_and_cases_share_one_immutable_read_snapshot(self):
        original = {
            "id": "snapshot-original",
            "dimension": "uncertainty",
            "language": "de",
            "prompt": "Original prompt",
            "target_answer": "Original answer",
            "rubric": {},
        }
        replacement = {**original, "prompt": "Replacement prompt"}
        original_payload = (json.dumps(original, ensure_ascii=False) + "\n").encode("utf-8")
        replacement_payload = (json.dumps(replacement, ensure_ascii=False) + "\n").encode("utf-8")

        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "benchmark_v2.jsonl"
            path.write_bytes(original_payload)
            real_validate_case = __import__(
                "messinho_task_benchmark"
            )._validate_case

            def replace_path_during_parse(case, line_number):
                path.write_bytes(replacement_payload)
                return real_validate_case(case, line_number)

            with patch(
                "messinho_task_benchmark._validate_case",
                side_effect=replace_path_during_parse,
            ):
                cases, digest = load_benchmark_with_sha256(path)

            self.assertEqual(cases[0]["prompt"], "Original prompt")
            self.assertEqual(digest, hashlib.sha256(original_payload).hexdigest())
            self.assertEqual(path.read_bytes(), replacement_payload)

    def test_loader_rejects_symlinks_and_non_regular_files(self):
        valid = {
            "id": "regular-case",
            "dimension": "uncertainty",
            "language": "de",
            "prompt": "Frage",
            "target_answer": "Antwort",
            "rubric": {},
        }
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            target = root / "target.jsonl"
            target.write_text(json.dumps(valid) + "\n", encoding="utf-8")
            link = root / "linked.jsonl"
            try:
                link.symlink_to(target)
            except (OSError, NotImplementedError):
                self.skipTest("symbolic links are not supported in this environment")
            with self.assertRaisesRegex(ValueError, "symbolic link"):
                load_benchmark(link)
            with self.assertRaisesRegex(ValueError, "regular file"):
                load_benchmark(root)

    def test_evaluate_benchmark_rejects_empty_non_list_and_invalid_case_collections(self):
        with self.assertRaisesRegex(ValueError, "non-empty list"):
            evaluate_benchmark([], {})
        with self.assertRaisesRegex(ValueError, "non-empty list"):
            evaluate_benchmark((), {})
        with self.assertRaisesRegex(ValueError, "missing dimension"):
            evaluate_benchmark([{"id": "incomplete"}], {})

    def test_evaluate_benchmark_enforces_the_case_count_limit(self):
        cases = [
            {
                "id": f"case-{index}",
                "dimension": "uncertainty",
                "language": "de",
                "prompt": "Frage",
                "target_answer": "Antwort",
                "rubric": {},
            }
            for index in range(501)
        ]
        with self.assertRaisesRegex(ValueError, "too many cases"):
            evaluate_benchmark(cases, {})

    def test_in_memory_validation_returns_a_detached_json_snapshot(self):
        cases = [{
            "id": "snapshot-case",
            "dimension": "uncertainty",
            "language": "de",
            "prompt": "Original prompt",
            "target_answer": "Original answer",
            "rubric": {"required_any": ["Original"]},
        }]
        snapshot = validate_benchmark_cases(cases)
        self.assertIsNot(snapshot, cases)
        self.assertIsNot(snapshot[0], cases[0])
        snapshot[0]["rubric"]["required_any"].append("Changed")
        self.assertEqual(cases[0]["rubric"]["required_any"], ["Original"])

    def test_validation_rejects_unknown_fields_and_oversized_context(self):
        base = {
            "id": "bounded-case",
            "dimension": "uncertainty",
            "language": "de",
            "prompt": "Frage",
            "target_answer": "Antwort",
            "rubric": {},
        }
        invalid_cases = [
            {**base, "review_notes": "not part of the benchmark schema"},
            {**base, "context": "x" * (MAX_TEXT_CHARS + 1)},
        ]
        for invalid in invalid_cases:
            with self.subTest(keys=tuple(invalid)):
                with self.assertRaises(ValueError):
                    validate_benchmark_cases([invalid])

    def test_evaluate_cases_snapshot_is_not_mutated_by_generator_callback(self):
        from messinho_live_benchmark import evaluate_cases

        cases = [
            {
                "id": "first",
                "dimension": "conversation_understanding",
                "language": "de",
                "prompt": "Erste Frage",
                "target_answer": "Erste Antwort",
                "rubric": {},
            },
            {
                "id": "second",
                "dimension": "conversation_understanding",
                "language": "de",
                "prompt": "Original zweite Frage",
                "target_answer": "Original zweite Antwort",
                "rubric": {"required_any": ["Original"]},
            },
        ]
        seen = []

        def generate(messages):
            seen.append(messages)
            if len(seen) == 1:
                cases[1]["prompt"] = "MUTATED prompt"
                cases[1]["target_answer"] = "MUTATED target answer"
                cases[1]["rubric"]["required_any"] = ["MUTATED rubric"]
            return "Antwort ohne besondere Kriterien."

        evaluate_cases(cases, generate)
        second_input = "\n".join(message["content"] for message in seen[1])
        self.assertIn("Original zweite Frage", second_input)
        self.assertNotIn("MUTATED", second_input)
        self.assertNotIn("Original zweite Antwort", second_input)
        self.assertNotIn("Original", second_input)

    def test_evaluate_cases_rejects_oversized_generator_output(self):
        from messinho_live_benchmark import evaluate_cases

        case = {
            "id": "large-output",
            "dimension": "uncertainty",
            "language": "de",
            "prompt": "Frage",
            "target_answer": "Antwort",
            "rubric": {},
        }
        with self.assertRaisesRegex(ValueError, "exceeds maximum text length"):
            evaluate_cases([case], lambda _messages: "x" * (MAX_TEXT_CHARS + 1))


if __name__ == "__main__":
    unittest.main()
