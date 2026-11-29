import unittest

from messinho_improvement_plan import build_improvement_plan


class ImprovementPlanTests(unittest.TestCase):
    def test_prioritizes_lowest_pass_rate_and_counts_failure_types(self):
        report = {
            "benchmark_version": "messinho-dialogue-task-benchmark-v2",
            "results": [
                {"case_id": "c1", "dimension": "multilingualism", "passed": False,
                 "failures": ["missing_arabic_script"]},
                {"case_id": "c2", "dimension": "multilingualism", "passed": True,
                 "failures": []},
                {"case_id": "c3", "dimension": "logical_arithmetic", "passed": False,
                 "failures": ["expected_numeric_result_missing"]},
                {"case_id": "c4", "dimension": "logical_arithmetic", "passed": False,
                 "failures": ["expected_numeric_result_missing", "unit_missing"]},
                {"case_id": "c5", "dimension": "logical_arithmetic", "passed": True,
                 "failures": []},
            ],
        }
        plan = build_improvement_plan(report)
        self.assertEqual(plan["priorities"][0]["dimension"], "logical_arithmetic")
        arithmetic = plan["priorities"][0]
        multilingual = plan["priorities"][1]
        self.assertEqual(multilingual["pass_rate"], 1 / 2)
        self.assertEqual(arithmetic["pass_rate"], 1 / 3)
        self.assertEqual(arithmetic["failure_counts"]["expected_numeric_result_missing"], 2)
        self.assertTrue(plan["human_review_required"])

    def test_all_passed_report_has_no_failed_case_ids(self):
        plan = build_improvement_plan({
            "benchmark_version": "v1",
            "results": [{"case_id": "ok", "dimension": "uncertainty",
                         "passed": True, "failures": []}],
        })
        self.assertEqual(plan["failed_cases"], 0)
        self.assertEqual(plan["priorities"][0]["failed_case_ids"], [])

    def test_accepts_live_checkpoint_report_with_nested_benchmark_version(self):
        plan = build_improvement_plan({
            "report_version": "messinho-live-dialogue-benchmark-v2",
            "benchmark": {
                "version": "messinho-dialogue-task-benchmark-v2",
                "case_count": 1,
            },
            "results": [{
                "case_id": "conv_v2_001",
                "dimension": "conversation_understanding",
                "passed": False,
                "failures": ["missing_required_alternative"],
            }],
        })
        self.assertEqual(
            plan["source_benchmark_version"],
            "messinho-dialogue-task-benchmark-v2",
        )
        self.assertEqual(plan["failed_cases"], 1)

    def test_rejects_conflicting_top_level_and_nested_benchmark_versions(self):
        with self.assertRaisesRegex(ValueError, "conflicting benchmark versions"):
            build_improvement_plan({
                "benchmark_version": "messinho-dialogue-task-benchmark-v1",
                "benchmark": {"version": "messinho-dialogue-task-benchmark-v2"},
                "results": [{
                    "case_id": "case-1",
                    "dimension": "uncertainty",
                    "passed": True,
                    "failures": [],
                }],
            })

    def test_rejects_missing_benchmark_version(self):
        with self.assertRaisesRegex(ValueError, "benchmark_version"):
            build_improvement_plan({"results": [{"case_id": "a", "dimension": "x",
                                                  "passed": True, "failures": []}]})

    def test_rejects_malformed_result(self):
        with self.assertRaisesRegex(ValueError, "invalid passed flag"):
            build_improvement_plan({
                "benchmark_version": "v1",
                "results": [{"case_id": "a", "dimension": "x",
                             "passed": "yes", "failures": []}],
            })

    def test_explicitly_protects_evaluation_only_benchmark_data(self):
        plan = build_improvement_plan({
            "benchmark_version": "v1",
            "results": [{"case_id": "a", "dimension": "uncertainty",
                         "passed": False, "failures": ["x"]}],
        })
        self.assertTrue(any("evaluation-only" in item for item in plan["safeguards"]))
        self.assertTrue(any("separate original" in item for item in plan["safeguards"]))


if __name__ == "__main__":
    unittest.main()
