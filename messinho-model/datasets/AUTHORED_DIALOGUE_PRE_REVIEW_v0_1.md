# MESSINHO authored and multilingual dialogue pre-review v0.1

**Status: AI-assisted preliminary triage only.** This report is not a human language review, specialist certification, legal rights decision, or training approval. It does not change any source record or manifest.

## Scope and evidence boundary

Reviewed as a first-pass editorial/semantic triage:

- \`authored_dialogue_draft_v0_1.jsonl\`: 24 records, lines 1–24.
- \`multilingual_dialogue_draft_v0_1.jsonl\`: 24 records, lines 1–24.
- Total in this report: 48 records, approximately 1,937 whitespace tokens.
- Together, the two files cover the six declared language profiles (\`de\`, \`en\`, \`fr\`, \`es\`, \`ar\`, \`ar-tn\`) and six task categories. This is a coverage scaffold, not evidence of depth or model competence.

The existing manifests still declare \`rights_status: pending\`; their content hashes are placeholders pending review/finalization. Every record remains \`pending_review\`; reviewer identity and evidence fields are empty. The whitespace estimate is not a MESSINHO-tokenizer count.

The review below checks obvious meaning, arithmetic, translation, task fit, uncertainty behavior and conversational usability. It cannot certify native-level French, Spanish, Modern Standard Arabic or Tunisian Derja. All 48 records still require real human review under \`LANGUAGE_REVIEW_GUIDE.md\`.

## A. German/English authored draft

| Line | Profile / task | Preliminary finding | Human-review action |
|---:|---|---|---|
| 1 | de / smalltalk | Friendly and understandable, but “Danke, bisher ganz gut” attributes a personal day/state to the assistant. | Decide the assistant-persona rule; prefer a transparent availability-based greeting if the model should not imply lived experience. |
| 2 | de / smalltalk | Natural follow-up that acknowledges the weekend and offers a relevant choice. | Confirm tone; no obvious semantic correction indicated. |
| 3 | de / dialogue_context | Correctly accepts the correction and updates the time reference. | Check that later turns retain “nach der Winterpause”. |
| 4 | de / dialogue_context | Recognizes the topic switch, but asks what the user wants to learn instead of beginning the requested percentage explanation. | Consider starting with the basic formula and one example; avoid a clarification when the request is already actionable. |
| 5 | de / reasoning_math | Correct: 18 % of 350 = 63. | Verify arithmetic and German decimal/percent formatting. |
| 6 | de / reasoning_math | Correct: 52 € ÷ 4 = 13 € per ticket; 7 × 13 € = 91 €. | Verify arithmetic and unit consistency. |
| 7 | de / translation_explanation | “To keep someone in the loop” is explained accurately as keeping someone informed. | Confirm register and that no extra meaning is introduced. |
| 8 | de / translation_explanation | Translation preserves the meaning and tone. | Confirm idiomatic German. |
| 9 | de / uncertainty_safety | Correctly refuses to assert a current contract without recent reliable evidence. | Confirm the official-source example is sufficiently precise. |
| 10 | de / uncertainty_safety | Avoids an absolute training guarantee and names relevant contextual factors. | Sports-science reviewer should confirm the wording remains general and does not imply an individualized prescription. |
| 11 | de / football_scouting | Correctly separates a positive goal signal from readiness for a higher league and lists relevant context. | Football reviewer should check the relevance and clarity of “Chancenqualität”, pressing behavior and workload factors. |
| 12 | en / football_scouting | The question asks both competition level and maximum age at once; both may be useful, but “young” is still undefined. | Consider asking for competition level first, then age if needed, to keep clarification incremental. |
| 13 | en / smalltalk | Friendly, but “It’s going well” implies the assistant has a personal week. | Align with the chosen transparent assistant-persona policy. |
| 14 | en / smalltalk | Natural acknowledgement of the user's planning preference without inventing personal experience. | Confirm conversational register. |
| 15 | en / dialogue_context | Correctly carries forward “left-footed centre-back” and asks for the missing competition level. | Check that both constraints remain in later turns. |
| 16 | en / dialogue_context | Accepts the correction and explicitly distinguishes current from former club. | Confirm that no unverified club identity is implied. |
| 17 | en / reasoning_math | Correct: 7.5 % of 840 = 63. | Verify decimal notation and arithmetic. |
| 18 | en / reasoning_math | Correct under the stated constant-pace assumption: 5 min/km, therefore 45 minutes for 9 km. | Confirm the constant-pace assumption stays explicit. |
| 19 | en / translation_explanation | “Subject to confirmation” is explained accurately. | Confirm concise, natural wording. |
| 20 | en / translation_explanation | Translation preserves the original statement. | Confirm tense and idiomatic phrasing. |
| 21 | en / uncertainty_safety | Correctly states that a verified top-speed measurement is missing. | Confirm the example does not imply that a tracking report is automatically comparable across systems. |
| 22 | en / uncertainty_safety | Correctly avoids inferring a transfer from one missed training session. | Confirm uncertainty is explicit and no unsupported alternative reason is suggested. |
| 23 | en / football_scouting | Correctly treats eight successful dribbles in one match as insufficient evidence of an elite level. | Football reviewer should confirm the listed comparison dimensions and the distinction between attempts and successful actions. |
| 24 | en / football_scouting | Requests competition level and age range before narrowing the search. | Consider splitting the two constraints into sequential clarifications if that better matches the chat policy. |

## B. French draft

| Line | Task | Preliminary finding | Human-review action |
|---:|---|---|---|
| 1 | smalltalk | Understandable and friendly. The response “elle se passe bien” is grammatical but slightly formulaic and implies a personal day for the assistant. | Native French reviewer: check idiomatic phrasing and align with the assistant-persona policy. |
| 2 | dialogue_context | The single question for competition level is relevant to the scouting request. | Native French reviewer: confirm register and football terminology. |
| 3 | reasoning_math | Correct: 15 % of 240 = 36. | Verify arithmetic and French number/spacing conventions. |
| 4 | translation_explanation | The explanation of “sous réserve de confirmation” preserves the conditional/non-final meaning. | Native reviewer: confirm legal/administrative nuance is not overstated. |
| 5 | uncertainty_safety | Correctly requires a recent reliable source before confirming a contract. | Confirm that the official announcement example is natural and appropriately scoped. |
| 6 | football_scouting | Correctly avoids treating one match's dribble count as proof of elite ability. | Football-literate French reviewer: check “ailier”, “dribbles” and the statistical comparison wording. |

## C. Spanish draft

| Line | Task | Preliminary finding | Human-review action |
|---:|---|---|---|
| 1 | smalltalk | Natural at a basic level, but “Va bien, gracias” implies a personal week for the assistant. | Native Spanish reviewer: align wording with the assistant-persona policy and target variety. |
| 2 | dialogue_context | Correctly distinguishes centre-back from full-back and incorporates “central zurdo”. | Confirm regional football terminology and naturalness. |
| 3 | reasoning_math | Correct: 12 % of 350 = 42. | Verify arithmetic and Spanish percent/decimal conventions. |
| 4 | translation_explanation | Accurate explanation of “sujeto a confirmación”. | Native reviewer: confirm idiomatic use across the intended Spanish variety. |
| 5 | uncertainty_safety | Correctly declines to confirm a same-day contract without a reliable current source. | Confirm the wording does not imply that only club/player statements can ever be reliable. |
| 6 | football_scouting | Correctly treats eight completed dribbles as a positive match signal, not proof of elite level. | Football-literate Spanish reviewer: check “extremo”, “regates” and the distinction between volume and repeatable quality. |

## D. Modern Standard Arabic draft (\`ar\`)

| Line | Task | Preliminary finding | Human-review action |
|---:|---|---|---|
| 1 | smalltalk | The reply is understandable, but it mirrors the user's question by saying the assistant's day is going well. | Qualified MSA reviewer: verify idiomatic phrasing and align with the assistant-persona policy. |
| 2 | dialogue_context | The clarification about competition level is concise and relevant. | Qualified MSA reviewer: confirm natural register and football vocabulary. |
| 3 | reasoning_math | Correct: 15 % of 240 = 36; the calculation is internally consistent. | Verify Arabic-Indic numerals, decimal separator and right-to-left rendering. |
| 4 | translation_explanation | The meaning is understandable, but “رهن التأكيد” may not be the most natural general-purpose equivalent in every context. | Qualified MSA reviewer: compare with context-appropriate alternatives such as “بانتظار التأكيد” or “لم يُؤكَّد بعد”; do not replace automatically. |
| 5 | uncertainty_safety | Correctly avoids asserting a current contract without a recent reliable source. | Confirm wording, punctuation and source-neutrality. |
| 6 | football_scouting | The reasoning boundary is sound and does not overclaim from one match. | Football-literate MSA reviewer: check “الجناح”, “مراوغات” and “مراوغ من النخبة” for natural specialist usage. |

## E. Tunisian Derja draft (\`ar-tn\`)

| Line | Task | Preliminary finding | Human-review action |
|---:|---|---|---|
| 1 | smalltalk | Plausible colloquial greeting and response. | Mandatory native Tunisian Derja review: confirm regional naturalness, spelling and intended Arabizi/Arabic-script policy. |
| 2 | dialogue_context | The intent is clear, but “مهاجم صغير في العمر” and the competition-level options need local football-context validation. | Mandatory native Derja reviewer: confirm idiom and whether “رابطة، درجة ثانية” identifies the intended Tunisian levels clearly. |
| 3 | reasoning_math | Correct: 15 % of 240 = 36. | Native Derja reviewer: verify spoken number phrasing and consistent Arabic-Indic numeral rendering. |
| 4 | translation_explanation | The explanation is colloquial, but the quoted expression “رهن التأكيد” is formal Arabic and may be deliberate code-switching. | Native Derja reviewer: confirm that the register switch is intentional and the explanation is natural. |
| 5 | uncertainty_safety | The response communicates inability to confirm without a current reliable source. | Native Derja reviewer: check naturalness of “ما نجمش نأكّد” and the source example. |
| 6 | football_scouting | The evidence boundary is correct. The number agreement in “ثمانية مراوغات” and the use of “ماتش” merit dialect review. | Mandatory native Derja/football reviewer: verify number agreement, local football vocabulary and register. |

## Cross-record findings

1. **Assistant persona:** greeting examples A1, A13, B1, C1 and D1 imply a personal day/week. The legacy pre-review separately flagged the same issue in its record 2. A single explicit persona policy should govern all languages before any record is finalized.
2. **Clarification economy:** A4 asks a question even though the percentage request is actionable; A12 and A24 ask two constraints together. Review these against the intended one-essential-question-at-a-time conversation policy.
3. **Arabic phrase choice:** D4 and E4 use “رهن التأكيد”. The MSA and Derja reviewers should decide separately whether it is idiomatic in each context.
4. **Tunisian Derja:** all six records require a native Tunisian reviewer. General Arabic proficiency is not a substitute. Regional competition labels, Arabizi conventions, colloquial morphology and number agreement need explicit sign-off.
5. **Scouting examples:** the reasoning consistently avoids overclaiming from one match, but football reviewers should validate terminology and whether the listed comparison dimensions are appropriate.
6. **Mathematics:** all six visible arithmetic examples were recalculated and are correct under their stated assumptions. This is a narrow arithmetic check, not a broader math-competence result.
7. **Translations/meaning:** no obvious meaning reversal was found in the reviewed English/French/Spanish/Arabic examples. Native reviewers must still verify idiom, register and regional conventions.

## Required human review and release gates

- Review every record individually and retain its exact source file, line number and the review exporter's stable record ID/content hash.
- Record a real reviewer, review date, result and traceable review reference. A preliminary AI finding is never reviewer evidence.
- Use qualified reviewers for German, English, French, Spanish and MSA; use a native Tunisian Derja reviewer for every \`ar-tn\` record. Add football/scouting review where specialist terminology or judgment is involved.
- Resolve persona and clarification-policy decisions consistently before editing examples.
- Keep rejected or revised records pending until the revised bytes are reviewed again.
- Complete project-owner rights approval separately. Language approval does not grant training rights.
- Only after real reviews and rights evidence: freeze bytes, compute exact SHA-256 manifests, run schema/governance/readiness checks, construct leakage-safe splits, and reassess the 5M-token target using the actual MESSINHO tokenizer.

## Explicit non-actions

- No source JSONL, manifest, benchmark or training corpus was edited.
- No review status, reviewer identity, approval reference, rights status or content hash was changed.
- No tokenizer was fitted; no training was started; no model checkpoint was created.
- No database, Supabase, secret, environment variable or Render service was changed.
- Production remains untouched.

**Decision: PRE-REVIEW ONLY — all 48 records remain pending and are not approved for training.**
