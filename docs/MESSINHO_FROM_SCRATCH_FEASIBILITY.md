# MESSINHO — From-scratch model feasibility

**Date:** 2026-11-28  
**Repository:** `Dridi06/myScoutingDatabase`  
**Branch:** `feature/messinho-conversation-engine`  
**Decision:** train MESSINHO's own language model from randomly initialized weights. No pretrained model checkpoint is permitted as the base.

## 1. Available hardware and constraints

The only user-owned development device currently confirmed is an iPhone. The exact iPhone model, RAM capacity and storage capacity have not been supplied.

An iPhone is suitable for:
- project steering, code review and GitHub-based documentation;
- reviewing training data samples and evaluation reports;
- possibly running a small quantized inference demo later, if a compatible app/runtime and device memory permit it.

An iPhone is **not a realistic primary training machine** for a transformer language model from random initialization. iOS memory limits, sustained thermal/power limits, lack of a normal CUDA training stack and the need for long, repeatable training sessions make it unsuitable for this role. We will not attempt to train the model on the phone or risk the device.

## 2. Zero-cost development route

Use the iPhone as the control/review device and develop the source code in the existing GitHub feature branch. For the first actual training experiment, evaluate a free hosted notebook environment such as Google Colab Free.

Important constraints:
- Free accelerator availability, GPU type, RAM, session duration and quotas are variable and not guaranteed.
- The project must save checkpoints and training state to durable storage frequently; notebook sessions can disconnect.
- No paid upgrade, cloud server, GPU rental or API subscription is authorized by this plan.
- If free compute is unavailable, continue implementing and testing the pipeline locally with tiny synthetic tests; do not silently incur costs.

## 3. What the first model can realistically prove

The first target is a **technical proof of the training pipeline**, not a useful general-purpose assistant.

Suggested initial envelope, to be finalized in the model blueprint:
- decoder-only transformer;
- approximately 1–5 million parameters for the first training proof;
- short context and small batches;
- a compact tokenizer and a small, documented pilot corpus;
- random weight initialization, with a recorded seed and full configuration;
- training on a free accelerator only if one is actually available.

A model in this size range may learn simple statistical patterns from its tiny corpus and generate short text. It will not be expected to hold natural conversations, possess broad knowledge, reason reliably or compete with modern assistants. A falling training loss alone is not evidence of useful intelligence.

## 4. Scale reality check

Training memory is not just the model weights. Gradients, optimizer state, activations, sequence length, batch size and framework overhead add substantial memory use. As a rough planning heuristic, conventional Adam-style training can require around 16 bytes per parameter for weights, gradients and optimizer state before activation and runtime overhead; actual requirements vary by precision and implementation.

| Scale | Approximate parameter-state memory only | Practical meaning |
|---|---:|---|
| 1–5M | 16–80 MB | Small pipeline proof; activations and runtime add overhead |
| 100M | ~1.6 GB | Much heavier; activations and context can dominate |
| 1B | ~16 GB | Not a realistic first free-iPhone/Colab target; total training memory is substantially higher |

These are order-of-magnitude planning estimates, not hardware guarantees or a promise that a given notebook can train the model. Useful conversational quality from scratch requires far more high-quality tokens, compute, experimentation and evaluation than the initial proof.

## 5. Data and legal constraints

Before any corpus is assembled:
- record each source, owner, licence/terms, access date and permitted use;
- use only public-domain, permissively licensed or specifically authorized material;
- do not assume that publicly accessible text may be used for model training;
- exclude private scout/player/customer conversations and personal data unless a separate lawful basis, purpose, minimization and retention policy has been reviewed;
- deduplicate, filter spam/low-quality material and keep held-out evaluation data separate;
- version and hash every dataset snapshot.

The first pipeline test should use synthetic text written for the project and/or a very small corpus with clearly documented rights. No bulk scraping is authorized.

## 6. Acceptance criteria for the first training proof

The first from-scratch run is accepted only when all of the following are reproducible:
1. Model weights are initialized from random values; no pretrained checkpoint is loaded.
2. Tokenizer vocabulary and configuration are versioned and tested for Unicode/German text.
3. Training loss decreases on the training split, while a separate held-out loss is recorded.
4. A checkpoint and optimizer/training state can be saved and resumed.
5. A fresh process can reload the checkpoint and produce output.
6. The random seed, dataset version/hash, code commit, hyperparameters, runtime and logs are recorded.
7. No secrets, private data or model artifacts are committed to Git.
8. The report clearly labels the result as a tiny technical proof, not a capable conversational model.

## 7. Explicit non-goals at this stage

- No pretrained model or third-party model weights as a starting point.
- No Ollama/vLLM deployment decision; these are possible serving tools, not the model.
- No GPU host, paid cloud service, paid API, Render variable or Supabase change.
- No production deployment and no changes to `main`.
- No claim that MESSINHO can already converse using its own model.

## 8. Next small step

**Step 2 — model blueprint only:** specify and review the first decoder-only model's dimensions, tokenizer interface, initialization, context length, training objective and deterministic tests. Do not start a training run until that blueprint and the pilot data plan are reviewed.

**Current conclusion:** with an iPhone only, we can direct and implement the project but cannot realistically train the model on-device. A free hosted notebook may enable a tiny proof-of-concept, subject to availability. A useful from-scratch conversational model will later require materially greater compute and lawful training data.
