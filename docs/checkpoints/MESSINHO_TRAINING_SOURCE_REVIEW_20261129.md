# MESSINHO Training-Source Review — 2026-11-29

## Purpose and decision boundary

This is a **candidate-source review**, not a training-data approval. No source was downloaded, imported, copied into the training corpus, or used to train weights during this review. The 5,000,000-token pilot target remains blocked until an authorized reviewer approves exact source subsets, license handling, privacy filtering, and the final manifest.

The target is the independent MESSINHO model. These sources are data candidates only; none is a runtime provider or external model dependency.

## Candidate sources

### 1. German Commons — high-volume German text pretraining candidate

- Dataset: https://huggingface.co/datasets/coral-nlp/german-commons
- Datasheet: https://huggingface.co/datasets/coral-nlp/german-commons/blob/main/DATASHEET.md
- Code: https://github.com/coral-nlp/llmdata
- Dataset card reports 154.56 billion GPT-2 tokens and 35.78 million documents across 41 source collections and seven subject areas.
- Important licensing distinction: the dataset aggregation/metadata is marked ODC-BY, while each record carries its own license list. The record-level `license` field must be retained and checked; the top-level ODC-BY label is not a blanket license for every source document.
- The source table identifies multiple CC0-1.0 subsets, including German-PD, BLBooks, Bundestag publications/plenary material, German federal law, OpenLegalData/court decisions, selected court collections, the German Newspaper Portal, Europeana Newspapers, ANNO, and TEDEUTenders.
- The source table also includes CC-BY-4.0, CC-BY-SA-4.0, EUPL, and `Various` collections. These are **not** automatically approved by this review.
- Initial candidate policy: consider only records whose full record-level license metadata is explicitly CC0-1.0 and whose source-specific privacy/rights checks pass. Exclude missing, mixed, `Various`, non-commercial, no-derivatives, or otherwise unclear license metadata until separate review. Preserve dataset attribution and source IDs.
- The published token counts use GPT-2 tokenization. They are not MESSINHO-tokenizer counts and must be recalculated with the actual MESSINHO tokenizer before the 5M target is assessed.
- Court decisions, parliamentary material, news, and web discussions require separate privacy and personal-data screening even where the listed record license is CC0.

**Assessment:** strongest volume candidate for German general-language pretraining, but not a dialogue corpus and not approved for ingestion.

### 2. OpenAssistant OASST1 — conversation fine-tuning candidate

- Dataset: https://huggingface.co/datasets/OpenAssistant/oasst1
- Paper: https://arxiv.org/abs/2304.07327
- Dataset card marks the dataset Apache-2.0 and describes 161,443 messages in 35 languages. The ready-for-export subset contains 88,838 messages in 10,364 conversation trees.
- The published language counts include 5,279 German messages, 4,251 French messages, and 666 Arabic messages. It does not provide a substantial Tunisian-Derja subset.
- The schema contains `review_result`, `deleted`, `synthetic`, language tags, and safety/quality labels including PII, toxicity, hate speech, and appropriateness. Any future import must preserve provenance and apply a documented allowlist rather than blindly ingesting all rows.
- Initial candidate policy: use only the ready-for-export tree subset; require positive review, non-deleted rows, verified language tags, PII/safety screening, and an explicit policy for synthetic/model-generated rows. Preserve parent/child tree structure so the conversation turns remain valid.
- The Apache-2.0 dataset-card declaration is a useful starting point, not a substitute for checking upstream terms, contributor provenance, privacy, and the intended use of model weights.

**Assessment:** useful candidate for conversational SFT and multilingual turn structure, but too small to supply the 5M-token base corpus by itself and weak for Arabic/Derja coverage. Not approved for ingestion.

### 3. Mozilla Common Voice — speech/ASR candidate only

- Dataset portal: https://commonvoice.mozilla.org/datasets
- Documentation: https://common-voice.github.io/common-voice-docs/en/datasets/
- The documentation says language datasets are CC0-1.0, while domain-specific datasets can carry a different license; the exact downloaded release/license must be checked.
- The 2026 releases include Scripted Speech v27.0 and Spontaneous Speech v5.0. The release announcement reports 295 scripted-speech languages and 80 spontaneous-speech languages. The dataset catalog includes German, English, French, and Arabic.
- The data is primarily audio plus transcription metadata for ASR, not multi-turn assistant dialogue. It should not be counted as general conversational SFT data.
- The documentation explicitly prohibits attempts to identify speakers. Avoid importing demographic metadata unless a separately approved, necessary use exists.

**Assessment:** possible future speech-input/ASR work only. Not a source for the current text-dialogue pilot.

### 4. Tunisian Arabic Corpus (Tunisiya) — rights unresolved

- Corpus: https://www.tunisiya.org/
- The site reports 1,189,766 words in 12 categories and says the corpus is freely available for research and educational purposes.
- The reviewed public page does not expose a clear machine-readable commercial model-training license or a complete rights statement for the digitized books and other materials.
- The corpus contains literary material and other text types. Public accessibility and research/education availability do not by themselves authorize commercial model training or redistribution of derived weights.

**Assessment:** do not ingest or train on this corpus until the rights holder provides explicit written permission covering machine-learning training, commercial use if applicable, derivatives, and retention.

### 5. SLURP-TN — excluded under current terms

- Dataset: https://huggingface.co/datasets/Elyadata/SLURP-TN
- The dataset card states CC BY-NC-ND 4.0 and describes research-only use.
- The non-commercial and no-derivatives conditions make it unsuitable for the current commercial/production-oriented model-training path without a separate license from the rights holder.

**Assessment:** excluded from the current candidate allowlist.

### 6. FOLK / Database for Spoken German — restricted access

- DGD: https://dgd.ids-mannheim.de/DGD2Web/jsp/Welcome.jsp
- CLARIN resource: https://www.clarin.eu/resource-families/forschungs-und-lehrkorpus-gesprochenes-deutsch
- The resource page reports approximately 2.3 million words / 230 hours and a CLARIN RES license. Access requires registration through the DGD.
- Registration and research access do not automatically grant model-training or commercial redistribution rights.

**Assessment:** exclude until the corpus owner/CLARIN terms explicitly authorize the intended model-training use.

## Safe ingestion requirements before any training run

1. Obtain written approval for the exact source, release, subset, intended model-training use, and any commercial deployment.
2. Keep a source-level manifest: dataset/release, source ID, original URL, record ID, license SPDX value(s), attribution text, retrieval date, reviewer, approval reference, and privacy decision.
3. For German Commons, require record-level license metadata. Do not treat the aggregation's ODC-BY label as permission to ignore individual source licenses.
4. Apply PII, sensitive-data, malware/prompt-injection, quality, language, and duplication filters. Retain exclusion counts and reasons.
5. Keep conversation trees intact for dialogue data; do not flatten away turn order or source labels.
6. Re-tokenize with the actual MESSINHO tokenizer. Report raw tokens, accepted tokens, excluded tokens, language/domain balance, and train/validation/test leakage checks.
7. Generate a signed/reviewed dataset manifest. Training remains blocked until the manifest has an approver and a verifiable approval reference.
8. Keep raw source files outside the application database. Do not perform Supabase migrations, RLS/grant changes, database writes, or training runs as part of this source review.

## Record-level rights gate implemented in the repository

The ingestion path now supports heterogeneous sources without silently losing per-record rights information:

- Set `record_level_rights_required: true` in the dataset manifest when source documents can have different licenses.
- Each record must then carry source dataset/record IDs, source URI, exact license identifiers, license evidence URI, attribution, source-rights status, reviewer, and approval reference.
- The raw German Commons `license` array must be normalized without changing its identifiers into `source_license_identifiers`. The unrecognized raw field `license` is rejected by the schema rather than silently discarded.
- Missing or pending per-record approval is blocked. `Various`, `NOASSERTION`, unknown, non-commercial (`NC`) and no-derivatives (`ND`) license identifiers are blocked even when a record is marked approved.
- This is validation support only. No external records were downloaded, normalized, or admitted.

## Draft inventory clarification

The three project-authored draft files currently total 65 examples and approximately 2,576 whitespace tokens:
- 17-example canonical synthetic draft: 639 estimated whitespace tokens. The automated canonical readiness audit reports this file separately and keeps it non-trainable.
- 24-example authored German/English draft: 996 estimated whitespace tokens; separate review queue, manifest hash still a placeholder and rights status pending.
- 24-example multilingual French/Spanish/Arabic/Tunisian-Derja draft: 941 estimated whitespace tokens; separate review queue, manifest hash still a placeholder and rights status pending.

These whitespace estimates are not MESSINHO-tokenizer counts and are not an approved training corpus.

## Current decision

- **No source is approved for training by this document.**
- German Commons CC0-record subsets and OASST1 are the first candidates for formal review.
- Common Voice is reserved for a future ASR workstream.
- Tunisiya, SLURP-TN, and FOLK are excluded until their respective rights/access conditions are resolved.
- The current 65 draft examples / 2,576 estimated whitespace tokens remain unapproved. No checkpoint exists and no training run was started.
