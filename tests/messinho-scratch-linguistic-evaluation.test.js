import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMessinhoScratchLinguisticContext } from '../backend/messinho-scratch-context-adapter.js';

const fixtures = [
  {
    id: 'de-negation-uncertainty-contrast',
    input: 'Der Spieler ist vielleicht noch nicht bereit, aber er kann sich entwickeln.',
    expected: { uncertainty: true, contrast: true, language: 'de' }
  },
  {
    id: 'en-qualified-evaluation',
    input: 'The player is not necessarily ready, but maybe he can improve.',
    expected: { negation: true, uncertainty: true, contrast: true, language: 'en' }
  },
  {
    id: 'ar-modern-standard-arabic',
    input: 'اللاعب ربما ليس جاهزاً، لكنه يستطيع التطور.',
    expected: { uncertainty: true, contrast: true, language: 'ar' }
  },
  {
    id: 'ar-tn-derja-arabizi',
    input: 'el joueur mouch behi ama yemken yet7assen',
    expected: { uncertainty: true, contrast: true }
  }
];

test('linguistic evaluation fixtures preserve qualification, uncertainty and contrast', () => {
  for (const fixture of fixtures) {
    const context = buildMessinhoScratchLinguisticContext(fixture.input);
    if (fixture.expected.language) {
      assert.equal(context.language.response_language, fixture.expected.language, fixture.id);
    }
    if (fixture.expected.negation) {
      assert.ok(context.semantic_cues.negation_scope_cues.length > 0, fixture.id);
    }
    if (fixture.expected.uncertainty) {
      assert.ok(context.semantic_cues.uncertainty_cues.length > 0, fixture.id);
    }
    if (fixture.expected.contrast) {
      assert.ok(context.semantic_cues.contrast_cues.length > 0, fixture.id);
    }
  }
});

test('linguistic evaluation never copies original names, numbers or source wording into metadata', () => {
  const input = 'Mohamed Salah, Jahrgang 2002, ist vielleicht noch nicht bereit.';
  const context = buildMessinhoScratchLinguisticContext(input);
  const serialized = JSON.stringify(context);
  assert.equal(serialized.includes('Mohamed Salah'), false);
  assert.equal(serialized.includes('2002'), false);
  assert.equal(serialized.includes(input), false);
});

test('dialogue evaluation distinguishes a pending answer from a fresh question', () => {
  const pending = buildMessinhoScratchLinguisticContext(
    'Regionalliga',
    [{ role: 'assistant', text: 'Welche Liga soll ich berücksichtigen?' }]
  );
  const fresh = buildMessinhoScratchLinguisticContext(
    'Welche Liga ist am stärksten?',
    [{ role: 'assistant', text: 'Welche Liga soll ich berücksichtigen?' }]
  );
  assert.equal(pending.dialogue.follow_up_signal, 'pending_question_reply');
  assert.equal(pending.dialogue.assistant_awaiting_answer, true);
  assert.equal(fresh.dialogue.follow_up_signal, 'none');
});
