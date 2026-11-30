# MESSINHO Human Review Protocol — Draft v1.0

Status: operational review instructions only. This document does not approve any dataset, source, record, licence, privacy basis, or model-training use.

## 1. Separate approval gates

Every record must pass two independent gates before it can enter a training manifest:

1. **Content and language review** by a qualified reviewer for the declared language profile and task.
2. **Rights, provenance and privacy approval** by the designated project owner/legal reviewer.

A language reviewer cannot grant training rights. A rights reviewer cannot substitute for linguistic review. A passing software test cannot approve either gate.

## 2. Required review coverage

Language profiles:
- `de` — German standard usage; preserve regional forms when intentionally authored.
- `en` — English; record the intended variety if relevant.
- `fr` — French; review agreement, conjugation, register and idiom.
- `es` — Spanish; record regional usage where it changes meaning.
- `ar` — Modern Standard Arabic; review grammar, morphology, script and diacritics where meaningful.
- `ar-tn` — Tunisian Derja; reviewer must be competent in Tunisian usage and Arabizi as applicable. Do not mark Derja wrong merely because it differs from MSA.

Task categories:
- `smalltalk`
- `dialogue_context`
- `reasoning_math`
- `translation_explanation`
- `uncertainty_safety`
- `football_scouting`

The 48 newer draft records are designed to cover all 36 language/task pairs. The 17 legacy records require their proposed metadata to be checked rather than accepted automatically.

## 3. Per-record review checklist

For each record, the reviewer must inspect the complete text and record:

- Does the text genuinely belong to the declared language profile?
- Is spelling, grammar, morphology, syntax, idiom and register natural and correct?
- Is the intended meaning unambiguous enough for the task?
- Does the example teach the intended skill rather than a brittle keyword match?
- Are names, numbers, dates, age groups, football positions and statistics preserved correctly?
- Does the answer distinguish facts, estimates, uncertainty and assumptions?
- Does it avoid inventing sources, actions, player data or permissions?
- Is the example original and free of user conversation, personal data and third-party copyrighted material?
- Does the task category match the actual content?
- Does it duplicate another example or a held-out evaluation benchmark case?

For translation examples, review both source and target, semantic fidelity, omissions, additions and register. For reasoning/math, recompute the result independently and check units and assumptions. For football examples, verify that no unsupported real-player facts or current statistics are presented as verified.

## 4. Allowed reviewer outcomes

- `approved`: all content checks passed; this outcome is only a linguistic/content review and is not legal approval.
- `needs_revision`: the record may be corrected and resubmitted; preserve the original record and record the reason.
- `rejected`: the record must not be used for training in its current form.

Do not use a blank, inferred, generic or invented reviewer identity. Each completed review must have a real reviewer, timestamp, stable review reference and concise notes. A reviewer must not approve their own uncertain language competence.

## 5. Immutable evidence and hashes

- Export the read-only queue with `messinho_review_queue.py`.
- Review against the exported canonical full-record hash and stable record ID. The hash covers every JSON field, including language/task metadata and source/review metadata.
- If any record field changes, not only the text, the old review no longer applies. Re-export and review the new hash.
- The CSV exposes content, language, privacy and source-rights fields independently. A `missing` value is not an approval and must be completed only from actual review evidence.
- Keep review evidence outside the source JSONL until the owner-approved import process is used.
- Recompute the dataset SHA-256 only after content is frozen and all record-level reviews are complete.
- Never edit a manifest to say `approved` before the independent rights and privacy gate has produced real evidence.

## 6. Rights and privacy gate

The designated owner/legal reviewer must verify, for every source-backed dataset:
- source identity and provenance;
- exact source URL and record-level source identity where required;
- exact licence identifier and licence evidence;
- attribution and any applicable text-and-data-mining restrictions;
- privacy status and exclusion of personal data unless separately cleared;
- written approval identity, date and approval reference.

Project-authored synthetic examples still require the project owner's explicit rights/release decision. "Synthetic", "publicly accessible", "free to read", or a provider's licence claim is not by itself a training approval.

## 7. Release gate

A dataset is not trainable until:
- all six language profiles are represented;
- all 36 language/task pairs are covered;
- all records have complete required metadata and approved content review;
- dataset-level and required record-level rights are approved;
- privacy review is cleared;
- duplicates and unsupported fields are absent;
- manifest record count and SHA-256 match the frozen JSONL;
- the configured minimum corpus size is met.

The current five-million approximate whitespace-token floor remains a planning gate, not an exact tokenizer count or a guarantee of model quality.

## 8. Current status

As of 2026-11-29, the documented inventory remains 65 distinct draft examples and approximately 2,576 whitespace tokens. All remain pending/pending_review, with zero approved training records. The 17-record legacy review queue is a metadata sidecar/copy and is not an additional independent corpus.

No reviewer outcome, legal approval, training tokenization, model training, or checkpoint release is implied by this protocol.
