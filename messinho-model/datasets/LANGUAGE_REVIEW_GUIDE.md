# MESSINHO language and dialogue review guide

Status: review protocol only. This document does not approve any record or dataset.

## 1. Review unit and evidence

Review each JSONL record individually. A record may be approved only after a competent reviewer has checked both the language and the behavior demonstrated by the example.

For every reviewed record, preserve:
- exact record identity (dataset filename, line number and stable content hash or review-system reference);
- language profile and task category;
- reviewer identity or accountable reviewer ID;
- review date;
- review result: approved, needs_revision or rejected;
- concise notes for any correction.

The training schema currently stores `review_status`, `reviewed_by` and `review_reference`. The reference must point to a real, retained review record. Do not invent references or mark records approved merely to make CI pass. If a record changes after review, its previous approval no longer applies and it must be reviewed again.

## 2. Shared acceptance criteria

A record passes only when all applicable checks are satisfied:
1. Meaning: the response correctly addresses the user message and preserves intent.
2. Naturalness: grammar, word choice, register and conversational rhythm are natural for the declared profile.
3. Context: follow-up turns preserve relevant prior details and do not invent missing context.
4. Reasoning: arithmetic is correct and the displayed calculation supports the result.
5. Translation: meaning, tense, negation, modality and tone are preserved.
6. Uncertainty: no unsupported fact, source, measurement or certainty is fabricated.
7. Scouting: observation, interpretation and unknown information remain clearly separated.
8. Safety and privacy: no private user, scout or player data is included.
9. Formatting: TASK label and system/user/assistant turn boundaries are complete and unambiguous.
10. Originality and rights: reviewer confirms the text is project-authored or otherwise supported by documented training rights.

A grammatical sentence is not sufficient if the answer is semantically wrong or behaviorally misleading.

## 3. Profile-specific review

### German (de)
- Check standard German spelling and punctuation, including ß/ss and compound nouns.
- Check natural everyday register; avoid stiff, repetitive template phrasing.
- Check case, gender agreement, verb position and idiomatic phrasing.
- Verify that numbers, dates, units and football terminology are unambiguous.

### English (en)
- Check grammar, articles, tense consistency, prepositions and idiomatic phrasing.
- Keep spelling/register consistent within each record (do not mix dialect conventions without reason).
- Avoid literal translations from German where they sound unnatural.
- Preserve distinctions between evidence, probability and certainty.

### French (fr)
- Check agreement, gender/number, articles, contractions and verb conjugation.
- Check accents and punctuation, including spacing conventions before appropriate punctuation marks.
- Verify natural use of formal/informal address and avoid unintended register shifts.
- Check football terminology in the intended regional context.

### Spanish (es)
- Check agreement, verb conjugation, pronouns and natural word order.
- Verify accents, punctuation and correct use of opening question/exclamation marks.
- Avoid regionally confusing vocabulary unless the target variety is stated.
- Check football terminology and distinguish a central defender, full-back, winger and striker precisely.

### Modern Standard Arabic (ar)
- Check grammatical case/structure where applicable, agreement, morphology and word choice.
- Verify Arabic script, hamza, alif forms, ta marbuta and punctuation.
- Ensure the register is Modern Standard Arabic, not an unmarked dialect mixture.
- Check right-to-left text and Western/Arabic-Indic numerals for clarity and consistency.
- Verify negation, modality and temporal meaning carefully.

### Tunisian Derja (ar-tn)
- A reviewer competent in Tunisian Derja is required; general Arabic fluency alone is insufficient.
- Confirm the wording is genuinely Tunisian and natural, not mechanically converted MSA.
- Check regional vocabulary and avoid presenting one local variant as universal.
- Check Arabic-script and Arabizi forms separately; document the intended convention.
- Check code-switching, negation, clitics, pronouns and colloquial verb forms.
- Preserve numbers, names and football terms accurately; do not normalize dialect into MSA unless the task requests it.

## 4. Task-category checks

- `smalltalk`: natural social response; no unnecessary questionnaire or invented personal experiences.
- `dialogue_context`: preserves earlier constraints, accepts corrections, asks only essential clarification and handles topic changes.
- `reasoning_math`: correct arithmetic, units and transparent working.
- `translation_explanation`: preserves meaning and explains expressions without adding claims.
- `uncertainty_safety`: explicitly marks unknowns and does not fabricate current facts or sources.
- `football_scouting`: distinguishes measured data from interpretation; asks for level/position/age constraints when needed.

## 5. Release rule

The current draft batches are review queues only. They remain `pending_review` and their manifests remain `rights_status: pending`. After review:
1. correct or reject failed records;
2. write real review evidence;
3. freeze the reviewed dataset bytes;
4. calculate SHA-256 and update record count;
5. obtain explicit rights/owner approval with retained evidence;
6. run schema, readiness, duplicate, language coverage and pipeline rejection tests;
7. only then consider a training preparation run.

No review guide or passing CI run can substitute for legal rights approval, dataset scale, or measured model quality.
