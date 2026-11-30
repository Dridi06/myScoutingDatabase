# MESSINHO evaluation

`evaluate_token_sequences(model, sequences, device="cpu")` computes token-weighted next-token cross-entropy, perplexity, accuracy, correct-token count, total target-token count, sequence count, and context-window count.

The evaluator accepts only caller-supplied token sequences. It performs no retrieval, download, scraping, training, or persistence. It uses non-overlapping context windows and evaluates all next-token pairs. It temporarily switches the model to evaluation mode and restores its previous training/evaluation mode.

Run synthetic tests:

```bash
PYTHONPATH=../architecture python -m unittest -v test_messinho_evaluation.py
```

Metrics on random initialization are diagnostics only, not evidence of useful language ability. Real evaluation requires a legally approved, isolated held-out corpus and documented tokenizer/dataset versions. Do not tune against the held-out test set.


## Linguistic task-quality scorecard

The backend module `backend/messinho-linguistic-quality-scorecard.js` evaluates reviewed fixtures against the existing deterministic linguistic engines. It is deliberately separate from token loss, perplexity and next-token accuracy.

The scorecard reports per-dimension pass rates and concrete failed fixture IDs for:
- language and response-language detection;
- script evidence and multilingual code-switch segments;
- semantic preservation cues (negation/qualification, uncertainty and contrast);
- explicit action intent and translation clarification;
- dialogue continuity;
- source-text isolation and metadata contract bounds.

Fixtures contain explicit expected annotations. The evaluator does not turn its own heuristic outputs into gold labels, does not train a model, and does not read or persist user conversations. Run it with the regular Node test suite:

```bash
npm test
```

A 100% score means only that the current reviewed fixtures pass; it is not proof of general language competence. Expand the fixture set with independently reviewed examples across dialects, code-switching, ambiguous inputs and conversational contexts before using the score as a release gate.

## Independent linguistic task benchmark v1

`benchmarks/dialogue_task_benchmark_v1.jsonl` contains 25 independently authored evaluation cases across five dimensions: conversation understanding, multilingual responses, logical arithmetic, uncertainty/factual restraint, and appropriate clarifying questions.

This benchmark is deliberately stored under `evaluation/benchmarks/`, not under the training datasets. Its target answers and explicit rubrics are evaluation references and must never be copied into training data as automatic gold labels. The evaluator accepts caller-supplied model responses; it does not invoke a model, access user chats, retrieve external data, or persist predictions.

Run:

```bash
python -m unittest -v test_messinho_task_benchmark.py
```

The deterministic checks cover required/forbidden phrases, numeric results, Arabic script, and question behavior. They are surface checks, not a semantic judge. Every result remains flagged for blind human review. A passing fixture score is not evidence of general language competence. Expand the benchmark with independently reviewed cases and pre-register acceptance thresholds before using it as a model gate.


## Independent linguistic task benchmark v2

`benchmarks/dialogue_task_benchmark_v2.jsonl` adds 100 cases: 20 per dimension across conversation understanding, multilingualism, logical arithmetic, uncertainty/factual restraint, and clarifying questions. Each case is tagged easy, medium, or hard. Language coverage includes German, English, French, Arabic script, Tunisian Derja, and code-switching.

The v2 CI test verifies fixture count and uniqueness, balanced dimensions, difficulty coverage, language coverage, and consistency between each human-authored reference answer and its deterministic rubric. This last check is only an internal fixture-integrity test; it is not a model score.

The numeric evaluator supports locale-style thousands separators such as `1.560` and decimal commas such as `82,8`. Ambiguous separators are treated as multiple plausible numeric interpretations rather than silently assuming one locale. Numeric surface checks still require human review for semantic correctness and units.

Run:

```bash
python -m unittest -v test_messinho_task_benchmark_v2.py
```

As with v1, v2 is isolated under `evaluation/benchmarks/`. It is not training data, and its target answers are not automatically promoted to gold labels. The expanded benchmark still requires independent blind review and actual model-response evaluation before any training or release gate.

The shared loader opens only a regular, non-symlink benchmark file, validates the opened file descriptor and enforces the 2 MiB / 500-case limits. Case dimensions and optional difficulty labels are type-checked before set membership. The public `evaluate_benchmark()` API rejects empty/non-list inputs, malformed cases and over-limit case collections before scoring; missing predictions remain failed cases and all results require human review.


## Benchmark-driven improvement planner

`messinho_improvement_plan.py` turns a saved report into a prioritized skill-gap plan. It accepts both task-level evaluator reports (top-level `benchmark_version`) and live local-checkpoint reports (nested `benchmark.version`). The live runner also emits the same version at the top level; conflicting version metadata is rejected. The planner aggregates pass rates and failure codes by dimension, ranks the weakest areas first and suggests a focused review task.

Run:

```bash
python messinho_improvement_plan.py --report benchmark_report.json --output improvement_plan.json
```

The planner consumes only supplied evaluation results; it does not call a model or generate predictions. Benchmark prompts and target answers remain evaluation-only. Identified gaps should lead to separate, original curriculum examples and competent human review—not copying held-out benchmark cases into training. The planner changes no data, manifests or model weights and does not start training.

## Live local-checkpoint dialogue benchmark

`messinho_live_benchmark.py` connects the held-out v2 benchmark to the actual local MESSINHO scratch inference path. It requires explicit checkpoint and tokenizer paths, verifies their integrity and tokenizer pairing, loads the project-owned model once, and generates a response for each case. The reference answer and rubric are passed only to the evaluator, never to the model prompt. Reports include checkpoint/tokenizer hashes, per-dimension surface pass rates, raw responses, and a mandatory human-review flag. Existing reports are never overwritten.

Run from the repository root:

```bash
python messinho-model/evaluation/messinho_live_benchmark.py \\
  --checkpoint /path/to/approved-checkpoint.pt \\
  --tokenizer /path/to/approved-tokenizer.json \\
  --output /path/to/reports/messinho-v2-run.json
```

Run the harness tests:

```bash
PYTHONPATH=messinho-model/evaluation python -m unittest -v test_messinho_live_benchmark.py
```

The runner is intentionally fail-closed: absent, oversized, mismatched, or invalid artifacts stop evaluation. It performs local CPU inference only and has no provider, download, or network fallback. The benchmark version is derived from a filename ending in `_benchmark_vN`; an unversioned custom file is rejected rather than silently labeled as v2. The report carries the same version in both top-level `benchmark_version` and nested `benchmark.version` fields so the improvement planner can consume it directly. A deterministic rubric pass rate is not a semantic-quality score; every response remains subject to blind human review. Do not run it against held-out cases used for model tuning. The report also includes separate pass counts by language profile and difficulty band so a strong aggregate score cannot hide a weak language or hard-case segment.

The live runner validates the complete in-memory case list before the first model call. Report publication writes and syncs a same-directory temporary file, then atomically creates the final name without replacement. Existing files and dangling symlinks are preserved; a concurrent destination creator wins safely. If the filesystem cannot provide the no-replace link operation, report publication fails closed rather than falling back to an overwrite.
