# MESSINHO text-generation bridge

`generate_text(model, tokenizer, prompt, ...)` joins the project-owned tokenizer with the autoregressive inference engine:

1. Validates the prompt and vocabulary compatibility.
2. Encodes the prompt and prepends BOS.
3. Generates with the supplied local model.
4. Stops at EOS and decodes generated tokens, omitting special tokens.

This is still not a full conversation engine: it has no role-aware chat template, conversation history manager, trained model weights, or serving/API integration. The current randomly initialized model will not produce reliable language. No provider or external model is called.

Run from this directory:

```bash
PYTHONPATH=../architecture:../tokenizer:../inference python -m unittest -v test_messinho_text_generation.py
```
