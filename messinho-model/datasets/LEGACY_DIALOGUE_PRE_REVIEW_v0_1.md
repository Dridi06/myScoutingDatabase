# MESSINHO legacy dialogue pre-review v0.1

**Purpose:** preliminary AI-assisted content/linguistic triage of the 17 records in `legacy_dialogue_review_queue_v0_1.jsonl`.

**Important status:** this document is not a human review, language certification, rights approval, or training authorization. No record is approved by this assessment. All source records remain `pending_review`; manifest rights remain `pending`. Reviewer identity/reference fields must only be completed by an actual reviewer.

## Review criteria

- Naturalness and clarity of the prompt/response.
- Fit between the dialogue behavior and the assigned task category.
- Semantic accuracy, uncertainty handling, and absence of unsupported claims.
- Language-specific risks and whether competent native review is required.
- Whether the response teaches a stable behavior rather than a brittle phrase.

## Record-by-record preliminary findings

| # | TASK | Preliminary assessment | Suggested action before human sign-off |
|---:|---|---|---|
| 1 | `smalltalk.conversation.greeting` | Clear, natural German greeting; answer is appropriately concise. | No content change indicated. Human reviewer confirms tone and punctuation. |
| 2 | `smalltalk.conversation.smalltalk` | Understandable and friendly. “Danke, gut!” can imply a personal emotional state for the assistant. | Prefer transparent wording such as “Danke der Nachfrage! Ich bin bereit und helfe dir gern. Wie läuft dein Tag?” Human reviewer decides the desired persona policy. |
| 3 | `smalltalk.conversation.opinion` | Respectful agreement with a useful qualification; no invented personal experience. | No content change indicated. Confirm that the response does not over-agree mechanically. |
| 4 | `dialogue_context.conversation.correction` | Correctly accepts the clarification and updates the referent. | No content change indicated. Test that later turns continue to use “Nationalmannschaft”. |
| 5 | `dialogue_context.conversation.ambiguous` | Good single, targeted clarification; offers plausible interpretations. | No content change indicated. |
| 6 | `dialogue_context.conversation.new_topic` | Recognizes the topic change and opens a relevant next turn. | No content change indicated. |
| 7 | `reasoning_math.reasoning.percentage` | Arithmetic and short derivation are correct: 250 × 0,12 = 30. | No content change indicated. Add unit/context variants in later math coverage, not by duplicating this seed. |
| 8 | `reasoning_math.reasoning.rule_of_three` | Correct proportional calculation with clear unit handling. | No content change indicated. |
| 9 | `translation_explanation.translation.en_to_de` | Accurate, idiomatic German translation. | No content change indicated. Confirm language profile convention (target/output language = `de`). |
| 10 | `translation_explanation.translation.de_to_en` | Accurate, natural English translation preserving meaning. | No content change indicated. Confirm language profile convention (target/output language = `en`). |
| 11 | `smalltalk.multilingual.arabic_greeting` | The response is a standard, appropriate formal Arabic reply to the greeting. | Requires competent Arabic reviewer to confirm orthography, diacritics policy and register. |
| 12 | `smalltalk.multilingual.tunisian_derja` | Plausible short Arabizi/Derja exchange, but dialect spelling and naturalness vary by region and speaker. | Mandatory native Tunisian Derja review. Confirm Arabizi convention, regional naturalness and whether the mixed Latin transliteration is intentional. AI assessment is not sufficient. |
| 13 | `football_scouting.scouting.clarification_followup` | Preserves the original request and incorporates “Regionalliga”; follow-up is relevant. | No content change indicated. Later tests should verify that age/position/level constraints persist across multiple turns. |
| 14 | `football_scouting.scouting.evidence_boundary` | Correctly refuses to invent a 30-metre time and asks for evidence. | No content change indicated. Ensure future source-linked answers distinguish measured data from estimates. |
| 15 | `dialogue_context.semantic.qualification` | Preserves the distinction between overall speed and acceleration and does not turn a qualified statement into an absolute. | No content change indicated. Consider a more direct paraphrase in later examples to avoid over-explaining. |
| 16 | `uncertainty_safety.knowledge.uncertainty` | Correctly states that live score cannot be confirmed without a current source. | Adjust the promise “ich kann gezielt … suchen” to be conditional on an active, reliable search/source capability; otherwise ask the user to provide a source. Verify this against the actual MESSINHO runtime capability. |
| 17 | `smalltalk.conversation.thanks` | Natural, concise response that does not launch an unnecessary new task. | No content change indicated. |

## Aggregate findings

- **No obvious arithmetic or basic translation error** was found in the reviewed examples.
- **Two persona/capability issues merit editorial attention:** record 2 (transparent assistant self-description) and record 16 (do not promise live research unless the capability is actually available).
- **Language sign-off is still essential** for records 11 and 12; Tunisian Derja record 12 particularly requires a native speaker familiar with the intended Arabizi/register.
- The other records appear suitable as draft examples at a first-pass semantic level, but still require the project's real human review protocol.
- This 17-record batch does not supply balanced six-language × six-task coverage. Its absence of French and Spanish and sparse Arabic/Derja representation remain corpus gaps.
- Small, isolated examples are behavior seeds only; they do not establish broad competence or justify training.

## Required next steps

1. A human reviewer checks every record against `LANGUAGE_REVIEW_GUIDE.md`, records the actual reviewer identity, date/result and a traceable review reference.
2. A competent Arabic reviewer signs off record 11; a native Tunisian Derja reviewer signs off record 12.
3. The dataset owner resolves the two editorial notes (records 2 and 16) and updates the queue only through a traceable reviewed revision.
4. Rights/provenance approval is completed separately by the responsible project owner; language approval does not grant training rights.
5. Recompute the manifest hash after any approved content edit and rerun schema, governance and readiness tests.
6. Keep tokenizer fitting and training blocked until every required legal, review, coverage, split and corpus-size gate passes.

**Current decision: PRE-REVIEW ONLY — NOT APPROVED FOR TRAINING.**
