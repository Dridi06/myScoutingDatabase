# MESSINHO corpus readiness audit — 2026-11-28

## Scope and safety
- Repository: `Dridi06/myScoutingDatabase`
- Working branch: `feature/messinho-conversation-engine`
- Scope: local model training-data governance only.
- No Render deployment, no Supabase access or migration, no production/main change, no player/scout/user data access, no model training and no model-weight changes.

## Verified baseline
- Existing authored candidate: `messinho-model/datasets/synthetic_dialogue_v0_1.jsonl`, 17 records.
- Companion manifest: `synthetic_dialogue_v0_1.manifest.json`, rights status `pending`.
- Manifest declares only de/en/ar/ar-tn; fr/es coverage is absent.
- Existing manifest SHA and record count are checked by the existing governance tests.
- The separate 100-case benchmark v2 remains evaluation-only and is not included in training.

## Implemented
- Added `messinho_corpus_readiness.py`, a read-only audit that checks:
  - JSONL structure and non-empty text;
  - actual SHA-256 against manifest;
  - actual record count against manifest;
  - provenance and licence-evidence metadata;
  - explicit approved status, approver and approval reference;
  - personal-data exclusion;
  - all six planned language profiles (de/en/fr/es/ar/ar-tn);
  - duplicate records and task labels;
  - configurable minimum approximate token count (default 5 million pilot target).
- Added six tests for successful configurable fixtures and blocking cases: pending rights, missing language profiles, personal data, hash tampering and insufficient corpus size.
- Added the tests and a report-only audit step to the Python model CI workflow.
- Documented use and limitations in `messinho-model/datasets/README.md`.

## Important interpretation
- The token estimate uses whitespace splitting and is not the model tokenizer's exact token count.
- CI report-only mode intentionally does not fail merely because the real candidate is pending. The separate unit tests prove that the gates block trainability.
- `--require-trainable` makes the CLI exit non-zero unless all gates pass.
- The audit never approves data, downloads sources, scrapes, edits manifests or starts training.

## Current blockers
The 17-example candidate is **not trainable**: rights status is pending, the six-profile language coverage is incomplete, and its size is far below the 5-million-token pilot planning target. No corpus training should begin.

## CI / next step
The workflow has been extended; its run on the resulting branch HEAD must complete before this checkpoint is considered CI-verified. Next work should expand original, manually authored curriculum data in small reviewed batches, maintain source/provenance metadata, and keep the manifest pending until the owner/legal review explicitly approves it. Never use private chats, player records, scout reports or unlicensed scraped text as training material.
