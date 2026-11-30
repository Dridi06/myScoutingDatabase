# MESSINHO tokenizer

Project-owned byte-level BPE tokenizer, implemented without pretrained vocabularies
or third-party tokenizer packages.

- IDs 0–2: PAD/BOS/EOS.
- IDs 3–258: complete UTF-8 byte fallback.
- IDs 259 onward: deterministic learned BPE merges.
- Training accepts an explicit iterable of text; no data is fetched implicitly.
- Serialization stores format/version, special-token IDs and merge table. Saving is
  create-only by default and installs a flushed, same-directory temporary file atomically;
  replacing an existing artifact requires explicit `overwrite=True`.
- Loading rejects symbolic links and non-regular files, applies a bounded file-size read,
  and validates the exact serialization schema, token-ID order, merge uniqueness,
  vocabulary bounds and expanded-token memory limits before constructing the vocabulary.
- The tokenizer rejects unsupported versions and duplicate JSON keys instead of
  silently interpreting malformed artifacts.

Run focused tests:

~~~bash
python3 -m unittest discover -s messinho-model/tokenizer -p 'test_*.py' -v
~~~

This implementation is an initial tokenizer component, not evidence that a legal
training corpus exists. Train merges only on a corpus separately cleared for the
intended tokenizer/model training use. Keep held-out evaluation text separate.
