# MESSINHO dataset governance

This package manages metadata and authorization gates only. It does not collect, download, scrape, or infer rights to any data source.

## Dataset-level manifest

Each dataset records identity/version, source and provenance, license and evidence URI, SHA-256 content hash, record count, declared language tags, personal-data flag, rights status, and explicit approver/reference when approved.

Manifest writes through `save_manifest()` are create-only by default and use a flushed, same-directory temporary file plus atomic no-clobber installation. Replacing an existing manifest requires the explicit `overwrite=True` argument; replacement swaps the destination entry itself and does not follow a symbolic link. Manifest loading rejects duplicate JSON keys, missing required fields, and unsupported extra fields. Keep finalized manifests immutable after their content hash and approvals have been reviewed.

## Required per-record metadata

Every record intended for training must include exactly these fields:

- `text`: complete training document/conversation with its TASK label.
- `language_profile`: one of `de`, `en`, `fr`, `es`, `ar`, `ar-tn`.
- `task_category`: one of `smalltalk`, `dialogue_context`, `reasoning_math`, `translation_explanation`, `uncertainty_safety`, `football_scouting`.
- `review_status`: must be `approved`; pending/rejected examples are blocked.
- `reviewed_by` and `review_reference`: traceable human content-review evidence.
- `language_review_status`: must be `approved`; `language_reviewed_by` and `language_review_reference` must identify a real, traceable language review.
- `privacy_review_status`: must be `cleared`; `privacy_reviewed_by` and `privacy_review_reference` must identify a real, traceable privacy review.
- Content, language and privacy reviews are independent gates. One review status cannot stand in for another; the pipeline never infers approval from the text or from a reviewer name alone.

The readiness audit checks actual record-level language and task coverage, not just language declarations in the manifest. Every task category must occur in every language profile (all 36 language/task combinations), and each TASK label must agree with its record-level task category. The preparation pipeline rejects incomplete or unreviewed records before tokenizer fitting.

## Record-level source rights

For a dataset that combines multiple upstream sources or has different licenses per record, set
`record_level_rights_required: true` in its manifest. Every record must then retain:

- `source_dataset_id`, `source_record_id`, and `source_uri`;
- `source_license_identifiers` as a non-empty list of the source's exact SPDX identifiers/URLs;
- `source_license_evidence_uri` and `source_attribution`;
- `source_rights_status: approved`, `source_approved_by`, and `source_approval_reference`.

A missing, mixed/unclear, pending, or rejected record is blocked. The current fail-closed allowlist accepts exactly one license per record: `CC0-1.0`, `CC-BY-4.0`, `ODC-BY-1.0`, or `PDDL-1.0`, either as the exact SPDX identifier or as its canonical HTTPS URL on `spdx.org`. Unknown identifiers, non-canonical URLs, multiple/ambiguous identifiers, share-alike, non-commercial (`NC`), no-derivatives (`ND`), and all other licenses are blocked even if a record is marked approved. This is a conservative engineering gate, not a legal determination that any listed source is suitable; each dataset still requires documented source-specific review and attribution. Unknown record fields are rejected rather than silently discarded. For a single-source dataset with one uniform license, the dataset-level manifest remains the rights authority; do not set the record-level flag unless every record can satisfy it.

## Rights policy

- New datasets default to `pending`; pending and rejected datasets cannot be used for training.
- Approval requires explicit reviewer and approval reference.
- Personal-data datasets are blocked even when a general approval status is supplied; they require a separate legal/privacy design and are not admitted by this prototype.
- A license label or a publicly accessible URL alone is not proof of training rights.
- Chat histories, scout reports, player records, and third-party data must not be used without specific documented legal basis and required approvals.

## Tests

Run from this directory:

```bash
python -m unittest -v test_messinho_dataset_manifest.py test_messinho_corpus_readiness.py
```

All test fixtures are synthetic and internal. No external data source is contacted.

## Authored synthetic dialogue curriculum candidate

`synthetic_dialogue_v0_1.jsonl` contains 17 original, manually authored examples across German, English, Arabic and Tunisian Derja. Each record includes an explicit `TASK` label and a complete system/user/assistant training sequence. It predates the new record-level metadata schema and remains intentionally blocked by its pending manifest and missing review metadata. It is not trainable.

Coverage includes greetings and small talk, thanks, correction, ambiguity, topic changes, follow-up continuity, arithmetic, translation, Arabic/Derja conversation, negation and qualification, uncertainty, scouting evidence boundaries, position knowledge, safe handling of medical/financial uncertainty, instruction following, fact extraction and refusal to fabricate sources.

The candidate contains no user conversations, player records, third-party corpus text or personal data. It is an initial behavior seed, not a representative language corpus and not evidence of general intelligence.

## Automated corpus readiness audit

Run a read-only report from this directory:

```bash
python messinho_corpus_readiness.py --dataset synthetic_dialogue_v0_1.jsonl --manifest synthetic_dialogue_v0_1.manifest.json
```

The report checks the actual file hash and record count, rights/provenance, all six declared and observed language profiles, all six task categories, per-record human review, duplicates, TASK labels and the configured minimum corpus size. Its token count is only a whitespace estimate. The default minimum is the 5-million-token pilot planning target; it is not a quality guarantee.

Add `--require-trainable` to make the command exit non-zero unless every gate passes. CI runs the report-only mode so the current intentionally pending dataset is visible without making normal development CI fail. This tool never approves data and never starts training.


## Authored dialogue draft v0.1 (review queue only)

- File: `authored_dialogue_draft_v0_1.jsonl` (24 original examples).
- Manifest: `authored_dialogue_draft_v0_1.manifest.json`.
- Current coverage: German (11 records) and English (13 records), with four records in each of the six task categories.
- Every record is marked `pending_review`; reviewer and review reference are intentionally blank.
- Manifest rights status is `pending`; its content hash is an explicit placeholder until the draft has been reviewed and finalized.
- This is an authoring/review queue, not a trainable dataset. The existing preparation pipeline must reject it. Do not change review status to `approved`, invent reviewer references, or approve rights merely to pass validation.
- French, Spanish, Modern Standard Arabic and Tunisian Derja are not represented in this batch. They require separate authored batches and competent language review.
- Before any future training use: review every record, record real reviewer identity/reference, finalize the file, calculate SHA-256, update the manifest, document source/rights approval, then run the readiness audit. The six-language coverage and minimum corpus-size gates remain mandatory.


## Multilingual dialogue draft v0.1 (review queue only)

- File: `multilingual_dialogue_draft_v0_1.jsonl` (24 original examples).
- Manifest: `multilingual_dialogue_draft_v0_1.manifest.json`.
- Profiles: French (`fr`), Spanish (`es`), Modern Standard Arabic (`ar`) and Tunisian Derja (`ar-tn`), six examples per profile.
- Task coverage: each of the six task categories appears four times across this batch.
- All records are marked `pending_review`; reviewer and review reference are intentionally blank.
- Manifest rights status is `pending`; the hash is intentionally a placeholder until language/content review and finalization.
- This is not trainable data. It requires competent human review for every language, with particular attention to MSA grammar/script and Tunisian Derja, natural dialect usage, Arabizi/code-switching and negation.
- This batch does not replace the German/English draft. Both batches remain review queues and neither is approved.


## Validating and applying a completed review worksheet

Use `messinho_review_apply.py` after qualified reviewers have completed the exported CSV. The default command is read-only and validates that every worksheet row still refers to the exact source record:

```bash
python messinho_review_apply.py \
  --dataset authored_dialogue_draft_v0_1.jsonl \
  --worksheet review_queue.csv
```

Only after a human has completed and checked the worksheet, an operator may explicitly request a separate candidate copy:

```bash
python messinho_review_apply.py \
  --dataset authored_dialogue_draft_v0_1.jsonl \
  --worksheet review_queue.csv \
  --apply \
  --output authored_dialogue_reviewed_candidate_v0_1.jsonl
```

The importer rejects stale/edited record identities, changed review text or provenance columns, duplicate or missing rows, unsupported status values, partial reviewer evidence, timezone-naive timestamps, and source-rights approvals without complete provenance and one license from the current allowlist. The source path, record/text hashes, language/task labels and provenance columns are bound to the exact exported record and cannot be edited in the worksheet. It applies only review metadata; it never changes the source text, provenance fields, original JSONL, or manifest. The output must be a new path. Candidate creation uses exclusive no-clobber creation and refuses existing files or symbolic-link destinations. Review-queue CSV export is staged in a same-directory temporary file with restrictive permissions and is atomically installed; the default mode never overwrites an existing destination, and explicit overwrite replaces the destination entry rather than following a symbolic link. All exported text cells are spreadsheet-formula-safe, including provenance identity columns; the importer compares those columns against the same escaped representation and restores the original record values unchanged.

The imported reviewer names and references are human-entered audit metadata, not cryptographic identity verification or a legal opinion. This operation does not approve the dataset manifest, prove the reviewer's authority, make the corpus trainable, or start tokenizer fitting/training. After review, the owner must separately inspect the candidate, complete source-specific rights approval, finalize the manifest hash and record count, and run the complete readiness audit. Do not copy candidate files into the training path before those separate gates pass.

## Human language review protocol

See `LANGUAGE_REVIEW_GUIDE.md` for record-level review evidence, shared acceptance criteria, profile-specific checks for German, English, French, Spanish, Modern Standard Arabic and Tunisian Derja, task-specific checks and the release rule. The guide is a review protocol only; it does not approve any record.


## Deterministic human review queue exporter

Use `messinho_review_queue.py` to export one or more JSONL draft datasets into a single CSV worksheet:

```bash
python messinho_review_queue.py \
  --dataset synthetic_dialogue_v0_1.jsonl \
  --dataset authored_dialogue_draft_v0_1.jsonl \
  --dataset multilingual_dialogue_draft_v0_1.jsonl \
  --output review_queue.csv
```

The exporter assigns a stable 16-character record ID from the source path, line number and a SHA-256 hash of the **canonical complete JSON record**; a separate text SHA-256 is also included. Any metadata or text change therefore creates a new review identity. The worksheet has independent fields for content, language, privacy and source-rights evidence. Missing gates are shown as `missing`, and reviewer/approval fields remain blank; the exporter never fills them automatically. Include the legacy `synthetic_dialogue_v0_1.jsonl` batch as shown: its rows intentionally appear with missing metadata so reviewers can annotate or reject them; they are not silently upgraded or approved. The CSV includes the complete text, current review metadata, and blank reviewer-only fields for review date, result and notes. Existing CSV files are never overwritten unless `--overwrite` is explicitly supplied, protecting completed reviewer work. It is read-only with respect to source JSONL and manifests; it never approves records, invents reviewer evidence, changes rights status or starts training. Malformed input fails closed. Tests run in the from-scratch model CI workflow.


## Token budget and balance reporting

The read-only readiness report now breaks the existing whitespace-token estimate down by language profile, task category, and each language/task pair. These subtotals make corpus imbalance visible before any tokenizer is fitted. The subtotals must add back to the overall whitespace estimate. They remain estimates only: exact model-token counts are not reported until a tokenizer has been fitted on an approved training split. Do not fit the tokenizer on pending drafts or held-out evaluation data merely to obtain a token count.


## Legacy dialogue metadata review queue

`legacy_dialogue_review_queue_v0_1.jsonl` is a separate 17-record copy of the original `synthetic_dialogue_v0_1.jsonl`. It adds proposed `language_profile` and `task_category` values, changes the TASK prefix in the copy to the corresponding category namespace, and sets every `review_status` to `pending_review`. `reviewed_by` and `review_reference` remain blank. The original source file is not modified.

The proposed classifications are administrative suggestions, not language-expert judgments. In particular, the translation examples are classified by their target/output language. Every row still requires a competent human review of both language and task classification. The manifest remains `rights_status: pending`; no record is trainable. The current 17-record batch does not cover French or Spanish and does not satisfy the 36-pair language/task coverage gate. Do not mark records approved or populate reviewer evidence until an actual review has occurred.


## Preliminary AI-assisted dialogue reviews

The following reports are triage aids only. They are **not** human language certification, rights approval or training authorization:

- `LEGACY_DIALOGUE_PRE_REVIEW_v0_1.md`: preliminary review of the 17-record legacy metadata queue.
- `AUTHORED_DIALOGUE_PRE_REVIEW_v0_1.md`: preliminary review of the 48 German/English and multilingual draft records.

Every record remains `pending_review`. Use `LANGUAGE_REVIEW_GUIDE.md` and the deterministic CSV exporter to collect actual reviewer identity, date, result, notes and traceable evidence. Tunisian Derja requires a competent native reviewer. Rights approval remains a separate project-owner decision.


## Current draft inventory snapshot — 2026-11-29

- 17 original legacy examples: 639 estimated whitespace tokens; this source file predates the current record metadata schema and remains blocked.
- 24 authored draft examples: 996 estimated whitespace tokens.
- 24 multilingual draft examples: 941 estimated whitespace tokens.
- Total: 65 distinct draft examples and approximately 2,576 whitespace tokens. The separate 17-record legacy review queue is a metadata/TASK copy of the original 17, not an additional set of unique examples.
- The 48 newer drafts cover all 36 language-profile/task-category combinations. The legacy 17-record subset is incomplete for French and Spanish.
- Every record remains pending_review; reviewer evidence is empty. Dataset manifests remain rights_status: pending, with no owner approval evidence. The two newer draft manifests retain placeholder hashes until content review and finalization.
- Automated governance tests assert this pending state and block training. A passing test is not a human review or rights approval.
- No tokenizer fit, training, checkpoint, deployment, database mutation or production change has been performed.

## Prepared human review worksheet (2026-11-29)

A deterministic export of the three current draft inputs is committed as `review_queue_v0_1.csv` (65 records: 17 legacy synthetic examples, 24 German/English authored drafts, 24 multilingual drafts). It follows the review exporter field contract and includes stable record IDs, canonical-record SHA-256, text SHA-256, source/line identity, independent content/language/privacy/source-rights review fields, and the complete draft text.

The worksheet is a review aid only. All source manifests and JSONL files remain unchanged; no reviewer identities, review references, approvals, rights statuses or hashes were filled in. Missing review/rights metadata remains visibly missing or pending. Re-export after any source-record change and do not treat this committed snapshot as current if the source JSONL files change.


## Spreadsheet-safe review export

The review queue CSV is intended to be opened in spreadsheet applications. Before writing the CSV, the exporter prefixes text cells whose first meaningful character is `=`, `+`, `-`, or `@` with an apostrophe. Leading whitespace, control characters, and a UTF-8 BOM are considered when detecting the first meaningful character. This prevents untrusted draft text or reviewer notes from being interpreted as formulas. The JSONL source, in-memory review rows, and their SHA-256 identities are not changed; neutralization applies only to the CSV presentation layer. Numeric values remain numeric.


## Combined multilingual corpus readiness

The collection audit combines partial language batches for aggregate token and coverage accounting without relaxing any component dataset's rights, provenance, privacy, hash, or human-review checks. Run it from this directory:

```bash
python messinho_corpus_collection_readiness.py \
  --dataset-manifest synthetic_dialogue_v0_1.jsonl=synthetic_dialogue_v0_1.manifest.json \
  --dataset-manifest authored_dialogue_draft_v0_1.jsonl=authored_dialogue_draft_v0_1.manifest.json \
  --dataset-manifest multilingual_dialogue_draft_v0_1.jsonl=multilingual_dialogue_draft_v0_1.manifest.json
```

Every dataset/manifest pair is checked independently. The collection then aggregates all six language profiles, all six task categories and all 36 language/task combinations, applies the 5-million-token minimum to the combined collection, and blocks duplicate dataset IDs or duplicate normalized records across batches. It is report-only by default; `--require-trainable` returns a non-zero exit code unless every collection and component gate passes. It never merges or rewrites source files, approves data, fits a tokenizer or starts training. The legacy review-queue copy is deliberately excluded because it duplicates the original 17-record source batch.
