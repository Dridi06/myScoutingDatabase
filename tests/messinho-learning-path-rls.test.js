import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('canonical knowledge retrieval uses the authenticated JWT client rather than the service-role client', async () => {
  const source = await readFile(new URL('../backend/server.js', import.meta.url), 'utf8');
  const start = source.indexOf("app.post('/api/agent/chat'");
  const end = source.indexOf("app.use(express.static", start);
  const route = source.slice(start, end);
  const clientAt = route.indexOf('const knowledgeReadDb=publishableKey?createClient');
  const lookupAt = route.indexOf('findMessinhoKnowledgeConcepts(knowledgeReadDb');
  const resolverAt = route.indexOf('resolveMessinhoKnowledgeLearningPath(knowledgeReadDb');
  assert.ok(clientAt >= 0 && lookupAt > clientAt && resolverAt > lookupAt);
  assert.match(route, /'Authorization':'Bearer '\+token/);
  assert.doesNotMatch(route.slice(clientAt, lookupAt), /serviceKey|SUPABASE_SECRET_KEY|SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(route, /resolveMessinhoKnowledgeLearningPath\(knowledgeReadDb/);
});

test('recursive learning-path adapter never invokes database mutation methods', async () => {
  const source = await readFile(new URL('../backend/messinho-knowledge-graph.js', import.meta.url), 'utf8');
  const start = source.indexOf('export async function resolveMessinhoKnowledgeLearningPath');
  const end = source.indexOf('export async function reviewMessinhoKnowledgeConcept', start);
  const adapter = source.slice(start, end);
  assert.match(adapter, /readDb\.from\('messinho_knowledge_concepts'\)/);
  assert.match(adapter, /readDb\.from\('messinho_knowledge_links'\)/);
  assert.doesNotMatch(adapter, /\.(?:insert|upsert|update|delete|rpc)\s*\(/);
  assert.match(adapter, /\.eq\('relation_type',\s*'prerequisite'\)/);
});


test('canonical concept retrieval requires active, time-valid, rights-approved knowledge', async () => {
  const source = await readFile(new URL('../backend/messinho-knowledge-graph.js', import.meta.url), 'utf8');
  const start = source.indexOf('export async function findMessinhoKnowledgeConcepts');
  const end = source.indexOf('const MESSINHO_LEARNING_CONCEPT_FIELDS', start);
  const retrieval = source.slice(start, end);
  assert.match(retrieval, /\.eq\('knowledge_status','active'\)/);
  assert.match(retrieval, /\.contains\('rights',permittedRights\)/);
  assert.match(retrieval, /\.lte\('valid_from',nowIso\)/);
  assert.match(retrieval, /valid_until\.is\.null,valid_until\.gt\./);
  assert.match(retrieval, /rights\?\.status==='verified_permitted'/);
});
