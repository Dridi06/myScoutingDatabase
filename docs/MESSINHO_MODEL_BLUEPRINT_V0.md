# MESSINHO model blueprint v0 — tiny from-scratch proof

**Date:** 2026-11-28  
**Status:** proposed technical baseline for review; not a production model  
**Initialization:** all trainable weights start from random initialization  
**Pretrained checkpoints:** prohibited

## 1. Purpose and non-claims

This blueprint defines the smallest useful engineering experiment for proving that MESSINHO can tokenize text, initialize its own neural network, train next-token prediction, save/resume weights and evaluate held-out text.

It is not a plan for a capable general assistant. A roughly 1.57M-parameter model trained on a small pilot corpus will have very limited capacity and may produce weak or incoherent text. It is a pipeline proof only. No one should describe it as ChatGPT-level, autonomous, knowledgeable or production-ready.

## 2. Proposed architecture

A compact decoder-only Transformer with causal self-attention:

| Component | Initial value |
|---|---:|
| Vocabulary | 4,096 tokens, byte fallback required |
| Context length | 256 tokens |
| Transformer blocks | 4 |
| Hidden width | 128 |
| Attention heads | 4 |
| Head width | 32 |
| Feed-forward width | 512 |
| Feed-forward activation | SwiGLU |
| Normalization | Pre-norm RMSNorm |
| Position handling | RoPE |
| Attention mask | Causal |
| Embedding/output weights | Tied |
| Linear biases | Disabled in initial baseline |
| Dropout | 0.1 during training; 0 during evaluation |
| Objective | Causal next-token cross-entropy |

Estimated parameter count: approximately **1.57 million** with tied token embeddings and the dimensions above. The implementation must print and test the actual parameter count; the estimate is not a substitute for counting the instantiated model.

### Why these choices

- Decoder-only next-token prediction is a clear, testable first language-model objective.
- A small width and four blocks keep the proof-of-concept modest.
- RoPE avoids a learned absolute-position table and gives a well-defined positional mechanism.
- RMSNorm and SwiGLU are explicit, well-understood components.
- Tied input/output embeddings reduce parameter count.
- A 4,096-token vocabulary with byte fallback ensures arbitrary Unicode input can be represented even when a text fragment is absent from the learned merges.

This is a baseline to test, not a claim that these choices are optimal for the eventual MESSINHO model.

## 3. Tokenizer design

First tokenizer prototype: project-owned byte-level BPE implementation/configuration.

- Reserve explicit special tokens for beginning/end of text and padding; document exact IDs.
- Include byte fallback so German umlauts, ß, punctuation, emojis and unfamiliar scripts can be encoded without unknown-token loss.
- Train merges only on a documented, legally usable pilot corpus.
- Keep tokenizer training data separate from held-out evaluation text.
- Version the vocabulary, merge rules, normalization policy and hashes.
- Avoid destructive normalization: preserve case, punctuation and meaningful Unicode distinctions.
- Measure token fertility on representative German text before freezing the vocabulary.

The tokenizer is a separate artifact and must be versioned alongside each model checkpoint.

## 4. Training protocol

- Seed all random generators and record the seed.
- Initialize every model tensor from the documented random initialization procedure. Assert that no checkpoint path or pretrained weights are loaded.
- Use causal language-model batches formed from contiguous token sequences; targets are the next token, shifted by one position.
- Objective: mean cross-entropy over non-padding target tokens only.
- Initial optimizer: AdamW; record betas, epsilon, weight decay and learning rate in the run config.
- Use gradient clipping and a short warm-up followed by cosine decay.
- Start with a very small batch and gradient accumulation only if the available accelerator permits it.
- Save model, optimizer, scheduler, random-generator state, tokenizer hash, dataset hash and configuration at each checkpoint.
- Verify that a resumed run continues from the saved step and does not silently restart.
- Do not train on user chats, private scouting/player records or scraped content with unclear rights.

No hyperparameter should be presented as final until a reproducible pilot run and validation results exist.

## 5. Evaluation protocol

Every run must report:
- train and held-out cross-entropy loss;
- perplexity derived from held-out loss, with tokenizer and dataset version;
- parameter count, seed, code commit, dataset/tokenizer hashes and training steps;
- tokens processed, elapsed time, peak allocated memory where available;
- checkpoint reload and deterministic smoke-test result.

Required tests before any training job:
1. tokenizer round-trip/coverage for German Unicode, punctuation and byte fallback;
2. causal mask prevents access to future tokens;
3. logits shape equals the expected batch × sequence × vocabulary dimensions;
4. shifted targets and padding mask are correct;
5. all parameters are randomly initialized and no pretrained state is loaded;
6. loss is finite and gradients are nonzero on a tiny synthetic batch;
7. one tiny training run reduces loss on a deliberately simple synthetic sequence task;
8. checkpoint save/reload preserves model outputs in evaluation mode;
9. resume restores optimizer step and random state;
10. held-out data is never used for gradient updates.

A decreasing training loss is necessary but insufficient. Held-out loss and sample outputs must be reported honestly.

## 6. Compute and device assumptions

The user's only confirmed device is an iPhone. It is not the training host. It can be used to review the code, configuration and reports.

The proposed model's parameter tensors are small, but activations, optimizer states, framework overhead and runtime limits still matter. The first experiment may be attempted on a free hosted notebook only if a suitable accelerator is actually allocated. Free GPU access and session duration are not guaranteed. If no accelerator is available, implement the model and run tiny CPU unit tests only; do not pay for compute or attempt an extended training run.

## 7. Implementation order

1. Implement tokenizer interface and tests.
2. Implement model modules and exact parameter-count test.
3. Implement training batch construction and objective tests.
4. Implement deterministic initialization and no-pretrained-checkpoint guard.
5. Implement checkpoint save/resume.
6. Implement tiny synthetic training test.
7. Only after all tests pass, prepare a legally sourced pilot dataset and request review before a real training run.

## 8. Explicit approval gate

This blueprint is a proposed v0 baseline. It does not authorize:
- collection of a large training corpus;
- downloading third-party model weights;
- GPU rental, paid Colab, cloud hosting or other spending;
- Render/Supabase changes or application deployment;
- training on personal or customer data.

The next implementation step is limited to the tokenizer/model code and deterministic unit tests in the feature branch. The first real corpus-based training run requires a separate data-rights and compute review.
