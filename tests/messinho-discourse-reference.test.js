import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MESSINHO_DISCOURSE_REFERENCE_VERSION,
  buildMessinhoDiscourseReferenceAnalysis
} from '../backend/messinho-discourse-reference.js';

const segment = (text, language) => ({
  text,
  language_hint: language,
  language_analysis: { primary_language: language }
});

test('links a later English pronoun to one prior player mention as a candidate only', () => {
  const result = buildMessinhoDiscourseReferenceAnalysis([
    segment('The striker scored twice.', 'en'),
    segment('He was decisive.', 'en')
  ]);
  assert.equal(result.version, MESSINHO_DISCOURSE_REFERENCE_VERSION);
  assert.equal(result.status, 'reference_candidates_found');
  assert.equal(result.links[0].status, 'single_antecedent_candidate');
  assert.equal(result.links[0].antecedent_candidates[0].phrase, 'striker');
  assert.equal(result.links[0].identity_resolved, false);
});

test('keeps multiple possible antecedents explicitly ambiguous', () => {
  const result = buildMessinhoDiscourseReferenceAnalysis([
    segment('The striker met the winger.', 'en'),
    segment('He was late.', 'en')
  ]);
  assert.equal(result.links[0].status, 'ambiguous_antecedent_candidates');
  assert.equal(result.links[0].antecedent_candidates.length, 2);
});

test('does not invent an antecedent when the reference has no supported mention', () => {
  const result = buildMessinhoDiscourseReferenceAnalysis([
    segment('He was excellent today.', 'en')
  ]);
  assert.equal(result.links[0].status, 'unresolved_no_supported_antecedent');
  assert.deepEqual(result.links[0].antecedent_candidates, []);
});

test('supports separate German, French, Spanish, Arabic and Derja profiles', () => {
  const cases = [
    ['Der Stürmer war stark.', 'Er spielte sehr gut.', 'de'],
    ['Le joueur était prêt.', 'Il a joué.', 'fr'],
    ['El delantero marcó.', 'Él fue decisivo.', 'es'],
    ['المهاجم سجل هدفا.', 'هو كان ممتازا.', 'ar'],
    ['El joueur سجل.', 'Houwa behi barcha.', 'ar-tn']
  ];
  for (const [first, second, language] of cases) {
    const result = buildMessinhoDiscourseReferenceAnalysis([
      segment(first, language), segment(second, language)
    ]);
    assert.equal(result.links.length, 1, language);
    assert.equal(result.links[0].status, 'single_antecedent_candidate', language);
  }
});

test('ignores unsupported language tags and bounds input and output', () => {
  const result = buildMessinhoDiscourseReferenceAnalysis([
    segment('The striker scored.', 'unknown'),
    ...Array.from({ length: 20 }, () => segment('He played.', 'en'))
  ]);
  assert.ok(result.links.length <= 20);
  assert.ok(result.mention_count <= 12 * 20);
  assert.equal(result.source_text_preserved, true);
});

test('returns a clear empty state for neutral content', () => {
  const result = buildMessinhoDiscourseReferenceAnalysis([segment('Good morning.', 'en')]);
  assert.equal(result.status, 'no_reference_candidates');
  assert.deepEqual(result.links, []);
});


test('propagates one explicit player mention through a multi-turn pronoun chain', () => {
  const result = buildMessinhoDiscourseReferenceAnalysis([
    segment('The striker scored twice.', 'en'),
    segment('He was decisive.', 'en'),
    segment('He changed the match.', 'en')
  ]);
  assert.equal(result.links.length, 2);
  assert.equal(result.links[0].status, 'single_antecedent_candidate');
  assert.equal(result.links[1].status, 'single_antecedent_candidate');
  assert.equal(result.links[1].antecedent_candidates[0].phrase, 'striker');
  assert.equal(result.links[1].antecedent_candidates[0].chain_depth, 1);
  assert.equal(result.links[1].antecedent_candidates[0].via_reference, true);
  assert.equal(result.links[1].identity_resolved, false);
});

test('keeps ambiguity across a pronoun chain instead of collapsing to one candidate', () => {
  const result = buildMessinhoDiscourseReferenceAnalysis([
    segment('The striker met the winger.', 'en'),
    segment('He was late.', 'en'),
    segment('He apologized.', 'en')
  ]);
  assert.equal(result.links[0].status, 'ambiguous_antecedent_candidates');
  assert.equal(result.links[1].status, 'ambiguous_antecedent_candidates');
  assert.equal(result.links[1].antecedent_candidates.length, 2);
  assert.equal(result.links[1].identity_resolved, false);
});

test('recognizes a bounded elliptical follow-up and keeps it as a candidate', () => {
  const result = buildMessinhoDiscourseReferenceAnalysis([
    segment('The striker scored twice.', 'en'),
    segment('What about the second half?', 'en')
  ]);
  assert.equal(result.links.length, 1);
  assert.equal(result.links[0].reference.kind, 'ellipsis_reference_candidate');
  assert.equal(result.links[0].status, 'single_antecedent_candidate');
  assert.equal(result.links[0].antecedent_candidates[0].phrase, 'striker');
  assert.equal(result.links[0].identity_resolved, false);
});

test('does not invent an antecedent for an elliptical follow-up without prior player evidence', () => {
  const result = buildMessinhoDiscourseReferenceAnalysis([
    segment('What about the second half?', 'en')
  ]);
  assert.equal(result.links[0].reference.kind, 'ellipsis_reference_candidate');
  assert.equal(result.links[0].status, 'unresolved_no_supported_antecedent');
  assert.deepEqual(result.links[0].antecedent_candidates, []);
});

test('does not classify an ordinary conjunction question as an ellipsis', () => {
  const result = buildMessinhoDiscourseReferenceAnalysis([
    segment('And the team won?', 'en')
  ]);
  assert.equal(result.status, 'no_reference_candidates');
  assert.deepEqual(result.links, []);
});

test('supports explicit elliptical follow-up prefixes across six language profiles', () => {
  const cases = [
    ['Der Stürmer war stark.', 'Und in der zweiten Halbzeit?', 'de'],
    ['The striker was strong.', 'What about the second half?', 'en'],
    ['Le joueur était fort.', 'Et en deuxième mi-temps ?', 'fr'],
    ['El delantero fue fuerte.', '¿Y en la segunda parte?', 'es'],
    ['المهاجم كان قويا.', 'وماذا عن الشوط الثاني؟', 'ar'],
    ['El joueur كان قوي.', 'شنوة على الشوط الثاني؟', 'ar-tn']
  ];
  for (const [first, followUp, language] of cases) {
    const result = buildMessinhoDiscourseReferenceAnalysis([
      segment(first, language), segment(followUp, language)
    ]);
    assert.equal(result.links.length, 1, language);
    assert.equal(result.links[0].reference.kind, 'ellipsis_reference_candidate', language);
    assert.equal(result.links[0].status, 'single_antecedent_candidate', language);
  }
});

test('allows a bounded chain to continue from its most recent anchor', () => {
  const result = buildMessinhoDiscourseReferenceAnalysis([
    segment('The striker scored.', 'en'),
    segment('He was decisive.', 'en'),
    segment('He created chances.', 'en'),
    segment('He pressed well.', 'en'),
    segment('He changed the match.', 'en')
  ]);
  assert.equal(result.links.length, 4);
  const last = result.links[3];
  assert.equal(last.status, 'single_antecedent_candidate');
  assert.equal(last.antecedent_candidates[0].phrase, 'striker');
  assert.equal(last.antecedent_candidates[0].latest_anchor_segment_index, 3);
  assert.equal(last.identity_resolved, false);
});
