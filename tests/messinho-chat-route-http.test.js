import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';

process.env.NODE_ENV = 'test';
process.env.MESSINHO_CONVERSATION_ENGINE = 'hosted';
process.env.MESSINHO_MODEL_BASE_URL = 'https://provider.example/v1';
process.env.MESSINHO_MODEL_NAME = 'external-model';
process.env.MESSINHO_MODEL_API_KEY = 'test-only-not-used';
process.env.MESSINHO_LANGUAGE_MODEL = 'qwen3.8-cloudflare';
process.env.MESSINHO_CLOUDFLARE_COST_HARDSTOP = 'true';
delete process.env.MESSINHO_CLOUDFLARE_FREE_TIER_CONFIRMED;
delete process.env.CLOUDFLARE_ACCOUNT_ID;
delete process.env.CLOUDFLARE_WORKERS_AI_TOKEN;
delete process.env.MESSINHO_SCRATCH_CHECKPOINT;
delete process.env.MESSINHO_SCRATCH_TOKENIZER;

const { app, setMessinhoServerDbForTests } = await import('../backend/server.js');

const USER_ID = '11111111-1111-4111-8111-111111111111';
const CONVERSATION_ID = '22222222-2222-4222-8222-222222222222';

function createFakeSupabase() {
  const insertedMessages = [];
  const queryLog = [];
  const writes = [];
  const rpcCalls = [];
  const adminCalls = [];
  let nextMessage = 0;

  function resultFor(table, operation, values) {
    if (table === 'profiles') {
      return { data: { id: USER_ID, role: 'admin', approved: true, approval_status: 'approved' }, error: null };
    }
    if (table === 'messinho_conversations') {
      if (operation === 'insert') return { data: { id: CONVERSATION_ID }, error: null };
      if (operation === 'update') return { data: null, error: null };
      return { data: { id: CONVERSATION_ID }, error: null };
    }
    if (table === 'messinho_conversation_messages') {
      if (operation === 'insert') {
        insertedMessages.push(values);
        nextMessage += 1;
        return { data: { id: 'message-' + nextMessage, created_at: new Date(Date.UTC(2026, 10, 28, 22, nextMessage, 0)).toISOString() }, error: null };
      }
      return { data: [], error: null };
    }
    if (table === 'messinho_agent_memory') return { data: null, error: null };
    if (table === 'messinho_language_knowledge') return { data: [], error: null };
    return { data: [], error: null };
  }

  return {
    insertedMessages,
    queryLog,
    writes,
    rpcCalls,
    adminCalls,
    rpc(name, args) { rpcCalls.push({ name, args }); return Promise.resolve({ data: [], error: null }); },
    auth: {
      async getUser(token) {
        return token === 'test-session'
          ? { data: { user: { id: USER_ID } }, error: null }
          : { data: { user: null }, error: { message: 'invalid session' } };
      },
      admin: {
        async listUsers() { adminCalls.push('listUsers'); return { data: { users: [] }, error: null }; },
        async createUser() { adminCalls.push('createUser'); return { data: { user: { id: 'temporary-test-user' } }, error: null }; },
        async deleteUser() { adminCalls.push('deleteUser'); return { data: { user: { id: 'temporary-test-user' } }, error: null }; }
      }
    },
    from(table) {
      const query = {
        table, operation: 'select', values: null,
        select() { return this; },
        eq(column, value) { queryLog.push({ table, column, value }); return this; },
        order() { return this; },
        limit() { return this; },
        in() { return this; },
        insert(values) { this.operation = 'insert'; this.values = values; writes.push({ table, operation: 'insert' }); return this; },
        update(values) { this.operation = 'update'; this.values = values; writes.push({ table, operation: 'update' }); return this; },
        upsert(values) { this.operation = 'upsert'; this.values = values; writes.push({ table, operation: 'upsert' }); return this; },
        delete() { this.operation = 'delete'; this.values = null; writes.push({ table, operation: 'delete' }); return this; },
        maybeSingle() { return Promise.resolve(resultFor(this.table, this.operation, this.values)); },
        single() { return Promise.resolve(resultFor(this.table, this.operation, this.values)); },
        then(resolve, reject) {
          return Promise.resolve(resultFor(this.table, this.operation, this.values)).then(resolve, reject);
        }
      };
      return query;
    }
  };
}

test('real Express chat route authenticates, stores both turns, fails closed locally and returns timestamps', async () => {
  const fakeDb = createFakeSupabase();
  setMessinhoServerDbForTests(fakeDb);

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  const endpoint = 'http://127.0.0.1:' + address.port + '/api/agent/chat';
  const nativeFetch = globalThis.fetch;
  let externalProviderCalls = 0;
  globalThis.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input?.url || String(input);
    if (url.startsWith('http://127.0.0.1:')) return nativeFetch(input, init);
    externalProviderCalls += 1;
    throw new Error('External model providers are forbidden in the MESSINHO chat runtime.');
  };

  try {
    const unauthenticated = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: 'Setze die Entwicklung fort.' })
    });
    assert.equal(unauthenticated.status, 401);

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer test-session' },
      body: JSON.stringify({
        message: 'Setze die Entwicklung fort.',
        client_submitted_at: '2026-11-28T22:40:00.000Z'
      })
    });
    assert.equal(response.status, 200);
    const payload = await response.json();

    assert.equal(payload.intent, 'conversation_local_model_unavailable');
    assert.equal(payload.cognitive_routing.status, 'local_model_unavailable');
    assert.equal(payload.cognitive_routing.provider_required, false);
    assert.equal(payload.cognitive_routing.error_code, 'qwen_cloudflare_cost_hardstop_active');
    assert.match(payload.reply, /Kosten- und Tarifschutzsperre/);
    assert.equal(payload.conversation_id, CONVERSATION_ID);

    assert.equal(fakeDb.insertedMessages.length, 2);
    assert.equal(fakeDb.insertedMessages[0].role, 'user');
    assert.equal(fakeDb.insertedMessages[1].role, 'assistant');
    assert.equal(fakeDb.insertedMessages[0].owner_id, USER_ID);
    assert.equal(fakeDb.insertedMessages[1].owner_id, USER_ID);
    assert.equal(fakeDb.insertedMessages[1].metadata.input_message_id, 'message-1');

    for (const key of ['server_received_at', 'input_persisted_at', 'processing_started_at', 'output_generated_at', 'output_persisted_at']) {
      assert.equal(typeof payload.timestamps[key], 'string', key);
      assert.ok(Number.isFinite(Date.parse(payload.timestamps[key])), key);
    }
    assert.equal(payload.timestamps.client_submitted_at, '2026-11-28T22:40:00.000Z');
    assert.ok(fakeDb.queryLog.some(item => item.column === 'owner_id' && item.value === USER_ID));
    assert.ok(fakeDb.queryLog.some(item => item.column === 'conversation_id' && item.value === CONVERSATION_ID));

    const knowledgeResponse = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer test-session' },
      body: JSON.stringify({ message: 'Was ist Neuroplastizität?', conversation_id: CONVERSATION_ID })
    });
    assert.equal(knowledgeResponse.status, 200);
    const knowledgePayload = await knowledgeResponse.json();
    assert.equal(knowledgePayload.intent, 'core_knowledge_fallback');
    assert.match(knowledgePayload.reply, /Neuroplastizität/i);
    assert.equal(knowledgePayload.knowledge_memory.kind, 'first_party_runtime_core');
    assert.equal(knowledgePayload.cognitive_routing.status, 'curated_knowledge_fallback');
    assert.equal(fakeDb.insertedMessages.length, 4);
    assert.equal(externalProviderCalls, 0);

    const learningPathResponse = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer test-session' },
      body: JSON.stringify({ message: 'Erstelle einen Lernpfad für arabische Morphosyntax.', conversation_id: CONVERSATION_ID })
    });
    assert.equal(learningPathResponse.status, 200);
    const learningPathPayload = await learningPathResponse.json();
    assert.equal(learningPathPayload.intent, 'runtime_learning_path');
    assert.equal(learningPathPayload.learning_path.target_concept_key, 'linguistics.arabic-morphosyntax');
    assert.equal(learningPathPayload.learning_path.persistence, 'read_only_no_database_writes');
    assert.equal(learningPathPayload.learning_path.model_weights_changed, false);
    assert.ok(learningPathPayload.learning_path.steps.some(step => step.concept_key === 'linguistics.morphology'));
    assert.equal(learningPathPayload.cognitive_routing.provider_required, false);
    assert.equal(fakeDb.insertedMessages.length, 6);
    assert.equal(externalProviderCalls, 0);
  } finally {
    globalThis.fetch = nativeFetch;
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});


test('system diagnostics refuses to create temporary Auth users or persist a report without explicit consent', async () => {
  const fakeDb = createFakeSupabase();
  setMessinhoServerDbForTests(fakeDb);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const endpoint = 'http://127.0.0.1:' + server.address().port + '/api/admin/system-diagnostics/run';
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer test-session' },
      body: JSON.stringify({})
    });
    assert.equal(response.status, 409);
    assert.match((await response.json()).error, /Explizite Bestätigung erforderlich/);
    assert.deepEqual(fakeDb.adminCalls, []);
    assert.deepEqual(fakeDb.writes, []);
    assert.deepEqual(fakeDb.rpcCalls, []);
  } finally {
    setMessinhoServerDbForTests(null);
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});

test('MESSINHO diagnostics refuses its temporary memory round-trip and report write without explicit consent', async () => {
  const fakeDb = createFakeSupabase();
  setMessinhoServerDbForTests(fakeDb);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const endpoint = 'http://127.0.0.1:' + server.address().port + '/api/admin/messinho-diagnostics/run';
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer test-session' },
      body: JSON.stringify({ probe_local_model: true })
    });
    assert.equal(response.status, 409);
    assert.match((await response.json()).error, /Explizite Bestätigung erforderlich/);
    assert.deepEqual(fakeDb.writes, []);
    assert.deepEqual(fakeDb.rpcCalls, []);
    assert.deepEqual(fakeDb.adminCalls, []);
  } finally {
    setMessinhoServerDbForTests(null);
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});

test('diagnostic UI discloses all write effects, requires explicit confirmation and labels the model probe local-only', async () => {
  const ui = await readFile(new URL('../src/asi/SystemDiagnostics.jsx', import.meta.url), 'utf8');
  const server = await readFile(new URL('../backend/server.js', import.meta.url), 'utf8');
  const confirmationCount = ui.split('window.confirm(').length - 1;
  assert.ok(confirmationCount >= 2);
  assert.match(ui, /kurzlebige Supabase-Auth-Testkonten/);
  assert.match(ui, /temporären Memory-Testeintrag/);
  assert.match(ui, /confirm_temporary_auth_accounts:true/);
  assert.match(ui, /confirm_database_writes:true/);
  assert.match(ui, /lokale Modellprobe.*kein externer Provider/);
  assert.doesNotMatch(ui, /externer API-Aufruf/);
  assert.ok(server.includes('probeLocalModel:req.body?.probe_local_model===true'));
  assert.match(server, /probeLocalModel,db,ownerId:actorProfileId/);
});
