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

## 5. Exclusion rules

- Do not import sources with CC-BY-SA, NC, ND or unknown terms under the current allowlist.
- Do not treat a dataset card, search snippet or third-party resource list as sufficient rights evidence; verify the exact version's primary license notice.
- Do not train on validation/test partitions.
- Do not commit raw external corpora, personal data or large data dumps to the application repository.
- Do not use source data for a different task merely because the language matches.

## 6. Required source-registration fields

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

## 7. Current decision

No external candidate has been downloaded, imported, approved or used for training. The next safe action is a human/legal source review, followed by a read-only sample audit. Only after approval may a source be staged outside Git and its exact token count measured with the project's tokenizer.

The current 65 authored/legacy draft examples remain pending review and rights approval. No tokenizer fit, model training or checkpoint creation is authorized by this shortlist.
