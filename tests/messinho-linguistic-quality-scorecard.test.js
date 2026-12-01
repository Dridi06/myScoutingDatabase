import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateMessinhoLinguisticQuality,
  MESSINHO_LINGUISTIC_QUALITY_VERSION
} from '../backend/messinho-linguistic-quality-scorecard.js';

const reviewedFixtures = [
  {
    id: 'german-uncertainty-contrast',
    input: 'Der Spieler ist vielleicht noch nicht bereit, aber er kann sich entwickeln.',
    expected: {
      language: 'de',
      semantic_cues: {
        uncertainty_cues: true,
        contrast_cues: true,
        negation_scope_cues: ['not_yet']
      }
    }
  },
  {
    id: 'arabic-qualified-readiness',
    input: 'هذا هو اللاعب وليس جاهزاً بالضرورة.',
    expected: {
      language: 'ar',
      script: 'Arabic',
      semantic_cues: { negation_scope_cues: ['not_necessarily'] }
    }
  },
  {
    id: 'explicit-translation-target',
    input: 'Bitte übersetze diesen Bericht ins Englische.',
    expected: {
      action: {
        mode: 'translate',
        explicit: true,
        target_language: 'en',
        requires_clarification: false
      }
    }
  },
  {
    id: 'translation-needs-target',
    input: 'Bitte übersetze diesen Satz.',
    expected: {
      action: {
        mode: 'translate',
        explicit: true,
        target_language: null,
        requires_clarification: true
      }
    }
  },
  {
    id: 'mixed-german-english-code-switch',
    input: 'Der Spieler ist vielleicht bereit. The player can improve.',
    expected: {
      response_language: 'en',
      segment_languages: ['de', 'en']
    }
  },
  {
    id: 'ambiguous-short-text',
    input: 'xyz qwerty',
    expected: { language: null }
  },
  {
    id: 'pending-dialogue-answer',
    input: 'Regionalliga',
    history: [{ role: 'assistant', text: 'Welche Liga soll ich berücksichtigen?' }],
    expected: {
      dialogue: {
        follow_up_signal: 'pending_question_reply',
        assistant_awaiting_answer: true
      }
    }
  }
];

test('reviewed linguistic fixtures produce a separate task-quality scorecard', () => {
  const report = evaluateMessinhoLinguisticQuality(reviewedFixtures);
  assert.equal(report.version, MESSINHO_LINGUISTIC_QUALITY_VERSION);
  assert.equal(report.evaluation_type, 'reviewed_fixture_task_quality');
  assert.equal(report.fixture_count, reviewedFixtures.length);
  assert.equal(report.failures.length, 0);
  assert.equal(report.overall_score, 100);
  for (const dimension of [
    'language_detection', 'script_detection', 'semantic_preservation',
    'action_intent', 'dialogue_continuity', 'code_switching', 'source_isolation', 'contract_bounds'
  ]) {
    assert.equal(report.dimensions[dimension].score, 100, dimension);
  }
});

test('quality scorecard rejects empty or malformed fixture sets', () => {
  assert.throws(() => evaluateMessinhoLinguisticQuality([]), TypeError);
  assert.throws(() => evaluateMessinhoLinguisticQuality([{ id: 'missing-input' }]), TypeError);
});

test('scorecard reports failures without hiding or changing the evaluated fixture', () => {
  const report = evaluateMessinhoLinguisticQuality([{
    id: 'intentionally-wrong-annotation',
    input: 'Hallo, wie geht es dir?',
    expected: { language: 'en' }
  }]);
  assert.equal(report.fixture_count, 1);
  assert.equal(report.dimensions.language_detection.passed, 0);
  assert.equal(report.dimensions.language_detection.total, 1);
  assert.equal(report.failures[0].fixture_id, 'intentionally-wrong-annotation');
});
