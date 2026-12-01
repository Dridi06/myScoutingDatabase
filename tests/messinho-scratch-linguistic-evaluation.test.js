import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMessinhoScratchLinguisticContext } from '../backend/messinho-scratch-context-adapter.js';
import { normalizeMessinhoArabizi } from '../backend/messinho-linguistic-intelligence.js';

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

test('linguistic evaluation covers explicit negation and qualification without flattening meaning', () => {
  const cases = [
    ['de', 'Der Spieler ist nicht unbedingt bereit.', 'not_necessarily'],
    ['en', 'The player is not necessarily ready.', 'not_necessarily'],
    ['fr', 'Le joueur n’est pas forcément prêt.', 'not_necessarily'],
    ['es', 'El jugador no necesariamente está listo.', 'not_necessarily'],
    ['ar', 'هذا هو اللاعب وليس جاهزاً بالضرورة.', 'not_necessarily'],
    ['ar-tn', 'el joueur mouch bel dharoura behi', 'not_necessarily']
  ];
  for (const [language, input, cue] of cases) {
    const context = buildMessinhoScratchLinguisticContext(input);
    assert.ok(context.language.primary_language === language || context.language.response_language === language,
      `language profile: ${language}`);
    assert.ok(context.semantic_cues.negation_scope_cues.includes(cue), `qualification cue: ${language}`);
  }
});

test('mixed-language messages retain bounded per-segment metadata and source wording stays outside it', () => {
  const input = 'Der Spieler ist vielleicht bereit. The player can improve.';
  const context = buildMessinhoScratchLinguisticContext(input);
  assert.ok(context.segments.length >= 1);
  assert.ok(context.segments.length <= 4);
  for (const segment of context.segments) {
    assert.ok(['de', 'en', 'fr', 'es', 'ar', 'ar-tn', null].includes(segment.language));
    assert.ok(['Latin', 'Arabic', 'unknown'].includes(segment.script));
    assert.ok(segment.confidence >= 0 && segment.confidence <= 1);
  }
  assert.equal(JSON.stringify(context).includes(input), false);
});

test('Arabizi normalization does not reinterpret standalone digits, years or football age-group IDs', () => {
  assert.equal(normalizeMessinhoArabizi('U19 2002 7'), 'U19 2002 7');
});

test('ambiguous short input is not assigned a fabricated language', () => {
  const context = buildMessinhoScratchLinguisticContext('xyz qwerty');
  assert.equal(context.language.primary_language, null);
  assert.equal(context.language.confidence, 0);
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


test('detects causal, conditional, comparative and temporal discourse cues across language profiles', () => {
  const fixtures = [
    ['de', 'Der Spieler verbessert sich, weil er regelmäßig trainiert.', 'causal_cues'],
    ['en', 'If the player trains consistently, he can improve.', 'conditional_cues'],
    ['fr', 'Le joueur est meilleur que la saison dernière.', 'comparative_cues'],
    ['es', 'Después del partido, el jugador estaba disponible.', 'temporal_cues'],
    ['ar', 'لأن اللاعب يتدرب بانتظام، يمكنه أن يتحسن.', 'causal_cues'],
    ['ar-tn', 'Aslema, chnowa rayek? Ken el joueur yetrena barcha, ynajem yet7assen.', 'conditional_cues']
  ];
  for (const [language, input, cue] of fixtures) {
    const context = buildMessinhoScratchLinguisticContext(input);
    assert.ok(
      context.language.primary_language === language || context.language.response_language === language,
      'language profile '+language
    );
    assert.ok(context.semantic_cues[cue].length > 0, language+' '+cue);
  }
  const combined = buildMessinhoScratchLinguisticContext('Der Spieler ist besser als zuvor, weil er trainiert hat.');
  assert.ok(combined.semantic_relation_types.includes('comparative_candidate'));
  assert.ok(combined.semantic_relation_types.includes('causal_candidate'));
});
