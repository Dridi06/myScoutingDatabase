import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMessinhoScratchLinguisticContext } from '../backend/messinho-scratch-context-adapter.js';

test('maps existing linguistic and dialogue engines into bounded scratch metadata', () => {
  const context = buildMessinhoScratchLinguisticContext(
    'Vielleicht ist der Spieler noch nicht bereit, aber er kann sich entwickeln.',
    [{ role: 'assistant', text: 'Welche Liga meinst du?' }],
    'scout'
  );
  assert.equal(context.version, 'messinho-linguistic-context-v2');
  assert.ok(['de', null].includes(context.language.primary_language));
  assert.equal(context.dialogue.follow_up_signal, 'pending_question_reply');
  assert.equal(context.dialogue.assistant_awaiting_answer, true);
  assert.ok(context.semantic_cues.uncertainty_cues.length <= 5);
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
    'action', 'dialogue', 'grammar_finding_codes', 'language', 'segments', 'semantic_cues', 'semantic_relation_types', 'sentence_structure_codes', 'version'
  ]);
  assert.deepEqual(Object.keys(context.action).sort(), ['explicit', 'mode', 'requires_clarification', 'target_language']);
  assert.ok(context.sentence_structure_codes.length <= 24);
  assert.ok(context.semantic_relation_types.length <= 8);
  assert.deepEqual(Object.keys(context.semantic_cues).sort(), [
    'contrast_cues', 'negation_scope_cues', 'qualified_evaluation_cues', 'uncertainty_cues'
  ]);
});
