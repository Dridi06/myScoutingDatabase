# MESSINHO dataset governance

This package manages metadata and authorization gates only. It does not collect, download, scrape, or infer rights to any data source.

## Dataset-level manifest

Each dataset records identity/version, source and provenance, license and evidence URI, SHA-256 content hash, record count, declared language tags, personal-data flag, rights status, and explicit approver/reference when approved.

## Required per-record metadata

Every record intended for training must include exactly these fields:

- `text`: complete training document/conversation with its TASK label.
- `language_profile`: one of `de`, `en`, `fr`, `es`, `ar`, `ar-tn`.
- `task_category`: one of `smalltalk`, `dialogue_context`, `reasoning_math`, `translation_explanation`, `uncertainty_safety`, `football_scouting`.
- `review_status`: must be `approved`; pending/rejected examples are blocked.
- `reviewed_by` and `review_reference`: traceable human language/content review evidence.

The readiness audit checks actual record-level language and task coverage, not just language declarations in the manifest. All six language profiles and task categories must be represented. The preparation pipeline rejects incomplete or unreviewed records before tokenizer fitting.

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
