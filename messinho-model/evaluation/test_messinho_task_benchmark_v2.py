import unittest
from pathlib import Path

from messinho_task_benchmark import (
    evaluate_response, load_benchmark, _numeric_candidates,
)

BENCHMARK = Path(__file__).parent / "benchmarks" / "dialogue_task_benchmark_v2.jsonl"
EXPECTED_DIMENSIONS = {
    "conversation_understanding", "multilingualism", "logical_arithmetic",
    "uncertainty", "clarifying_questions",
}


class TaskBenchmarkV2Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cases = load_benchmark(BENCHMARK)

    def test_exactly_100_cases_and_20_per_dimension(self):
        self.assertEqual(len(self.cases), 100)
        self.assertEqual(len({case["id"] for case in self.cases}), 100)
        self.assertEqual(
            {case["dimension"] for case in self.cases}, EXPECTED_DIMENSIONS
        )
        for dimension in EXPECTED_DIMENSIONS:
            self.assertEqual(
                sum(case["dimension"] == dimension for case in self.cases), 20
            )

    def test_three_difficulty_bands_are_present(self):
        self.assertEqual(
            {case["difficulty"] for case in self.cases},
            {"easy", "medium", "hard"},
        )
        for case in self.cases:
            self.assertIn(case["difficulty"], {"easy", "medium", "hard"})

    def test_multilingual_coverage_includes_arabic_and_tunisian_derja(self):
        languages = {case["language"] for case in self.cases}
        self.assertTrue({"de", "en", "fr", "ar", "ar-tn", "de-en"} <= languages)

    def test_all_reference_fixtures_are_consistent_with_their_own_rubrics(self):
        # This checks fixture/rubric consistency only, not model competence.
        failures = [
            (case["id"], evaluate_response(case, case["target_answer"])["failures"])
            for case in self.cases
            if not evaluate_response(case, case["target_answer"])["passed"]
        ]
        self.assertEqual(failures, [])

    def test_locale_aware_thousands_and_decimal_parsing(self):
        self.assertIn(1560.0, _numeric_candidates("Der Betrag beträgt 1.560 Euro."))
        self.assertIn(5820.0, _numeric_candidates("Das sind 5.820 Sekunden."))
        self.assertIn(82.8, _numeric_candidates("Das Ergebnis ist 82,8."))
        self.assertIn(12000.0, _numeric_candidates("12.000 Euro"))
        self.assertIn(80.77, _numeric_candidates("80,77 Prozent"))

    def test_v2_stays_separate_from_training_datasets(self):
        self.assertEqual(BENCHMARK.parent.name, "benchmarks")
        self.assertEqual(BENCHMARK.parent.parent.name, "evaluation")
        self.assertTrue(all(case["target_answer"].strip() for case in self.cases))


if __name__ == "__main__":
    unittest.main()
