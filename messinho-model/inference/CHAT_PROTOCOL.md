# MESSINHO role-aware chat protocol

The chat adapter defines explicit `system`, `user`, and `assistant` roles using project-owned textual markers. Messages are serialized in order, and generation starts from an assistant prefix. The tokenizer's BOS/EOS IDs delimit the sequence and stop generation.

The context fitter drops oldest complete messages first and preserves the newest user turn. For a single overlong message, it retains the tail of the content within the context budget.

Run tests:

```bash
PYTHONPATH=../architecture:../tokenizer:../inference python -m unittest -v test_messinho_chat.py
```

This is a minimal local chat protocol, not yet a conversationally capable model. The markers are ordinary text tokens learned/encoded by the tokenizer, not dedicated role embeddings. The current model is randomly initialized and cannot reliably follow these roles. Conversation persistence, safety policy, streaming, serving, and training on approved dialogue data remain separate work.
