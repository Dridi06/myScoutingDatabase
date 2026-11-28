# MESSINHO training pipeline

This module trains the project-owned randomly initialized Transformer using causal next-token prediction. It uses the architecture in the sibling `architecture/` directory and does not load pretrained weights or call an external LLM.

## CPU smoke test

Run from this directory:

```bash
PYTHONPATH=../architecture python -m unittest -v test_messinho_training.py
```

The tests use synthetic token sequences only. They validate shifted targets, isolated document splitting, deterministic training, finite loss, scheduler behavior, and checkpoint round-trip.

## Training API

- `TrainingConfig`: validated, reproducible optimizer and schedule settings.
- `split_documents`: deterministic document-level split before tokenization.
- `train_model`: AdamW, warmup/cosine schedule, gradient accumulation/clipping, validation, early stopping, optional resumable checkpoint.
- `save_training_state` / `load_training_state`: model, optimizer, step, configs, best validation loss and CPU RNG state.

## Data and resource boundary

No corpus is downloaded, scraped, or implicitly loaded. Callers must provide tokenized train and validation sequences. Use only a dataset whose provenance and training rights are documented. Do not start a real corpus run until legal review and resource approval are complete. CPU synthetic smoke tests are permitted. Checkpoint hardening and dataset manifests remain separate later work packages.
