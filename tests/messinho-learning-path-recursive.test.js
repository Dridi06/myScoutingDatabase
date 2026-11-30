import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveMessinhoLearningPath } from '../backend/messinho-learning-path.js';
import { resolveMessinhoKnowledgeLearningPath } from '../backend/messinho-knowledge-graph.js';

const concept = (concept_key, overrides = {}) => ({
  id: concept_key,
  concept_key,
  title: concept_key,
  knowledge_level: 'foundational',
  knowledge_status: 'active',
  prerequisites: [],
  ...overrides
});

function loaders(rows, linksById = new Map()) {
  const calls = { keys: [], ids: [], links: [] };
  return {
    calls,
    loadConceptsByKeys: async keys => {
      calls.keys.push([...keys]);
      return rows.filter(row => keys.includes(row.concept_key));
    },
    loadConceptsByIds: async ids => {
      calls.ids.push([...ids]);
      return rows.filter(row => ids.includes(row.id));
    },
    loadPrerequisiteLinks: async ids => {
      calls.links.push([...ids]);
      return ids.flatMap(id => linksById.get(id) || []);
    }
  };
}

test('recursively resolves multi-level prerequisites and parents before the target', async () => {
  const rows = [
    concept('target', { prerequisites: ['foundation'] }),
    concept('foundation', { parent_concept_key: 'root' }),
    concept('root')
  ];
  const io = loaders(rows);
  const result = await resolveMessinhoLearningPath({
    targetConceptKey: 'target',
    concepts: [rows[0]],
    ...io
  });
  assert.equal(result.status, 'ready');
  assert.deepEqual(result.steps.map(step => step.concept_key), ['root', 'foundation', 'target']);
  assert.equal(result.limits.nodes_loaded, 3);
  assert.deepEqual(io.calls.keys, [['foundation'], ['root']]);
});

test('resolves typed prerequisite links recursively with dependent-to-prerequisite direction', async () => {
  const rows = [
    concept('target', { id: 'target-id' }),
    concept('positioning', { id: 'positioning-id', prerequisites: ['basics'] }),
    concept('basics')
  ];
  const io = loaders(rows, new Map([
    ['target-id', [{ from_concept_id: 'target-id', to_concept_id: 'positioning-id', relation_type: 'prerequisite' }]]
  ]));
  const result = await resolveMessinhoLearningPath({
    targetConceptKey: 'target',
    concepts: [rows[0]],
    ...io
  });
  assert.equal(result.status, 'ready');
  assert.deepEqual(result.steps.map(step => step.concept_key), ['basics', 'positioning', 'target']);
  assert.deepEqual(io.calls.ids, [['positioning-id']]);
});

test('does not traverse candidate, stale, or expired concepts', async () => {
  const rows = [
    concept('candidate', { knowledge_status: 'candidate' }),
    concept('stale', { knowledge_status: 'stale' }),
    concept('expired', { valid_until: '2020-01-01T00:00:00.000Z' })
  ];
  const io = loaders(rows);
  const result = await resolveMessinhoLearningPath({
    targetConceptKey: 'target',
    concepts: [concept('target', { prerequisites: ['candidate', 'stale', 'expired'] })],
    ...io,
    now: new Date('2026-11-29T00:00:00.000Z')
  });
  assert.equal(result.status, 'blocked');
  assert.deepEqual(result.steps.map(step => step.concept_key), ['target']);
  assert.deepEqual(result.unresolved_prerequisites, [
    { concept_key: 'candidate', reason: 'inactive' },
    { concept_key: 'expired', reason: 'expired' },
    { concept_key: 'stale', reason: 'inactive' }
  ]);
});

test('reports genuinely missing prerequisites without silently skipping them', async () => {
  const io = loaders([]);
  const result = await resolveMessinhoLearningPath({
    targetConceptKey: 'target',
    concepts: [concept('target', { prerequisites: ['not-found'] })],
    ...io
  });
  assert.equal(result.status, 'blocked');
  assert.deepEqual(result.missing_prerequisites, ['not-found']);
  assert.equal(result.unresolved_prerequisites[0].reason, 'not_found_or_not_visible');
  assert.match(result.visibility_note, /hidden by RLS/);
});

test('enforces a hard maximum of 40 distinct nodes', async () => {
  const parentKeys = Array.from({ length: 20 }, (_, index) => 'node.' + String(index).padStart(2, '0'));
  const leafKeys = Array.from({ length: 40 }, (_, index) => 'leaf.' + String(index).padStart(2, '0'));
  const rows = [
    concept('target', { prerequisites: parentKeys }),
    ...parentKeys.map((key, index) => concept(key, { prerequisites: leafKeys.slice(index * 2, index * 2 + 2) })),
    ...leafKeys.map(key => concept(key))
  ];
  const io = loaders(rows);
  const result = await resolveMessinhoLearningPath({
    targetConceptKey: 'target',
    concepts: [rows[0]],
    ...io,
    maxNodes: 400
  });
  assert.equal(result.status, 'node_limit_exceeded');
  assert.equal(result.limits.max_nodes, 40);
  assert.equal(result.limits.nodes_loaded, 40);
  assert.equal(result.limits.node_limit_reached, true);
});

test('enforces a maximum recursion depth of six prerequisite edges', async () => {
  const rows = Array.from({ length: 8 }, (_, index) =>
    concept(index === 0 ? 'target' : 'node.' + index, {
      prerequisites: index < 7 ? ['node.' + (index + 1)] : []
    })
  );
  const io = loaders(rows);
  const result = await resolveMessinhoLearningPath({
    targetConceptKey: 'target',
    concepts: [rows[0]],
    ...io,
    maxDepth: 60
  });
  assert.equal(result.status, 'depth_limit_exceeded');
  assert.equal(result.limits.max_depth, 6);
  assert.equal(result.limits.nodes_loaded, 7);
  assert.equal(result.limits.depth_limit_reached, true);
});

test('reports loader failures and keeps the partial path blocked', async () => {
  const result = await resolveMessinhoLearningPath({
    targetConceptKey: 'target',
    concepts: [concept('target', { prerequisites: ['dependency'] })],
    loadConceptsByKeys: async () => { throw Object.assign(new Error('database unavailable'), { code: 'XX000' }); },
    loadConceptsByIds: async () => [],
    loadPrerequisiteLinks: async () => []
  });
  assert.equal(result.status, 'query_error');
  assert.equal(result.ready, false);
  assert.deepEqual(result.query_error, { code: 'XX000', concept_key: 'dependency' });
  assert.deepEqual(result.steps.map(step => step.concept_key), ['target']);
  assert.equal(result.unresolved_prerequisites[0].reason, 'query_error');
});

test('detects cycles discovered across recursive database loads', async () => {
  const rows = [
    concept('a', { prerequisites: ['b'] }),
    concept('b', { prerequisites: ['a'] })
  ];
  const io = loaders(rows);
  const result = await resolveMessinhoLearningPath({ targetConceptKey: 'a', concepts: [rows[0]], ...io });
  assert.equal(result.status, 'cycle_detected');
  assert.deepEqual(result.cycles, [['a', 'b', 'a']]);
  assert.equal(result.ready, false);
});

test('sorts recursive prerequisites deterministically regardless of loader order', async () => {
  const rows = [
    concept('target', { prerequisites: ['zeta', 'alpha'] }),
    concept('zeta'),
    concept('alpha')
  ];
  const io = loaders(rows);
  const result = await resolveMessinhoLearningPath({ targetConceptKey: 'target', concepts: [rows[0]], ...io });
  assert.deepEqual(result.steps.map(step => step.concept_key), ['alpha', 'zeta', 'target']);
});

test('ignores non-prerequisite relationship types during recursive loading', async () => {
  const rows = [concept('target', { id: 'target-id' }), concept('related', { id: 'related-id' })];
  const io = loaders(rows, new Map([
    ['target-id', [{ from_concept_id: 'target-id', to_concept_id: 'related-id', relation_type: 'related' }]]
  ]));
  const result = await resolveMessinhoLearningPath({ targetConceptKey: 'target', concepts: [rows[0]], ...io });
  assert.equal(result.status, 'ready');
  assert.deepEqual(result.steps.map(step => step.concept_key), ['target']);
  assert.deepEqual(io.calls.ids, []);
});

test('database adapter uses only SELECT-style query-builder operations and typed prerequisite filters', async () => {
  const operations = [];
  const readDb = {
    from(table) {
      operations.push(['from', table]);
      const query = {
        select(fields) { operations.push(['select', fields]); return this; },
        in(column, values) { operations.push(['in', column, values]); return this; },
        eq(column, value) { operations.push(['eq', column, value]); return this; },
        order(column, options) { operations.push(['order', column, options]); return this; },
        then(resolve, reject) {
          const data = table === 'messinho_knowledge_concepts' ? [concept('dependency')] : [];
          return Promise.resolve({ data, error: null }).then(resolve, reject);
        }
      };
      return query;
    }
  };
  const result = await resolveMessinhoKnowledgeLearningPath(readDb, {
    targetConceptKey: 'target',
    concepts: [concept('target', { prerequisites: ['dependency'] })]
  });
  assert.equal(result.status, 'ready');
  assert.ok(operations.some(item => item[0] === 'eq' && item[1] === 'relation_type' && item[2] === 'prerequisite'));
  assert.ok(operations.every(item => ['from', 'select', 'in', 'eq', 'order'].includes(item[0])));
  assert.ok(operations.some(item => item[1] === 'messinho_knowledge_concepts'));
  assert.ok(operations.some(item => item[1] === 'messinho_knowledge_links'));
});


test('excludes concepts that are not yet valid or have malformed validity windows', async () => {
  const rows = [
    concept('future', { valid_from: '2027-01-01T00:00:00.000Z' }),
    concept('malformed', { valid_from: 'not-a-date' })
  ];
  const io = loaders(rows);
  const result = await resolveMessinhoLearningPath({
    targetConceptKey: 'target',
    concepts: [concept('target', { prerequisites: ['future', 'malformed'] })],
    ...io,
    now: new Date('2026-11-29T00:00:00.000Z')
  });
  assert.equal(result.status, 'blocked');
  assert.deepEqual(result.unresolved_prerequisites, [
    { concept_key: 'future', reason: 'not_yet_valid' },
    { concept_key: 'malformed', reason: 'invalid_validity_window' }
  ]);
});

test('bounds missing prerequisite fan-out to 40 unique concepts', async () => {
  const prerequisites = Array.from({ length: 60 }, (_, index) => 'missing.' + String(index).padStart(2, '0'));
  const io = loaders([]);
  const result = await resolveMessinhoLearningPath({
    targetConceptKey: 'target',
    concepts: [concept('target', { prerequisites })],
    ...io
  });
  assert.equal(result.status, 'node_limit_exceeded');
  assert.equal(result.limits.nodes_considered, 40);
  assert.equal(io.calls.keys.flat().length, 39);
  assert.equal(result.missing_prerequisites.length, 60);
  assert.equal(result.unresolved_prerequisites.filter(item => item.reason === 'node_limit_exceeded').length, 21);
});

test('caps linked prerequisite ID fetches to the remaining node budget', async () => {
  const target = concept('target', { id: 'target-id' });
  const dependencies = Array.from({ length: 45 }, (_, index) => concept('linked.' + String(index).padStart(2, '0'), { id: 'linked-id-' + index }));
  const links = dependencies.map(row => ({
    from_concept_id: 'target-id',
    to_concept_id: row.id,
    relation_type: 'prerequisite'
  }));
  const io = loaders([target, ...dependencies], new Map([['target-id', links]]));
  const result = await resolveMessinhoLearningPath({
    targetConceptKey: 'target',
    concepts: [target],
    ...io
  });
  assert.equal(result.status, 'node_limit_exceeded');
  assert.equal(io.calls.ids.flat().length, 39);
  assert.equal(result.limits.nodes_considered, 40);
  assert.equal(result.limits.nodes_loaded, 40);
});
