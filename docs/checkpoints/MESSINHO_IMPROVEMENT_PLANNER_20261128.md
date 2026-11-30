# MESSINHO benchmark-driven improvement planner — 2026-11-28

## Implemented

- Added `messinho_improvement_plan.py` to transform a saved task-benchmark report into a deterministic, prioritized skill-gap review plan.
- Aggregates pass rates, failed case IDs and failure-code frequencies by benchmark dimension.
- Sorts weakest dimensions first and provides a focused next-step recommendation for each supported dimension.
- Includes explicit safeguards: benchmark prompts and target answers stay evaluation-only; future curriculum examples must be separately authored and human-reviewed.
- Added five tests for prioritization, failure aggregation, all-pass behavior, malformed reports and benchmark isolation.

## Use

From `messinho-model/evaluation`:

```bash
python messinho_improvement_plan.py --report benchmark_report.json --output improvement_plan.json
```

The report must be produced from actual model responses by the existing evaluator. The planner does not generate predictions or invoke a model. It only prioritizes review work from supplied results.

## What this enables

This is the first deterministic feedback loop component: benchmark results can identify the weakest capability area and turn it into a concrete, auditable development task. It does not self-train or alter weights. Human review and separate original curriculum authoring remain required.
