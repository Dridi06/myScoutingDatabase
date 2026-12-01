# MESSINHO inference

This folder contains MESSINHO's project-owned autoregressive generation, role-aware chat protocol, linguistic-context adapter, and one-request local CPU worker.

## Implemented technical path

- `messinho_inference.py` generates tokens using only the model object supplied by MESSINHO.
- `messinho_chat.py` serializes system/user/assistant turns, validates message structure, preserves the newest user turn when fitting the context window, and accepts a strictly validated linguistic-context hint.
- The tokenizer is MESSINHO's own byte-level BPE implementation; no pretrained tokenizer package or vocabulary is downloaded.
- `messinho_scratch_worker.py` loads only explicitly configured local checkpoint and tokenizer files. It verifies the checkpoint manifest and tokenizer hash, applies request/configuration and artifact-size limits, runs on CPU, and performs a container-aware memory preflight before model allocation.
- The worker has no network access, hosted-model provider, automatic download, random-weight fallback, or external LLM fallback. Missing or invalid artifacts produce a bounded `unavailable` response.

## Important model-readiness boundary

The technical inference path is implemented, but this does **not** mean MESSINHO has a trained language model. No approved trained checkpoint/tokenizer pair has been delivered for the Staging runtime. Until that exists, Staging must continue to report the local model as unavailable. Randomly initialized temporary weights are used only by isolated integration tests and produce arbitrary tokens; they are not evidence of language competence.

The inference memory estimate is deliberately conservative. It accounts for model weights, checkpoint loading duplication, attention buffers, full-sequence logits, activations, and a fixed process reserve. The worker resolves the current cgroup and its ancestors for both cgroup v1 and v2, then uses the tightest container/host memory reading. If a configured cgroup limit is present but its current usage cannot be read, the memory probe fails closed rather than trusting host-wide RAM.

## Tests

Run the local inference and chat tests:

```bash
PYTHONPATH=../architecture:../tokenizer:../checkpoints:. python -m unittest -v test_messinho_inference.py test_messinho_chat.py test_messinho_scratch_worker.py
```

These tests verify deterministic generation mechanics, chat formatting/context handling, artifact integrity, bounded requests, and local subprocess execution. They do not measure trained language quality or prove that a model checkpoint is ready for Staging.
