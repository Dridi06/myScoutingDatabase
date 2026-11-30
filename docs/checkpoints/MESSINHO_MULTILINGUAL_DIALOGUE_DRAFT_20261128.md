# MESSINHO multilingual dialogue draft v0.1 — 2026-11-28

## Branch and safety boundary

- Repository: `Dridi06/myScoutingDatabase`
- Working branch: `feature/messinho-conversation-engine`
- No changes to `main`, production Render, production Supabase, live user/scout/player data or active model weights.
- No training was started and no external model provider was connected.

## Implemented

- Added `messinho-model/datasets/multilingual_dialogue_draft_v0_1.jsonl` with 24 original draft examples.
- Added `messinho-model/datasets/multilingual_dialogue_draft_v0_1.manifest.json`.
- Coverage: six examples each for French (`fr`), Spanish (`es`), Modern Standard Arabic (`ar`) and Tunisian Derja (`ar-tn`).
- All six task categories are represented four times each across this batch.
- All records have the exact required schema and are marked `pending_review`; reviewer fields remain blank.
- Manifest rights status remains `pending`; the hash is deliberately a placeholder pending review and finalization.

## Quality and legal status

- These examples are initial authored drafts, not proof of native-level language quality.
- Every example requires competent human language/content review. Tunisian Derja requires particular attention to natural dialect, Arabizi, Arabic script, code-switching, negation and local usage.
- No reviewer, rights approval or native-speaker validation is claimed.
- The batch is not trainable. The existing dataset pipeline must reject pending records and pending rights status.
- The earlier German/English batch remains a separate pending review queue. Together, the two batches provide draft coverage for all six language profiles, but remain far below the 5-million-token pilot target.
- Benchmark v1/v2 and all evaluation-only cases remain excluded.

## Regression protection

- Extended corpus-readiness tests to assert that this multilingual batch is blocked while review, manifest hash and rights approval remain pending.
- The test also checks observed language counts and all six task categories.

## Next steps

1. Obtain real language/content reviews for both draft batches; correct examples and record traceable reviewer references.
2. Finalize dataset bytes, calculate actual SHA-256 values and update manifests only after review.
3. Obtain explicit owner/legal approval with real evidence; never infer approval from authorship alone.
4. Combine approved language batches into a versioned six-language corpus, deduplicate and run readiness gates.
5. Build out the much larger language foundation corpus before training; 48 short examples are not enough for model competence.
6. Only after legal/data gates and hardware budget are satisfied, run a small reproducible pilot and evaluate each language separately.

## Honest status

The curriculum now has 48 authored draft examples across all six planned profiles. None is approved for training. No training has run, no production checkpoint exists, and the own model is not yet a replacement for the configured conversation runtime.
