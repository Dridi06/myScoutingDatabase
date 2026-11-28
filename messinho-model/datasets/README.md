# MESSINHO dataset governance

This package manages metadata and authorization gates only. It does not collect, download, scrape, or infer rights to any data source.

## Required manifest fields

Each dataset records identity/version, source and provenance, license and evidence URI, SHA-256 content hash, record count, language tags, personal-data flag, rights status, and explicit approver/reference when approved.

## Rights policy

- New datasets default to `pending`; pending and rejected datasets cannot be used for training.
- Approval requires explicit reviewer and approval reference.
- Personal-data datasets are blocked even when a general approval status is supplied; they require a separate legal/privacy design and are not admitted by this prototype.
- A license label or a publicly accessible URL alone is not proof of training rights.
- Chat histories, scout reports, player records, and third-party data must not be used without specific documented legal basis and required approvals.

## Tests

Run from this directory:

```bash
python -m unittest -v test_messinho_dataset_manifest.py
```

All test fixtures are synthetic and internal. No external data source is contacted.

## Authored synthetic dialogue curriculum candidate

`synthetic_dialogue_v0_1.jsonl` contains 17 original, manually authored examples across German, English, Arabic and Tunisian Derja. Each record includes an explicit `TASK` label and a complete system/user/assistant training sequence. The task label and system instruction define the intended behavior; target responses were authored as reference answers rather than copied from heuristic-engine output. Target responses were authored as reference answers rather than copied from heuristic-engine output.

Coverage includes greetings and small talk, thanks, correction, ambiguity, topic changes, follow-up continuity, arithmetic, translation, Arabic/Derja conversation, negation and qualification, uncertainty, scouting evidence boundaries, position knowledge, safe handling of medical/financial uncertainty, instruction following, fact extraction and refusal to fabricate sources.

The companion manifest is deliberately `pending`. The data is not trainable until the project owner/reviewer records an explicit approval and approval reference. The candidate contains no user conversations, player records, third-party corpus text or personal data. It is an initial behavior seed, not a representative language corpus and not evidence of general intelligence.

The training-pipeline regression test checks that all 17 records have unique task labels, explicit user and assistant turns and a non-empty target answer. A separate test confirms that the pending manifest blocks tokenizer creation and training preparation.


## Automated corpus readiness audit

Run a read-only report from this directory:

```bash
python messinho_corpus_readiness.py --dataset synthetic_dialogue_v0_1.jsonl --manifest synthetic_dialogue_v0_1.manifest.json
```

The report checks the actual file hash and record count, required provenance/license metadata, explicit approval evidence, personal-data flag, all six planned language profiles, duplicate records, task labels and the configured minimum corpus size. Its token count is only a whitespace estimate. The default minimum is the 5-million-token pilot planning target; it is not a quality guarantee.

Add `--require-trainable` to make the command exit non-zero unless every gate passes. CI runs the report-only mode so the current intentionally pending dataset is visible without making normal development CI fail. This tool never approves data and never starts training.
