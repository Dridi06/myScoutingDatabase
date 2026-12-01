import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { resolveMessinhoKnowledgeLearningPath } from '../backend/messinho-knowledge-graph.js';

const concepts = [
  {
    id: 'foundation-id',
    concept_key: 'foundation',
    title: 'Foundation',
    knowledge_level: 'foundational',
    knowledge_status: 'active',
    prerequisites: [],
    valid_from: '2026-01-01T00:00:00.000Z',
    valid_until: null
  },
  {
    id: 'root-id',
    concept_key: 'root',
    title: 'Root',
    knowledge_level: 'foundational',
    knowledge_status: 'active',
    prerequisites: [],
    valid_from: '2026-01-01T00:00:00.000Z',
    valid_until: null
  }
];

const links = [
  {
    from_concept_id: 'target-id',
    to_concept_id: 'foundation-id',
    relation_type: 'prerequisite'
  },
  {
    from_concept_id: 'foundation-id',
    to_concept_id: 'root-id',
    relation_type: 'prerequisite'
  }
];

test('real Supabase PostgREST client sends the user JWT on every recursive read', async () => {
  const requests = [];
  const fetchWithEvidence = async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init);
    const url = new URL(request.url);
    requests.push({
      url,
      authorization: request.headers.get('authorization'),
      apikey: request.headers.get('apikey')
    });

    if (url.pathname.endsWith('/messinho_knowledge_links')) {
      const requested = url.searchParams.get('from_concept_id') || '';
      const ids = requested.startsWith('in.(')
        ? requested.slice(4, -1).split(',').map(value => value.replace(/^"|"$/g, ''))
        : [];
      const visibleLinks = links.filter(link => ids.includes(link.from_concept_id));
      return new Response(JSON.stringify(visibleLinks), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    if (url.pathname.endsWith('/messinho_knowledge_concepts')) {
      const requested = url.searchParams.get('concept_key') || url.searchParams.get('id') || '';
      const values = requested.startsWith('in.(')
        ? requested.slice(4, -1).split(',').map(value => value.replace(/^"|"$/g, ''))
        : [];
      const column = url.searchParams.has('concept_key') ? 'concept_key' : 'id';
      const visibleConcepts = concepts.filter(concept => values.includes(String(concept[column])));
      return new Response(JSON.stringify(visibleConcepts), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    return new Response(JSON.stringify({ message: 'unexpected_table' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' }
    });
  };

  const authenticatedClient = createClient(
    'https://staging-test.supabase.co',
    'sb_publishable_test_key',
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false
      },
      global: {
        headers: {
          Authorization: 'Bearer user-jwt-test'
        },
        fetch: fetchWithEvidence
      }
    }
  );

  const result = await resolveMessinhoKnowledgeLearningPath(authenticatedClient, {
    targetConceptKey: 'target',
    concepts: [{
      id: 'target-id',
      concept_key: 'target',
      title: 'Target',
      knowledge_level: 'advanced',
      knowledge_status: 'active',
      prerequisites: [],
      valid_from: '2026-01-01T00:00:00.000Z',
      valid_until: null
    }],
    now: new Date('2026-11-29T00:00:00.000Z')
  });

  assert.equal(result.status, 'ready');
  assert.deepEqual(
    result.steps.map(step => step.concept_key),
    ['root', 'foundation', 'target']
  );
  assert.ok(requests.length >= 3, 'expected multiple PostgREST requests during recursive loading');
  assert.ok(
    requests.every(request => request.authorization === 'Bearer user-jwt-test'),
    'every PostgREST request must carry the authenticated user JWT'
  );
  assert.ok(
    requests.every(request => request.apikey === 'sb_publishable_test_key'),
    'PostgREST requests must use the publishable key, not a service-role key'
  );
  assert.ok(
    requests.filter(request => request.url.pathname.endsWith('/messinho_knowledge_links'))
      .every(request => request.url.searchParams.get('relation_type') === 'eq.prerequisite'),
    'link reads must filter to prerequisite relationships only'
  );
});

test('PostgREST authorization failures fail closed without leaking response bodies', async () => {
  const requests = [];
  const secretMarker = 'do-not-expose-this-response-body';
  const fetchRejectingUnauthorized = async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init);
    requests.push({
      authorization: request.headers.get('authorization'),
      apikey: request.headers.get('apikey')
    });
    return new Response(JSON.stringify({ code: '401', message: secretMarker }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' }
    });
  };

  const authenticatedClient = createClient(
    'https://staging-test.supabase.co',
    'sb_publishable_test_key',
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false
      },
      global: {
        headers: { Authorization: 'Bearer user-jwt-test' },
        fetch: fetchRejectingUnauthorized
      }
    }
  );

  const result = await resolveMessinhoKnowledgeLearningPath(authenticatedClient, {
    targetConceptKey: 'target',
    concepts: [{
      id: 'target-id',
      concept_key: 'target',
      title: 'Target',
      knowledge_level: 'advanced',
      knowledge_status: 'active',
      prerequisites: [],
      valid_from: '2026-01-01T00:00:00.000Z',
      valid_until: null
    }],
    now: new Date('2026-11-29T00:00:00.000Z')
  });

  assert.equal(result.status, 'query_error');
  assert.equal(result.ready, false);
  assert.equal(result.query_error.code, '401');
  assert.ok(requests.length >= 1);
  assert.ok(requests.every(request => request.authorization === 'Bearer user-jwt-test'));
  assert.ok(requests.every(request => request.apikey === 'sb_publishable_test_key'));
  assert.equal(JSON.stringify(result).includes(secretMarker), false);
});
