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
