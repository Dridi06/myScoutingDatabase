# MESSINHO evaluation

`evaluate_token_sequences(model, sequences, device="cpu")` computes token-weighted next-token cross-entropy, perplexity, accuracy, correct-token count, total target-token count, sequence count, and context-window count.

The evaluator accepts only caller-supplied token sequences. It performs no retrieval, download, scraping, training, or persistence. It uses non-overlapping context windows and evaluates all next-token pairs. It temporarily switches the model to evaluation mode and restores its previous training/evaluation mode.

Run synthetic tests:

```bash
PYTHONPATH=../architecture python -m unittest -v test_messinho_evaluation.py
```

Metrics on random initialization are diagnostics only, not evidence of useful language ability. Real evaluation requires a legally approved, isolated held-out corpus and documented tokenizer/dataset versions. Do not tune against the held-out test set.
