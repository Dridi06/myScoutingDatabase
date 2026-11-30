# MESSINHO Transformer architecture

A project-owned decoder-only causal Transformer matching the reviewed v0 baseline:
4 blocks, width 128, 4 heads, SwiGLU width 512, pre-norm RMSNorm, RoPE,
causal self-attention, 256-token context, 4,096-token vocabulary and tied
input/output embeddings.

All weights are initialized from random values. This module never loads a
checkpoint or calls an external model provider. It is a small training-pipeline
proof, not a capable assistant.

## Model scaling profiles

See [MODEL_SIZE_PROFILES.md](MODEL_SIZE_PROFILES.md) and run the transparent
parameter/memory estimator:

```bash
PYTHONPATH=. python messinho_model_sizing.py
```

The profiles are planning candidates only. The estimator does not change the
default model configuration or replace a measured hardware benchmark.

## Tests

Run focused tests (requires PyTorch):

```bash
python3 -m unittest discover -s messinho-model/architecture -p 'test_*.py' -v
```
