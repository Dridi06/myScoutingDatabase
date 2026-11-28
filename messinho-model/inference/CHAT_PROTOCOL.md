# MESSINHO role-aware chat protocol

The chat adapter defines explicit `system`, `user`, and `assistant` roles using project-owned textual markers. Messages are serialized in order, and generation starts from an assistant prefix. The tokenizer's BOS/EOS IDs delimit the sequence and stop generation.

The context fitter drops oldest complete messages first and preserves the newest user turn. For a single overlong message, it retains the tail of the content within the context budget.

Run tests:

```bash
PYTHONPATH=../architecture:../tokenizer:../inference python -m unittest -v test_messinho_chat.py
```

This is a minimal local chat protocol, not yet a conversationally capable model. The markers are ordinary text tokens learned/encoded by the tokenizer, not dedicated role embeddings. The current model is randomly initialized and cannot reliably follow these roles. Conversation persistence, safety policy, streaming, serving, and training on approved dialogue data remain separate work.


## Versioned linguistic context contract

The scratch-model inference layer now defines a separate, bounded metadata contract in
`messinho_linguistic_context.py`. Contract version: `messinho-linguistic-context-v2`.

It accepts only:
- primary and response language, confidence and detected scripts;
- up to four segment language/script/confidence summaries;
- allow-listed negation, qualification, uncertainty and contrast cue labels;
- up to twelve grammar finding identifiers;
- up to 24 allow-listed sentence/clause and word-order evidence codes;
- up to eight semantic relation candidate types (qualification, contrast, concept recurrence);
- an allow-listed requested action (`answer`, `translate`, `correct`, `explain`, `rephrase`), optional target language, and clarification flag;
- a bounded dialogue follow-up signal and pending-answer boolean.

Raw source text, conversation history, player data, retrieved knowledge, arbitrary free text,
permissions and tool instructions are intentionally excluded. Unknown fields and unsupported
values are rejected. The JavaScript adapter reuses the existing linguistic, grammar/sentence-structure, semantic-relation, and dialogue engines. It intentionally does not send database-backed language-knowledge records through this metadata contract: those records must be retrieved only after independent user/organization permission checks. Input-correction output is not applied automatically; the action label only indicates an explicit correction request. The formatter produces deterministic JSON metadata with an explicit
warning that linguistic signals are heuristic hints, not verified meaning or facts.

Run the contract tests:

```bash
python -m unittest -v test_messinho_linguistic_context.py
```

This is the Point 9 contract foundation. It is not yet a live JavaScript-to-Python bridge and
does not make the random model linguistically capable. Point 7 will consume this contract
through a separately tested local inference adapter.
