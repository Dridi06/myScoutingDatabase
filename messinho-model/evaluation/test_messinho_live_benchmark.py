import unittest

from messinho_live_benchmark import (
    build_messages, evaluate_cases, resolve_benchmark_version,
)


class LiveBenchmarkHarnessTests(unittest.TestCase):
    def test_benchmark_version_is_derived_from_versioned_filename(self):
        self.assertEqual(
            resolve_benchmark_version("dialogue_task_benchmark_v2.jsonl"),
            "messinho-dialogue-task-benchmark-v2",
        )
        self.assertEqual(
            resolve_benchmark_version("custom_dialogue_benchmark_v12.jsonl"),
            "messinho-dialogue-task-benchmark-v12",
        )

    def test_unversioned_custom_benchmark_is_not_silently_mislabeled(self):
        with self.assertRaisesRegex(ValueError, "must end with _benchmark_vN"):
            resolve_benchmark_version("custom_dialogue_cases.jsonl")

    def test_model_input_excludes_reference_answer_and_rubric(self):
        case = {
            "id": "case-1",
            "dimension": "conversation_understanding",
            "language": "de",
            "prompt": "Was war der zweite Punkt?",
            "context": "Es wurden zwei Punkte besprochen.",
            "target_answer": "Der zweite Punkt war die Kostenplanung.",
            "rubric": {"required_any": ["Kostenplanung"]},
        }
        messages = build_messages(case)
        serialized = "\n".join(item["content"] for item in messages)
        self.assertIn("Es wurden zwei Punkte besprochen.", serialized)
        self.assertIn("Was war der zweite Punkt?", serialized)
        self.assertNotIn(case["target_answer"], serialized)
        self.assertNotIn("Kostenplanung", serialized)

    def test_evaluator_generates_then_scores_and_requires_human_review(self):
        cases = [{
            "id": "math-1",
            "dimension": "logical_arithmetic",
            "language": "de",
            "prompt": "Was sind 20 Prozent von 50?",
            "target_answer": "10",
            "rubric": {"expected_number": 10},
        }]
        seen = []

        def fake_generate(messages):
            seen.append(messages)
            return "20 Prozent von 50 sind 10."

        report = evaluate_cases(cases, fake_generate)
        self.assertEqual(len(seen), 1)
        self.assertEqual(report["passed"], 1)
        self.assertEqual(report["total"], 1)
        self.assertTrue(report["human_review_required"])
        self.assertTrue(report["results"][0]["human_review_required"])
        self.assertEqual(report["results"][0]["response"], "20 Prozent von 50 sind 10.")


    def test_report_breaks_down_results_by_language_and_difficulty(self):
        cases = [
            {
                "id": "de-easy",
                "dimension": "logical_arithmetic",
                "language": "de",
                "difficulty": "easy",
                "prompt": "Was sind 20 Prozent von 50?",
                "target_answer": "10",
                "rubric": {"expected_number": 10},
            },
            {
                "id": "ar-hard",
                "dimension": "multilingualism",
                "language": "ar",
                "difficulty": "hard",
                "prompt": "أجب بالعربية.",
                "target_answer": "نعم",
                "rubric": {"required_script": "arabic"},
            },
            {
                "id": "en-medium",
                "dimension": "uncertainty",
                "language": "en",
                "difficulty": "medium",
                "prompt": "State what is unknown.",
                "target_answer": "The current value is unknown.",
                "rubric": {"required_any": ["unknown"]},
            },
        ]
        responses = {
            "Was sind 20 Prozent von 50?": "20 Prozent von 50 sind 10.",
            "أجب بالعربية.": "Yes.",
            "State what is unknown.": "The current value is unknown.",
        }
        report = evaluate_cases(cases, lambda messages: responses[messages[-1]["content"]])

        self.assertEqual(report["languages"]["de"], {"passed": 1, "total": 1, "pass_rate": 1.0})
        self.assertEqual(report["languages"]["ar"], {"passed": 0, "total": 1, "pass_rate": 0.0})
        self.assertEqual(report["languages"]["en"], {"passed": 1, "total": 1, "pass_rate": 1.0})
        self.assertEqual(report["difficulty_bands"]["easy"]["pass_rate"], 1.0)
        self.assertEqual(report["difficulty_bands"]["hard"]["pass_rate"], 0.0)
        self.assertEqual(report["difficulty_bands"]["medium"]["pass_rate"], 1.0)
        self.assertTrue(report["human_review_required"])

    def test_failed_response_is_reported_by_dimension(self):
        cases = [{
            "id": "clarify-1",
            "dimension": "clarifying_questions",
            "language": "de",
            "prompt": "Such ihn.",
            "target_answer": "Wen genau meinst du?",
            "rubric": {"must_ask_question": True},
        }]
        report = evaluate_cases(cases, lambda _messages: "Ich suche.")
        self.assertEqual(report["passed"], 0)
        self.assertEqual(report["dimensions"]["clarifying_questions"]["pass_rate"], 0.0)
        self.assertTrue(report["results"][0]["human_review_required"])


if __name__ == "__main__":
    unittest.main()
