import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMessinhoLearningPath } from '../backend/messinho-learning-path.js';

const concept = (concept_key, overrides = {}) => ({
  id: concept_key,
  concept_key,
  title: concept_key,
  knowledge_level: 'foundational',
  knowledge_status: 'active',
  prerequisites: [],
  ...overrides
});

test('builds a prerequisite-first path from explicit keys and parent hierarchy', () => {
  const result = buildMessinhoLearningPath({
    targetConceptKey: 'math.bayes',
    concepts: [
      concept('math.bayes', { knowledge_level: 'advanced', parent_concept_key: 'math.probability', prerequisites: ['math.fractions'] }),
      concept('math.probability', { knowledge_level: 'intermediate' }),
      concept('math.fractions')
    ]
  });
  assert.equal(result.status, 'ready');
  assert.equal(result.ready, true);
  assert.deepEqual(result.steps.map(step => step.concept_key), ['math.fractions', 'math.probability', 'math.bayes']);
  assert.equal(result.steps.at(-1).target, true);
  assert.deepEqual(result.missing_prerequisites, []);
});

test('reports missing or non-active prerequisites as blockers instead of skipping them', () => {
  const result = buildMessinhoLearningPath({
    targetConceptKey: 'math.bayes',
    concepts: [
      concept('math.bayes', { prerequisites: ['math.probability', 'math.missing'] }),
      concept('math.probability', { knowledge_status: 'candidate' })
    ]
  });
  assert.equal(result.status, 'blocked');
  assert.equal(result.ready, false);
  assert.deepEqual(result.missing_prerequisites, ['math.missing', 'math.probability']);
  assert.deepEqual(result.steps.map(step => step.concept_key), ['math.bayes']);
});

test('uses typed prerequisite links with dependent-to-prerequisite direction', () => {
  const result = buildMessinhoLearningPath({
    targetConceptKey: 'football.tactical',
    concepts: [
      concept('football.tactical', { id: 'tactical' }),
      concept('football.positioning', { id: 'positioning' })
    ],
    links: [
      { from_concept_id: 'tactical', to_concept_id: 'positioning', relation_type: 'prerequisite' },
      { from_concept_id: 'tactical', to_concept_id: 'other', relation_type: 'related' }
    ]
  });
  assert.equal(result.status, 'ready');
  assert.deepEqual(result.steps.map(step => step.concept_key), ['football.positioning', 'football.tactical']);
});

test('detects dependency cycles and refuses to mark the path ready', () => {
  const result = buildMessinhoLearningPath({
    targetConceptKey: 'a',
    concepts: [
      concept('a', { prerequisites: ['b'] }),
      concept('b', { prerequisites: ['a'] })
    ]
  });
  assert.equal(result.status, 'cycle_detected');
  assert.equal(result.ready, false);
  assert.deepEqual(result.cycles, [['a', 'b', 'a']]);
});

test('does not silently select duplicate concept keys or missing targets', () => {
  assert.equal(buildMessinhoLearningPath({ targetConceptKey: 'x', concepts: [concept('x'), concept('x')] }).status, 'ambiguous_target');
  assert.equal(buildMessinhoLearningPath({ targetConceptKey: 'missing', concepts: [] }).status, 'target_unavailable');
  assert.equal(buildMessinhoLearningPath({ concepts: [] }).status, 'invalid_target');
});

test('ignores non-prerequisite links and candidate knowledge', () => {
  const result = buildMessinhoLearningPath({
    targetConceptKey: 'target',
    concepts: [
      concept('target', { id: 'target-id' }),
      concept('candidate', { id: 'candidate-id', knowledge_status: 'candidate' })
    ],
    links: [{ from_concept_id: 'target-id', to_concept_id: 'candidate-id', relation_type: 'extends' }]
  });
  assert.equal(result.status, 'ready');
  assert.deepEqual(result.steps.map(step => step.concept_key), ['target']);
});

test('orders independent prerequisites deterministically regardless of input order', () => {
  const result = buildMessinhoLearningPath({
    targetConceptKey: 'target',
    concepts: [
      concept('target', { prerequisites: ['z.prerequisite', 'a.prerequisite'] }),
      concept('z.prerequisite'),
      concept('a.prerequisite')
    ]
  });
  assert.deepEqual(result.steps.map(step => step.concept_key), ['a.prerequisite', 'z.prerequisite', 'target']);
});
