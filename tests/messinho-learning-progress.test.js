import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateMessinhoKnowledgeQuality, evaluateMessinhoLearningProgress } from '../backend/messinho-learning-progress.js';

const rights = { status: 'verified_permitted', ai_tdm: true, commercial_use: true, derivative_use: true };
const sources = [
  { url: 'https://alpha.example.org/knowledge', rights: { ...rights } },
  { url: 'https://beta.example.org/knowledge', rights: { ...rights } }
];
const strongConcept = {
  domain: 'mathematics',
  title: 'Matrix multiplication',
  definition: 'The product of two matrices subject to compatible inner dimensions.',
  knowledge_level: 'foundational',
  knowledge_status: 'active',
  sources,
  claims: [{ text: 'Claim', source_urls: sources.map(source => source.url) }],
  valid_from: '2026-01-01T00:00:00.000Z',
  valid_until: null,
  review_due_at: '2027-01-01T00:00:00.000Z',
  conflicts: []
};

test('scores complete, rights-cleared, independently corroborated active knowledge', () => {
  const result = evaluateMessinhoKnowledgeQuality(strongConcept, { now: new Date('2026-11-29T00:00:00Z') });
  assert.equal(result.score, 100);
  assert.equal(result.status, 'eligible_for_human_review');
  assert.equal(result.activation_allowed, false);
  assert.equal(Object.values(result.hard_gates).every(Boolean), true);
});

test('fails closed when source rights are missing even if source count is high', () => {
  const result = evaluateMessinhoKnowledgeQuality({
    ...strongConcept,
    sources: [sources[0], { url: 'https://beta.example.org/knowledge', rights: { status: 'unknown', ai_tdm: true } }]
  }, { now: new Date('2026-11-29T00:00:00Z') });
  assert.equal(result.hard_gates.rights_verified, false);
  assert.equal(result.status, 'not_eligible');
  assert.equal(result.activation_allowed, false);
});

test('fails independent-source gate for duplicate domains and unsupported claims', () => {
  const duplicate = [
    sources[0],
    { url: 'https://www.alpha.example.org/second', rights: { ...rights } }
  ];
  const result = evaluateMessinhoKnowledgeQuality({
    ...strongConcept,
    sources: duplicate,
    claims: [{ text: 'Unsupported', source_urls: ['https://alpha.example.org/knowledge'] }]
  }, { now: new Date('2026-11-29T00:00:00Z') });
  assert.equal(result.metrics.independent_source_domains, 1);
  assert.equal(result.hard_gates.independent_sources, false);
  assert.equal(result.hard_gates.claims_corroborated, false);
});

test('expired, future-valid and conflicted concepts cannot pass hard gates', () => {
  const now = new Date('2026-11-29T00:00:00Z');
  for (const override of [
    { valid_until: '2026-01-01T00:00:00Z' },
    { valid_from: '2027-01-01T00:00:00Z' },
    { conflicts: [{ status: 'open' }] },
    { knowledge_status: 'candidate' }
  ]) {
    const result = evaluateMessinhoKnowledgeQuality({ ...strongConcept, ...override }, { now });
    assert.equal(result.status, 'not_eligible');
    assert.equal(result.activation_allowed, false);
  }
});

test('reports due review separately and keeps score bounded', () => {
  const result = evaluateMessinhoKnowledgeQuality({
    ...strongConcept,
    review_due_at: '2026-01-01T00:00:00Z'
  }, { now: new Date('2026-11-29T00:00:00Z') });
  assert.equal(result.metrics.review_due, true);
  assert.ok(result.score >= 0 && result.score <= 100);
  assert.equal(result.components.validity_and_review, 5);
});

const readyPath = {
  status: 'ready',
  ready: true,
  steps: [
    { concept_key: 'root', order: 1 },
    { concept_key: 'foundation', order: 2 },
    { concept_key: 'target', order: 3 }
  ]
};
const now = new Date('2026-11-29T12:00:00Z');

test('counts only recent verified mastery and computes deterministic completion', () => {
  const result = evaluateMessinhoLearningProgress(readyPath, [
    { concept_key: 'root', score: 90, verified: true, assessed_at: '2026-11-28T12:00:00Z' },
    { concept_key: 'foundation', score: 84, verified: true, assessed_at: '2026-11-28T12:00:00Z' },
    { concept_key: 'target', score: 95, verified: false, assessed_at: '2026-11-28T12:00:00Z' }
  ], { now });
  assert.equal(result.status, 'in_progress');
  assert.equal(result.completion_percent, 67);
  assert.equal(result.mastered_steps, 2);
  assert.equal(result.steps[2].status, 'unverified');
});

test('rejects stale, future, malformed, out-of-range and unverified assessments', () => {
  const result = evaluateMessinhoLearningProgress(readyPath, [
    { concept_key: 'root', score: 99, verified: true, assessed_at: '2026-01-01T00:00:00Z' },
    { concept_key: 'foundation', score: 99, verified: true, assessed_at: '2026-12-01T00:00:00Z' },
    { concept_key: 'target', score: 101, verified: true, assessed_at: '2026-11-28T12:00:00Z' }
  ], { now });
  assert.equal(result.completion_percent, 0);
  assert.deepEqual(result.steps.map(step => step.status), ['stale', 'stale', 'not_started']);
});

test('a blocked or incomplete prerequisite path never reports learning completion', () => {
  const result = evaluateMessinhoLearningProgress({ ...readyPath, ready: false, status: 'blocked' }, [
    { concept_key: 'root', score: 100, verified: true, assessed_at: '2026-11-28T12:00:00Z' }
  ], { now });
  assert.equal(result.status, 'blocked');
  assert.equal(result.completion_percent, 0);
  assert.equal(result.mastered_steps, 0);
});

test('requires a ready non-empty path and bounds mastery configuration', () => {
  assert.equal(evaluateMessinhoLearningProgress(null).status, 'blocked');
  const result = evaluateMessinhoLearningProgress(readyPath, [
    { concept_key: 'root', score: 70, verified: true, assessed_at: '2026-11-28T12:00:00Z' }
  ], { now, masteryThreshold: 1, maxAgeDays: 99999 });
  assert.equal(result.mastery_threshold, 50);
  assert.equal(result.max_assessment_age_days, 3650);
  assert.equal(result.steps[0].status, 'in_progress');
});
