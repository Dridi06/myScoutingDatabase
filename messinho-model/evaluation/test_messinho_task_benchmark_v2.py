import json
import tempfile
import unittest
from collections import Counter
from pathlib import Path

from messinho_task_benchmark import evaluate_response, load_benchmark

BENCHMARK = Path(__file__).parent / "benchmarks" / "dialogue_task_benchmark_v2.jsonl"


class TaskBenchmarkV2Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cases = load_benchmark(BENCHMARK)

    def test_exactly_100_unique_cases_and_20_per_dimension(self):
        self.assertEqual(len(self.cases), 100)
        self.assertEqual(len({case["id"] for case in self.cases}), 100)
        self.assertEqual(
            Counter(case["dimension"] for case in self.cases),
            {
                "conversation_understanding": 20,
                "multilingualism": 20,
                "logical_arithmetic": 20,
                "uncertainty": 20,
                "clarifying_questions": 20,
            },
        )

    def test_difficulty_distribution_is_balanced(self):
        self.assertEqual(
            Counter(case["difficulty"] for case in self.cases),
            {"easy": 35, "medium": 35, "hard": 30},
        )

    def test_language_coverage_includes_required_languages_and_scripts(self):
        languages = {case["language"] for case in self.cases}
        self.assertTrue({"de", "en", "fr", "ar", "ar-tn", "de-en"}.issubset(languages))
        arabic_cases = [case for case in self.cases if case["language"] == "ar"]
        self.assertTrue(arabic_cases)
        self.assertTrue(
            all(case["rubric"].get("required_script") == "arabic" for case in arabic_cases)
        )

    def test_all_authored_reference_answers_satisfy_their_surface_rubrics(self):
        failures = []
        for case in self.cases:
            result = evaluate_response(case, case["target_answer"])
            if not result["passed"]:
                failures.append((case["id"], result["failures"]))
        self.assertEqual(failures, [])

    def test_benchmark_is_kept_out_of_training_dataset_directory(self):
        evaluation_dir = Path(__file__).parent
        datasets_dir = evaluation_dir.parent / "datasets"
        self.assertEqual(BENCHMARK.parent.name, "benchmarks")
        self.assertEqual(BENCHMARK.parent.parent, evaluation_dir)
        self.assertTrue(datasets_dir.is_dir())
        self.assertFalse(BENCHMARK.is_relative_to(datasets_dir))

    def test_case_ids_are_stable_and_prefixed_for_v2(self):
        self.assertTrue(all("_v2_" in case["id"] for case in self.cases))


    def test_loader_rejects_duplicate_keys_at_top_level_and_inside_rubric(self):
        valid = (
            '{"id":"case_v2_x","dimension":"uncertainty","language":"de",'
            '"prompt":"Frage","target_answer":"Antwort","rubric":{}}'
        )
        duplicate_top_level = valid.replace(
            '"dimension":"uncertainty"',
            '"dimension":"uncertainty","dimension":"multilingualism"',
        )
        duplicate_nested = valid.replace(
            '"rubric":{}',
            '"rubric":{"required_any":["sicher"],"required_any":["vielleicht"]}',
        )
        for payload in (duplicate_top_level, duplicate_nested):
            with self.subTest(payload=payload), tempfile.TemporaryDirectory() as folder:
                path = Path(folder) / "duplicate.jsonl"
                path.write_text(payload + "\\n", encoding="utf-8")
                with self.assertRaisesRegex(ValueError, "duplicate JSON key"):
                    load_benchmark(path)

    def test_loader_reports_duplicate_key_line_number(self):
        valid = (
            '{"id":"case_v2_x","dimension":"uncertainty","language":"de",'
            '"prompt":"Frage","target_answer":"Antwort","rubric":{}}'
        )
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "duplicate.jsonl"
            path.write_text(valid + "\\n" + valid.replace(
                '"id":"case_v2_x"', '"id":"case_v2_y","id":"case_v2_z"'
            ) + "\\n", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "line 2: duplicate JSON key"):
                load_benchmark(path)

if __name__ == "__main__":
    unittest.main()
