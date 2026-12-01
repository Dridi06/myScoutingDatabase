# MESSINHO training pipeline

This module trains the project-owned randomly initialized Transformer using causal next-token prediction. It uses the architecture in the sibling `architecture/` directory and does not load pretrained weights or call an external LLM.

## CPU smoke test

Run from this directory:

```bash
PYTHONPATH=../architecture:../checkpoints python -m unittest -v test_messinho_training.py
```

The tests use synthetic token sequences only. They validate shifted targets, isolated document splitting, deterministic training, finite loss, scheduler behavior, and checkpoint round-trip.

## Training API

- `TrainingConfig`: validated, reproducible optimizer and schedule settings.
- `split_documents`: deterministic document-level split before tokenization.
- `train_model`: AdamW, warmup/cosine schedule, gradient accumulation/clipping, validation, early stopping, optional resumable checkpoint.
- `save_training_state` / `load_training_state`: thin adapters to the single integrity-checked checkpoint manager in `messinho-model/checkpoints/`; training and inference therefore share one checkpoint format.

## Data and resource boundary

No corpus is downloaded, scraped, or implicitly loaded. Callers must provide tokenized train and validation sequences. Use only a dataset whose provenance and training rights are documented. Do not start a real corpus run until legal review and resource approval are complete. CPU synthetic smoke tests are permitted. Checkpoint hardening and dataset manifests remain separate later work packages.


## Rights-gated dataset preparation

`messinho_dataset_pipeline.py` connects the approved dataset manifest, content hash, JSONL documents, existing byte-BPE tokenizer and this training API. It:

1. requires an approved manifest and rejects personal-data datasets;
2. verifies the complete source-file SHA-256 and exact record count;
3. splits raw documents before tokenizer fitting;
4. trains tokenizer merges on the training split only, then encodes both splits with that tokenizer;
5. optionally saves the tokenizer and returns a bounded preparation manifest.

The preparation function does **not** start training, download data, persist raw documents or create model weights. The added tests use project-authored synthetic fixtures only. Run them with:

```bash
PYTHONPATH=../architecture:../datasets:../tokenizer python -m unittest -v test_messinho_dataset_pipeline.py
```


## Training-to-inference checkpoint compatibility

Training checkpoints are written through `messinho_checkpoints.save_checkpoint`, including the SHA-256 sidecar manifest used by the local Python inference worker. Pass `tokenizer_sha256` to `train_model(...)` (from `PreparedDataset.metadata`) so the worker can verify that the checkpoint and tokenizer belong together. This avoids a second, incompatible training-only checkpoint format.


## Rights-gated end-to-end training runner

`messinho_train_run.py` is the explicit orchestration entry point for a real project-owned training run. Before tokenizer fitting or model initialization it runs the corpus readiness audit (rights approval, provenance, human review, all six language profiles, task coverage and duplicate checks). It then uses the rights-gated dataset pipeline, fits the tokenizer on the training split only, counts exact content tokens over both splits with that fitted tokenizer (excluding BOS/EOS framing), and blocks before artifact persistence or model training when the configured exact-token floor is not met. It then trains the project-owned Transformer, verifies the checkpoint/tokenizer hash pair, and writes a separate immutable-by-default run report with both diagnostic whitespace estimates and exact tokenizer counts.

The default floor is 5,000,000 exact content tokens as counted by the fitted MESSINHO tokenizer; BOS/EOS framing tokens are excluded. Whitespace counts remain diagnostic estimates only and do not satisfy the training gate. This is a planning threshold, not a guarantee of model quality. Tests may pass a smaller threshold only for temporary synthetic fixtures. The runner refuses to overwrite an existing tokenizer, checkpoint, or run report. It does not download data, call a remote provider, or start automatically in CI.

Run explicitly after corpus and resource approval:

```bash
PYTHONPATH=../architecture:../datasets:../tokenizer:../checkpoints python messinho_train_run.py \\
  --dataset /path/to/approved.jsonl \\
  --manifest /path/to/approved.manifest.json \\
  --tokenizer /path/to/output/tokenizer.json \\
  --checkpoint /path/to/output/messinho.pt
```

The CI test uses only temporary, original synthetic fixtures and verifies that pending rights and insufficient corpus size block before artifacts are created, while an approved fixture completes a tiny end-to-end run with provenance reporting. It does not train on the project's pending dialogue drafts.


## Raw multilingual causal-LM pretraining (separate from dialogue SFT)

`messinho_pretraining_pipeline.py` prepares raw text for causal next-token pretraining. It is intentionally separate from `messinho_dataset_pipeline.py`, which handles task-labelled supervised dialogue examples.

The pretraining path fails closed unless all of the following are true:

1. The dataset manifest is explicitly approved, declares no personal data, and requires per-record source-rights metadata.
2. Every record has an exact, allowlisted source license plus source URL, license evidence, attribution, reviewer and approval reference.
3. Content review is approved, native-language review is approved, and privacy review is cleared.
4. The combined corpus covers all six MESSINHO language profiles, with at least two records per profile for a language-stratified train/validation split.
5. Exact duplicate text and duplicate source-record IDs are absent.
6. An internal deterministic MinHash/LSH pass screens normalized word trigrams; candidate pairs at or above 0.92 Jaccard similarity block preparation. Documents shorter than three tokens receive normalized exact-only screening and are counted explicitly.
7. After tokenizer fitting, the exact tokenizer-token floor is met (default: 5,000,000 content tokens, excluding BOS/EOS; whitespace estimates are diagnostic only).

The tokenizer is fitted only on the training split. The split is stratified by language so each profile is represented in both train and validation. The preparation function does not download data, approve records, persist raw documents or start training.

`messinho_pretraining_run.py` is the explicit training entry point. It uses the project-owned scratch Transformer and the shared integrity-checked checkpoint format. It records source counts, language coverage, dataset/checkpoint/tokenizer hashes and training metrics. It has no network or external model-provider fallback and refuses to overwrite existing artifacts.

Run only after source-specific legal, privacy and native-speaker review has been documented:

```bash
PYTHONPATH=../architecture:../datasets:../tokenizer:../checkpoints python messinho_pretraining_run.py \\\
  --dataset /path/to/approved_pretraining.jsonl \\\
  --manifest /path/to/approved_pretraining.manifest.json \\\
  --tokenizer /path/to/output/pretraining-tokenizer.json \\\
  --checkpoint /path/to/output/messinho-pretraining.pt
```

The tests use only original synthetic fixtures. They prove the rights/review gates and a tiny local checkpoint round-trip; they do not approve or train on the pending project drafts or any external candidate. In particular, FineWeb2 Tunisian Arabic remains a research candidate only until every source record passes the required rights, privacy and language-review gates.


## Direct raw-pretraining gate tests

Run the focused preparation tests from this directory:

```bash
PYTHONPATH=../architecture:../datasets:../tokenizer python -m unittest -v test_messinho_pretraining_pipeline.py
```

The tests use only temporary original synthetic records. They exercise the six-profile split, deterministic tokenizer preparation, per-record source rights, content/language/privacy review, exact and source-record duplicates, declared MinHash cluster exclusions, manifest integrity, corpus-size gates and safe artifact handling. They do not approve, download or train on project drafts or external candidate sources.


The near-duplicate pass is local and deterministic. It uses no external service and runs before document splitting and tokenizer fitting. The preparation report records the algorithm version, threshold, number of records scanned, candidate-pair count and short-document limitation. Candidate explosion or an oversized document fails closed rather than silently skipping the screen.

The MinHash/LSH candidate search is deliberately reported as **non-exhaustive**: a completed scan with no flagged candidate is not a mathematical proof that the corpus contains no near-duplicates. Candidate-pair overflow and oversized documents fail closed; source review and independent corpus QA remain mandatory.
