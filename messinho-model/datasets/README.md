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
