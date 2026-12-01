import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMessinhoScratchLinguisticContext } from '../backend/messinho-scratch-context-adapter.js';

test('maps existing linguistic and dialogue engines into bounded scratch metadata', () => {
  const context = buildMessinhoScratchLinguisticContext(
    'Vielleicht ist der Spieler noch nicht bereit, aber er kann sich entwickeln.',
    [{ role: 'assistant', text: 'Welche Liga meinst du?' }],
    'scout'
  );
  assert.equal(context.version, 'messinho-linguistic-context-v5');
  assert.ok(['de', null].includes(context.language.primary_language));
  assert.equal(context.dialogue.follow_up_signal, 'pending_question_reply');
  assert.equal(context.dialogue.assistant_awaiting_answer, true);
  assert.ok(context.semantic_cues.uncertainty_cues.length <= 5);
  assert.ok(context.semantic_concept_types.includes('player_readiness'));
  assert.ok(context.semantic_concept_types.includes('development'));
  assert.ok(context.semantic_cues.contrast_cues.length <= 5);
  assert.ok(context.segments.length <= 4);
  assert.equal(Object.hasOwn(context, 'source_text'), false);
  assert.equal(JSON.stringify(context).includes('Vielleicht ist der Spieler'), false);
});

test('preserves safe empty/ambiguous language states without inventing a language', () => {
  const context = buildMessinhoScratchLinguisticContext('x');
  assert.equal(context.language.primary_language, null);
  assert.equal(context.language.response_language, null);
  assert.equal(context.dialogue.follow_up_signal, 'none');
});

test('filters all adapter fields to the strict contract allow-list', () => {
  const context = buildMessinhoScratchLinguisticContext('Hallo, ich bin vielleicht bereit.');
  assert.deepEqual(Object.keys(context).sort(), [
    'action', 'dialogue', 'grammar_finding_codes', 'language', 'segments', 'semantic_concept_types', 'semantic_cues', 'semantic_relation_types', 'sentence_structure_codes', 'version'
  ]);
  assert.deepEqual(Object.keys(context.action).sort(), ['explicit', 'mode', 'requires_clarification', 'target_language']);
  assert.ok(context.sentence_structure_codes.length <= 24);
  assert.ok(context.semantic_relation_types.length <= 8);
  assert.deepEqual(Object.keys(context.semantic_cues).sort(), [
    'causal_cues', 'comparative_cues', 'conditional_cues', 'contrast_cues', 'negation_scope_cues', 'qualified_evaluation_cues', 'temporal_cues', 'uncertainty_cues'
  ]);
});


test('reuses sentence structure, semantic relations and explicit language action intent', () => {
  const context = buildMessinhoScratchLinguisticContext(
    'Bitte übersetze den Spielerbericht ins Englische. Der Spieler ist vielleicht bereit, aber er kann sich entwickeln.'
  );
  assert.equal(context.version, 'messinho-linguistic-context-v5');
  assert.equal(context.action.mode, 'translate');
  assert.equal(context.action.explicit, true);
  assert.equal(context.action.target_language, 'en');
  assert.equal(context.action.requires_clarification, false);
  assert.ok(context.sentence_structure_codes.length <= 24);
  assert.ok(context.sentence_structure_codes.every(code => /^[a-z_]+$/u.test(code)));
  assert.ok(context.semantic_relation_types.every(type =>
    ['qualification_candidate', 'contrast_candidate', 'concept_recurrence_candidate'].includes(type)));
});

test('passes indirect question form through the bounded scratch metadata contract', () => {
  const context = buildMessinhoScratchLinguisticContext(
    'I was wondering whether the player is ready for U19.'
  );
  assert.equal(context.version, 'messinho-linguistic-context-v5');
  assert.equal(context.dialogue.question_form, 'indirect');
  assert.equal(Object.hasOwn(context, 'source_text'), false);
});

test('translation without a target remains a clarification request, not an invented target', () => {
  const context = buildMessinhoScratchLinguisticContext('Bitte übersetze diesen Satz.');
  assert.equal(context.action.mode, 'translate');
  assert.equal(context.action.target_language, null);
  assert.equal(context.action.requires_clarification, true);
});
