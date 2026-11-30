import tempfile
import unittest
from pathlib import Path

from messinho_task_benchmark import (
    evaluate_benchmark, evaluate_response, load_benchmark,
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


if __name__ == "__main__":
    unittest.main()
