# MESSINHO evaluation

`evaluate_token_sequences(model, sequences, device="cpu")` computes token-weighted next-token cross-entropy, perplexity, accuracy, correct-token count, total target-token count, sequence count, and context-window count.

The evaluator accepts only caller-supplied token sequences. It performs no retrieval, download, scraping, training, or persistence. It uses non-overlapping context windows and evaluates all next-token pairs. It temporarily switches the model to evaluation mode and restores its previous training/evaluation mode.

Run synthetic tests:

```bash
PYTHONPATH=../architecture python -m unittest -v test_messinho_evaluation.py
```

Metrics on random initialization are diagnostics only, not evidence of useful language ability. Real evaluation requires a legally approved, isolated held-out corpus and documented tokenizer/dataset versions. Do not tune against the held-out test set.


## Linguistic task-quality scorecard

The backend module `backend/messinho-linguistic-quality-scorecard.js` evaluates reviewed fixtures against the existing deterministic linguistic engines. It is deliberately separate from token loss, perplexity and next-token accuracy.

The scorecard reports per-dimension pass rates and concrete failed fixture IDs for:
- language and response-language detection;
- script evidence and multilingual code-switch segments;
- semantic preservation cues (negation/qualification, uncertainty and contrast);
- explicit action intent and translation clarification;
- dialogue continuity;
- source-text isolation and metadata contract bounds.

Fixtures contain explicit expected annotations. The evaluator does not turn its own heuristic outputs into gold labels, does not train a model, and does not read or persist user conversations. Run it with the regular Node test suite:

```bash
npm test
```

A 100% score means only that the current reviewed fixtures pass; it is not proof of general language competence. Expand the fixture set with independently reviewed examples across dialects, code-switching, ambiguous inputs and conversational contexts before using the score as a release gate.
