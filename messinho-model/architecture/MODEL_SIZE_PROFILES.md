# MESSINHO model-size profiles

This is a planning calculator for the existing project-owned decoder-only Transformer. It does not change the default architecture, train a model, allocate hardware, or claim language capability.

Run from this directory:

```bash
PYTHONPATH=architecture python architecture/messinho_model_sizing.py
```

## Profiles

| Profile | Vocabulary | Context | Layers | Width | Heads | FFN width |
|---|---:|---:|---:|---:|---:|---:|
| pilot | 4,096 | 256 | 4 | 128 | 4 | 512 |
| pilot_plus | 8,192 | 512 | 6 | 256 | 8 | 1,024 |
| research_baseline | 16,000 | 1,024 | 8 | 512 | 8 | 2,048 |

- `pilot` exactly matches the current architecture and remains the engineering smoke-test model.
- `pilot_plus` is a possible measured scale-up, not a selected training configuration.
- `research_baseline` is a later research candidate, not a commitment or current requirement.

## What the calculator reports

- Exact parameter count for the current tied-embedding, bias-free architecture.
- FP32 checkpoint weight-size estimate.
- Persistent training-state estimate for FP32 or BF16 parameters/gradients plus FP32 Adam moments.
- Descriptive training-token-to-parameter ratio for the supplied token budget.

The training-state estimate deliberately excludes activations, attention workspaces, CUDA/runtime overhead, allocator fragmentation, data batches and optional FP32 master weights. It is therefore a lower-bound planning figure, not a GPU-RAM requirement. Actual peak memory and throughput must be measured on the target hardware before selecting a profile.

The token-to-parameter ratio is descriptive only. It is not a convergence target, quality threshold, or competence guarantee. Five million tokens can validate a small experimental training pipeline; it does not make any of these profiles a capable general assistant by itself.

No default model config is changed by this calculator.
