# MESSINHO — Legal source candidates for the first training corpus
**Snapshot:** 2026-11-29  
**Status:** research shortlist only — no source approved, downloaded or imported

## 1. Decision rule

The current project allowlist accepts CC0-1.0, CC-BY-4.0, ODC-BY-1.0 and PDDL-1.0, subject to source-specific rights, attribution, privacy and provenance review. A license match alone does not approve a dataset. Any NC, ND, ShareAlike or unclear-license source remains excluded unless the project's allowlist is explicitly changed after legal review.

The 65 project-authored drafts remain separate and unapproved. External sources must be registered individually with exact version, license, attribution, checksum, data split, intended task and review evidence.

## 2. Candidate A — Amazon MASSIVE (NLU)

**Official sources**
- Dataset card: https://huggingface.co/datasets/AmazonScience/massive
- Repository: https://github.com/alexa/massive
- Paper: https://aclanthology.org/2022.acl-long.92/

**Verified profile**
- Dataset card declares CC-BY-4.0.
- 52 locale configurations; relevant locale codes include ar-SA, de-DE, en-US, es-ES and fr-FR.
- The combined configuration reports 842,571 examples: 587,214 train, 103,683 validation and 151,674 test.
- Task is intent/text classification and natural-language understanding, not open-ended dialogue generation.
- Records include utterance, annotated utterance, intent/scenario labels, slot annotations, worker identifiers and judgments.

**Potential use**
- Separate NLU/intent/slot task subset for the five matching locale families.
- Preserve the original train/validation/test partitions. Never train on the official test split.
- Keep only task-relevant utterance and label fields. Drop worker identifiers and unrelated judgment metadata unless a separately reviewed use is justified.
- Preserve attribution, dataset version, original labels and source checksum.

**Limitations / gates**
- ar-SA is not Tunisian Derja and must not be relabeled as MSA or Derja without linguistic review.
- Assistant-command utterances are not a substitute for broad conversational, reasoning or domain-knowledge data.
- The Hugging Face dataset license is the data license; the GitHub repository's code license is separate. Record both accurately.
- Before import: confirm the exact revision and license notice, review the data processing terms, scan for personal/sensitive content, validate language labels and create a project-specific source manifest.

**Decision:** strongest candidate for a dedicated multilingual NLU task, not the general language-model corpus by itself.

## 3. Candidate B — Mozilla Common Voice 27.0 (speech / transcription)

**Official sources**
- Dataset catalogue: https://commonvoice.mozilla.org/en/datasets
- Mozilla Data Collective catalogue: https://commonvoice.mozilla.org/lss/datasets

**Verified profile**
- Catalogue entries declare CC0-1.0 and identify the task as ASR, with audio files.
- The current catalogue includes Arabic, German, English, Spanish and French language datasets.

**Potential use**
- Optional separate speech-recognition, transcription-normalization or phonetic robustness track.
- Keep audio/transcript alignment and speaker/dataset provenance; evaluate each language separately.

**Limitations / gates**
- This is scripted speech/ASR data, not open-ended dialogue or reasoning data.
- Arabic is not a Tunisian Derja substitute.
- Access and distribution are controlled through Mozilla Data Collective; do not mirror or redistribute the corpus outside the platform. Confirm the current platform terms before any download or training use.
- Do not merge speech transcripts into the conversational SFT corpus without a distinct task label and evaluation split.

**Decision:** optional speech/phonetic supplement only; not a core dialogue source.

## 4. Candidate C — CTAB, Tunisian Arabizi sample corpus

**Official source**
- Zenodo record: https://zenodo.org/records/4781769

**Verified profile**
- Zenodo record declares CC-BY-4.0.
- The visible record is a small sample package (13 files; approximately 356.6 kB), not a demonstrated large-scale general dialogue corpus.
- The record describes Tunisian Arabizi / Latin-script material collected from public Facebook pages and not fully annotated.

**Potential use**
- A small, isolated language-normalization and Arabizi spelling/variation seed, only if approved.
- Preserve the original script, normalize into a separate derived field and retain a traceable source reference.

**Limitations / gates**
- Public availability is not by itself a privacy clearance. Review personal data, handles, names, quotations, sensitive content, platform terms and attribution before any use.
- The sample is too small to serve as a Derja training foundation.
- Do not infer that Arabizi examples represent Arabic-script Derja or all Tunisian dialect variation.

**Decision:** conditional research seed only; blocked pending privacy and rights review.


## 5. Candidate D — OpenAssistant Conversations (OASST1)

**Official source**
- Dataset card: https://huggingface.co/datasets/OpenAssistant/oasst1
- Project repository: https://github.com/LAION-AI/Open-Assistant
- Paper: https://arxiv.org/abs/2304.07327

**Verified profile**
- Dataset card declares Apache-2.0. This license is not yet in the current project allowlist.
- 161,443 messages in 66,497 conversation trees; the ready_for_export subset contains 10,364 trees / 88,838 messages.
- 35 languages. Published message counts include English 71,956, Spanish 43,061, German 5,279, French 4,251 and Arabic 666. No Tunisian Derja profile is listed.
- Human-generated and human-annotated assistant-style conversations; message metadata includes language, review status, deletion, synthetic flag and labels including PII.

**Potential use**
- Strongest current candidate for a separate conversational SFT task after license and privacy approval.
- If approved, use only ready_for_export trees, preserve parent/child structure and original train/validation split, and retain message-level provenance.
- Filter to positive review, non-deleted, language-consistent messages; inspect PII labels and exclude flagged content. If the project requires human-only text, exclude messages marked synthetic=true.

**Limitations / gates**
- Apache-2.0 is not currently on the project's allowlist; no download or import until the allowlist and legal review explicitly accept it.
- Arabic has only 666 messages in the published distribution and is not Tunisian Derja.
- The dataset is multilingual but highly imbalanced; it cannot by itself establish equal competence in the six project profiles.
- PII labels are a filter, not a guarantee that every personal detail has been detected.

**Decision:** high-value dialogue candidate, pending explicit license/allowlist and privacy review; not approved.

## 6. Candidate E — Tunisian Derja Unified Raw Corpus

**Official source**
- Dataset card: https://huggingface.co/datasets/hamzabouajila/tunisian-derja-unified-raw-corpus
- Resource inventory: https://github.com/jjlalli/Tunisian-Derja-NLP-Resources

**Verified profile**
- Dataset card declares CC-BY-SA-4.0, which is excluded by the current allowlist.
- The card describes approximately 802,659 text examples; the current viewer reports 860,184 rows. These counts are not interchangeable with tokenizer tokens.
- Aggregates social-media text, conversational transcripts, chatbot dialogue and other public Derja datasets; Arabic-script Derja and Latin-script/code-switched material are mixed.
- The related linagora/Tunisian_Derja_Dataset also declares CC-BY-SA-4.0 and contains 14 subcorpora. It overlaps with the same Derja ecosystem and must not be added as an independent corpus without source-level deduplication.

**Limitations / gates**
- ShareAlike is outside the current allowlist.
- Raw aggregation has no task-specific annotation or demonstrated train/validation/test split in the dataset card; source-level rights and provenance must be reconciled.
- Social-media and conversational sources require PII, platform-terms and sensitive-content review.
- A separate derivative aggregation tagged Apache-2.0 is not sufficient evidence that all upstream source rights have become Apache-2.0.

**Decision:** useful evidence of Derja data availability, but excluded under the current license policy; no download or import.

## 7. Candidate F — TEDxTN Tunisian Arabic / English code-switching

**Official source**
- Dataset card: https://huggingface.co/datasets/fbougares/TEDxTN
- Paper: https://aclanthology.org/2025.arabicnlp-main.22/

**Verified profile**
- Dataset card declares CC-BY-NC-ND-4.0.
- 108 TEDx talks, approximately 25 hours, with code-switching and speakers from more than 11 Tunisian regions.
- Contains Tunisian Arabic transcription and English translation material.

**Decision**
- Explicitly excluded under the current allowlist because it is NonCommercial and NoDerivatives. Do not use for model training or create derived training examples from it unless the rights holder grants a separate written license.

## 8. Candidate G — FLORES-200 (held-out multilingual evaluation only)

**Official source**
- Dataset implementation/card: https://huggingface.co/datasets/Muennighoff/flores200
- Official project: https://github.com/facebookresearch/flores
- Paper: https://arxiv.org/abs/2207.04672

**Verified profile**
- License: CC-BY-SA-4.0, outside the current allowlist.
- 3,001 sentences from 842 web articles across 200 language varieties; includes aeb_Arab (Tunisian Arabic), alongside German, English, French and Spanish.
- Provides development and test-style evaluation splits; it is not a conversational corpus.

**Decision**
- Potential held-out translation/robustness evaluation only after license review. Never mix its evaluation sentences into the training split. No import is approved.

## 9. Candidate H — Tatoeba sentence and translation data

**Official sources**
- Downloads and license notice: https://tatoeba.org/en/downloads
- Terms of use: https://tatoeba.org/en/terms_of_use

**Verified profile**
- Bulk sentence files are released under CC BY 2.0 FR; a subset is also CC0 1.0.
- Audio licensing is selected by the individual contributor and is separate from the text-file license.
- The resource is sentence/translation material, not open-ended assistant dialogue.

**Limitations / gates**
- CC BY 2.0 FR is not in the current project allowlist; the CC0 subset must be separable at record level.
- Preserve sentence IDs, contributor attribution and the exact license for each record.
- Tatoeba states that its content is community-managed and not exhaustively reviewed; language and translation quality require sampling and human validation.

**Decision:** possible sentence/translation evaluation supplement after record-level license review; not a dialogue foundation and not approved.

## 10. Candidate I — Tunisian Arabic Corpus (Tunisiya.org)

**Official source**
- https://www.tunisiya.org/

**Verified profile**
- The site describes approximately 1,189,766 words across 12 categories.
- It is made freely available for research and educational purposes.

**Limitations / gates**
- The stated research/education availability is not a general commercial model-training license.
- No training use until the rights holder provides written permission covering model training, derived weights and intended distribution.

**Decision:** research reference only pending written permission.

## 11. Grammar-resource note — Universal Dependencies

- Universal Dependencies is a collection of treebanks with treebank-specific metadata and licensing, not one blanket-licensed dataset.
- Review the exact treebank README/LICENSE and upstream provenance individually; exclude any NonCommercial, NoDerivatives, ShareAlike or unclear source under the current allowlist.
- Potential use is grammar/syntax evaluation or annotation, not open-ended dialogue training.


## 12. Exclusion rules

- Do not import sources with CC-BY-SA, NC, ND or unknown terms under the current allowlist.
- Apache-2.0 and CC-BY-2.0 FR are also not in the current allowlist; they require explicit legal review and a documented allowlist decision before any use.
- Do not treat a dataset card, search snippet or third-party resource list as sufficient rights evidence; verify the exact version's primary license notice.
- Do not train on validation/test partitions.
- Do not commit raw external corpora, personal data or large data dumps to the application repository.
- Do not use source data for a different task merely because the language matches.

## 13. Required source-registration fields

Every source must have:
1. Canonical title, publisher and exact version/revision.
2. Primary URL and retrieval date.
3. Data license and separate code/tool license where applicable.
4. Attribution text and any required notice.
5. File checksums, record count and measured tokenizer-token count.
6. Language/locale mapping and task label.
7. Original train/validation/test split and leakage check.
8. Privacy/PII review, content suitability review and reviewer evidence.
9. Transformation code/version and a record-level provenance link.
10. Explicit approval status before the dataset can enter the tokenizer-fit or training split.

## 14. Current decision

No external candidate has been downloaded, imported, approved or used for training. In particular, no large Derja dialogue corpus has yet been verified as compatible with the current allowlist; the strongest Derja candidates found are CC-BY-SA or CC-BY-NC-ND and remain excluded. The next safe action is a human/legal source review, followed by a read-only sample audit. Only after approval may a source be staged outside Git and its exact token count measured with the project's tokenizer.

The current 65 authored/legacy draft examples remain pending review and rights approval. No tokenizer fit, model training or checkpoint creation is authorized by this shortlist.


## 15. Candidate J — FineWeb2 Tunisian Arabic portion (raw language-model pretraining)

**Official source**
- Dataset card: https://huggingface.co/datasets/linagora/fineweb2_Tunisian_Arabic
- Parent dataset: https://huggingface.co/datasets/HuggingFaceFW/fineweb-2
- Tunisian Derja resource inventory: https://github.com/jjlalli/Tunisian-Derja-NLP-Resources

**Verified profile**
- Dataset card states Open Data Commons Attribution License (ODC-By) v1.0. This corresponds to the project's current ODC-BY-1.0 allowlist entry, but it is not an approval for this specific source.
- Viewer reports **265,217 rows** and approximately **330 MB**; this is not a token count.
- Fields include text, stable ID, Common Crawl dump, source URL, crawl date, file path, language tag, language score, script, minhash cluster size and top-language scores.
- The visible sample range includes Common Crawl records from 2013 through 2024. The preview contains a mixture of apparently Tunisian material and records whose language scores or text suggest other Arabic varieties, MSA or unrelated content.
- The dataset is Arabic-script text; it does not by itself cover Latin-script Arabizi or conversational instruction following.

**Potential use**
- Conditional source for a separate Tunisian Arabic/Derja language-model pretraining track, not supervised chat/instruction tuning.
- Keep source URL, Common Crawl dump/date, stable ID and language scores as record-level provenance.
- After approval, perform native-speaker sample review, language-score calibration, PII/sensitive-content screening, deduplication and exact project-tokenizer measurement.
- Use only a documented train split for tokenizer fitting and training; keep independent validation/test data outside the training path.

**Limitations / gates**
- The dataset card explicitly makes use subject to Common Crawl Terms of Use in addition to ODC-By v1.0. The exact upstream rights, source-site restrictions, and suitability for model training/derived weights require source-specific legal review.
- Raw web data can contain names, handles, personal details, copyrighted excerpts, spam, MSA and non-Tunisian Arabic. The visible preview demonstrates that the language label alone is not sufficient.
- A native-speaker audit and a calibrated language-quality threshold are mandatory; do not choose a threshold solely from the current preview.
- No Arabizi/Latin-script coverage and no task labels; it cannot replace the six-language dialogue/SFT corpus.
- 265,217 rows cannot be converted into a 5-million-token claim. Exact tokens are unknown until a rights-approved copy is audited with the project's tokenizer.

**Decision:** strongest newly identified allowlist-compatible candidate for Arabic-script Derja pretraining, but **pending source-specific legal/privacy review and native-speaker quality audit**. No download, import, approval, tokenizer fit or training has occurred.


## 16. Source-rights execution checkpoint — 29.11.2026

This checkpoint separates license compatibility from actual legal clearance. No source below is approved merely because its license appears in the technical allowlist.

| Candidate | License / use position | Decision for this pilot |
|---|---|---|
| Amazon MASSIVE | CC-BY-4.0 is on the technical allowlist; worker identifiers/judgments and locale/task limitations need filtering and privacy review. | **Conditional candidate** for NLU only; no import until exact revision, notices, PII filtering and source-specific approval are retained. |
| Mozilla Common Voice 27.0 | CC0-1.0 is allowlisted; platform access/distribution conditions and contributor/audio provenance remain separate. | **Conditional candidate** for ASR/transcription only; not conversational training. |
| CTAB Tunisian Arabizi | CC-BY-4.0 is allowlisted, but public social-media origin creates privacy, platform-term and quotation risks. | **Blocked pending** record-level privacy/source review and native Derja/Arabizi review. |
| OpenAssistant OASST1 | Apache-2.0 is outside the current dataset allowlist. | **Blocked** until a separately reviewed allowlist/legal decision; PII and language imbalance remain. |
| Tunisian Derja Unified Raw Corpus | CC-BY-SA-4.0 is excluded by current policy. | **Excluded** under current policy; no retrieval or training. |
| TEDxTN | CC-BY-NC-ND-4.0 is excluded. | **Excluded** under current policy; no derivatives/training. |
| FLORES-200 | CC-BY-SA-4.0 is excluded. | **Excluded** as training and held-out evaluation until separate license review. |
| Tatoeba | General text CC-BY 2.0 FR is outside allowlist; a distinct CC0 subset may be separable. | **Conditional evaluation/translation candidate** only after record-level CC0 separation and attribution/provenance validation. |
| Tunisiya.org corpus | Research/education availability is not commercial model-training permission. | **Blocked** pending written permission covering model training and derived weights. |
| FineWeb2 Tunisian Arabic | ODC-By 1.0 is on the technical allowlist; Common Crawl terms, source-site reservations, database rights, PII, language purity and attribution need separate review. | **Highest-priority Derja pretraining candidate, not cleared.** No bulk download or tokenizer fit until legal/privacy and native-speaker sample audit are approved. |
| Universal Dependencies treebanks | Each treebank has its own license and upstream provenance. | **Per-treebank review required**; no blanket corpus approval. |

### Legal gate applied

- German/EU TDM analysis must be performed against the exact source and access route. Public availability and a dataset-card license are not enough: lawful access, rights reservations under DSM Directive (EU) 2019/790 Article 4, database rights, terms, attribution and third-party material must be recorded.
- A license compatible with the project's allowlist is only a technical prerequisite. It does not prove that the source owner had rights to every record or that the intended model-training use is cleared.
- CC-BY-SA, NC, ND, Apache-2.0, CC-BY 2.0 FR and unclear terms remain blocked under the current allowlist unless a documented legal review changes policy.
- No source has been downloaded, imported, added to the active rights registry or used for training in this execution step.

**Ergebnis Punkt 2:** Die vorhandenen Quellen wurden in konkrete Freigabe-/Ausschlussklassen überführt. Eine rechtliche Freigabe kann nicht durch technische Entwicklung ersetzt werden. FineWeb2 Tunisian Arabic und Amazon MASSIVE sind nur priorisierte Kandidaten; beide bleiben gesperrt, bis die source-specific checks und echten Freigaben vorliegen.
