# MESSINHO authored dialogue draft v0.1 — 2026-11-28

## Branch and safety boundary

- Repository: `Dridi06/myScoutingDatabase`
- Working branch: `feature/messinho-conversation-engine`
- Base branch remains untouched.
- No production, Render, Supabase, live user/scout/player data or active model weights were changed.
- No training was started and no model provider was connected.

## Implemented

- Added `messinho-model/datasets/authored_dialogue_draft_v0_1.jsonl` with 24 original project-authored synthetic conversation examples.
- Added `messinho-model/datasets/authored_dialogue_draft_v0_1.manifest.json` with rights status `pending`.
- Current draft distribution: 11 German and 13 English records; four records in each of the six task categories: smalltalk, dialogue_context, reasoning_math, translation_explanation, uncertainty_safety and football_scouting.
- Each record follows the strict record field contract: `text`, `language_profile`, `task_category`, `review_status`, `reviewed_by`, `review_reference`.
- Each record is deliberately marked `pending_review`; reviewer and review reference are blank. The manifest hash is an explicit placeholder until review and finalization.

## Governance

- This batch is a human-review queue, not training data.
- The existing training preparation pipeline requires `review_status=approved` and non-empty reviewer evidence; it must reject these records in their current state.
- No human review, owner rights approval or native-speaker review is claimed.
- This batch covers only German and English. French, Spanish, Modern Standard Arabic and Tunisian Derja need separately authored and reviewed batches.
- The six-language corpus gate, six task-category gate, legal/provenance checks, duplicate checks and minimum pilot size remain mandatory.
- Benchmark v1/v2 content remains evaluation-only and was not copied.

## Next steps

1. Conduct actual human content/language review of all 24 records and record traceable references.
2. Expand separate draft batches for French, Spanish, Arabic and Tunisian Derja; require competent reviewers, especially for dialect and script/code-switching.
3. Generate the finalized dataset SHA-256 only after content changes and review are complete; update the manifest with actual evidence and explicit approval.
4. Run the corpus readiness audit and pipeline rejection tests; do not train until every gate passes.
5. Keep architecture unchanged until data quality, corpus size and hardware budget are independently established.

## Honest status

The new authored draft improves the curriculum starting point, but it does not create language competence by itself. No training has run, no trainable corpus is approved, no production checkpoint exists, and the local scratch model is not ready to replace the configured chat runtime.
