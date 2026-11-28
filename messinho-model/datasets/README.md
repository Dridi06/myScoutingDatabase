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

`synthetic_dialogue_v0_1.jsonl` contains 17 original, manually authored examples across German, English, Arabic and Tunisian Derja. It covers greetings, small talk, correction, clarification, topic changes, arithmetic, translation, dialogue continuity, scouting evidence boundaries, negation/qualification and uncertainty.

Its companion manifest is deliberately `pending`. The data is not trainable until the project owner/reviewer records an explicit approval and approval reference. The candidate contains no user conversations, player records, third-party corpus text or personal data. Its examples are an initial format/behavior seed only, not a representative language corpus and not evidence of general intelligence.
