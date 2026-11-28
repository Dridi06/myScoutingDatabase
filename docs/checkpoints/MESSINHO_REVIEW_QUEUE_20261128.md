# MESSINHO deterministic human review queue — 2026-11-28

## Implemented

- Added `messinho_review_queue.py`, a read-only CSV exporter for one or more JSONL draft datasets.
- Each record receives a deterministic 16-character review ID derived from source path, line number and text content.
- The CSV includes language profile, task category, current review state, reviewer evidence fields and the full text to review.
- Missing review metadata is displayed as missing/blank; it is never filled with invented values.
- Added six tests for source immutability, deterministic IDs, multiple inputs, multiline CSV round-trips and fail-closed malformed input handling.
- Added the tests to the model CI workflow.

## Use

Run from `messinho-model/datasets`:

```bash
python messinho_review_queue.py \
  --dataset authored_dialogue_draft_v0_1.jsonl \
  --dataset multilingual_dialogue_draft_v0_1.jsonl \
  --output review_queue.csv
```

The generated CSV is a working sheet for qualified human review. Reviewers must follow `LANGUAGE_REVIEW_GUIDE.md` and record their evidence through the governed dataset-editing process. The exporter itself does not update JSONL records or manifests.

## Safety and current status

- Both authored batches still contain 48 total draft records, all pending review.
- Dataset rights remain pending; no record is approved for training.
- The exporter does not approve data, change source files, generate reviewer identities, infer legal rights, or start training.
- No model training, provider integration, deployment, Supabase change, production change or main-branch change was made.
