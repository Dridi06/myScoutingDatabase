# MESSINHO inference

`generate_tokens(model, input_ids, ...)` performs autoregressive generation using the supplied project-owned model weights only.

- Greedy decoding when `temperature=0`.
- Seeded multinomial sampling when `temperature>0`, optionally restricted by `top_k`.
- Context window is bounded to the model's configured maximum.
- Stops on the configured EOS token or the generation limit.
- Restores the model's prior train/eval mode.
- No provider calls, checkpoint downloads, data retrieval, or hidden fallback.

Run synthetic tests:

```bash
PYTHONPATH=../architecture python -m unittest -v test_messinho_inference.py
```

This is a low-level token-generation API, not yet a conversational assistant. A tokenizer adapter, prompt/chat format, trained weights, quality evaluation, and serving integration are still required. Randomly initialized weights produce arbitrary tokens and must not be presented as meaningful conversation.
