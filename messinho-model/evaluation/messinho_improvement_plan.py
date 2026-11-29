"""Turn an existing MESSINHO benchmark report into a prioritized review plan.

This is a deterministic planner only: it does not call a model, edit datasets,
promote benchmark examples into training, or launch training.
"""
from __future__ import annotations

import argparse
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

RECOMMENDATIONS = {
    "conversation_understanding": "Create separate, original dialogue-continuity examples; review context retention, correction handling and topic changes.",
    "multilingualism": "Create separate language-specific examples and obtain competent review for script, dialect, grammar and code-switching.",
    "logical_arithmetic": "Create new arithmetic examples with independently verified calculations, units and concise working.",
    "uncertainty": "Create original evidence-boundary examples that distinguish known facts, assumptions and unknown information.",
    "clarifying_questions": "Create original ambiguity examples that test whether one essential clarification is asked without unnecessary questioning.",
}


def build_improvement_plan(report: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(report, dict):
        raise ValueError("evaluation report must be a JSON object")
    top_level_version = report.get("benchmark_version")
    benchmark_metadata = report.get("benchmark")
    nested_version = (
        benchmark_metadata.get("version")
        if isinstance(benchmark_metadata, dict) else None
    )
    if (
        top_level_version is not None
        and nested_version is not None
        and top_level_version != nested_version
    ):
        raise ValueError("evaluation report has conflicting benchmark versions")
    version = top_level_version if top_level_version is not None else nested_version
    if not isinstance(version, str) or not version.strip():
        raise ValueError(
            "evaluation report is missing benchmark_version or benchmark.version"
        )
    results = report.get("results")
    if not isinstance(results, list) or not results:
        raise ValueError("evaluation report must contain non-empty results")

    grouped: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for index, result in enumerate(results, 1):
        if not isinstance(result, dict):
            raise ValueError(f"result {index} must be an object")
        dimension = result.get("dimension")
        case_id = result.get("case_id")
        passed = result.get("passed")
        failures = result.get("failures", [])
        if not isinstance(dimension, str) or not dimension.strip():
            raise ValueError(f"result {index} has invalid dimension")
        if not isinstance(case_id, str) or not case_id.strip():
            raise ValueError(f"result {index} has invalid case_id")
        if not isinstance(passed, bool):
            raise ValueError(f"result {index} has invalid passed flag")
        if not isinstance(failures, list) or not all(
            isinstance(item, str) and item.strip() for item in failures
        ):
            raise ValueError(f"result {index} has invalid failures")
        grouped[dimension].append(result)

    priorities = []
    for dimension, items in grouped.items():
        failed = [item for item in items if not item["passed"]]
        failure_counts = Counter(
            failure for item in failed for failure in item.get("failures", [])
        )
        total = len(items)
        passed_count = total - len(failed)
        priorities.append({
            "dimension": dimension,
            "passed": passed_count,
            "total": total,
            "pass_rate": passed_count / total,
            "failed_case_ids": [item["case_id"] for item in failed],
            "failure_counts": dict(sorted(failure_counts.items())),
            "recommended_next_step": RECOMMENDATIONS.get(
                dimension,
                "Review failed cases and define a separate, independently reviewed curriculum task.",
            ) if failed else "No deterministic failures in this report; retain monitoring and blind human review.",
        })

    priorities.sort(key=lambda item: (
        item["pass_rate"], -len(item["failed_case_ids"]), item["dimension"]
    ))
    return {
        "planner_version": "messinho-improvement-plan-v1",
        "source_benchmark_version": version,
        "evaluated_cases": len(results),
        "failed_cases": sum(not item["passed"] for item in results),
        "priorities": priorities,
        "human_review_required": True,
        "safeguards": [
            "This plan is a deterministic triage aid, not a semantic quality judgment.",
            "Benchmark prompts and target answers remain evaluation-only and must not be copied into training data.",
            "Create separate original curriculum examples for identified skill gaps and obtain human review.",
            "No dataset, manifest, model weights or training state is modified.",
        ],
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--report", type=Path, required=True,
                        help="JSON report produced by the task benchmark evaluator")
    parser.add_argument("--output", type=Path,
                        help="optional JSON destination; defaults to standard output")
    args = parser.parse_args()
    try:
        report = json.loads(args.report.read_text(encoding="utf-8"))
        plan = build_improvement_plan(report)
        rendered = json.dumps(plan, ensure_ascii=False, indent=2) + "\n"
        if args.output:
            args.output.write_text(rendered, encoding="utf-8")
        else:
            sys.stdout.write(rendered)
    except (OSError, json.JSONDecodeError, ValueError) as exc:
        print(f"improvement planning failed: {exc}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
