import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyMessinhoTurn } from '../backend/messinho-conversational-intelligence.js';
import { generateMessinhoNaturalConversationReply } from '../backend/messinho-natural-conversation.js';

test('local conversation pipeline always routes and composes through MESSINHO scratch without hosted fallback', async () => {
  const calls = [];
  const scratchReplyImpl = async ({ messages, linguisticContext, maxNewTokens, env }) => {
    calls.push({ messages, linguisticContext, maxNewTokens, env });
    if (calls.length === 1) {
      return {
        status: 'completed',
        content: JSON.stringify({
          intent: 'conversation',
          confidence: 0.99,
          reply: 'Ich habe verstanden, worauf du hinauswillst.',
          clarification_question: '',
          memory_items: []
        })
      };
    }
    return {
      status: 'completed',
      content: 'Ja, wir setzen die Entwicklung genau an diesem Punkt fort und prüfen jeden Schritt.'
    };
  };
  const env = { MESSINHO_CONVERSATION_ENGINE: 'hosted', MESSINHO_MODEL_BASE_URL: 'https://provider.example/v1', MESSINHO_MODEL_NAME: 'external-model' };
  const fetchImpl = async () => {
    throw new Error('No hosted model endpoint may be called by the local-only conversation pipeline');
  };
  const input = {
    message: 'Wir machen mit der eigenen KI weiter.',
    history: [{ role: 'assistant', text: 'Der lokale Trainingslauf ist vorbereitet.' }],
    linguisticContext: { response_language: 'de', primary_language: 'de' },
    userRole: 'admin',
    env,
    fetchImpl,
    scratchReplyImpl
  };

  const routed = await classifyMessinhoTurn(input);
  assert.equal(routed.status, 'completed');
  assert.equal(routed.decision.intent, 'conversation');
  assert.equal(routed.provider_independent, true);

  const composed = await generateMessinhoNaturalConversationReply(input);
  assert.equal(composed.status, 'completed');
  assert.match(composed.reply, /setzen die Entwicklung/);
  assert.equal(composed.provider_independent, true);
  assert.equal(composed.runtime, 'local-python');
  assert.equal(calls.length, 2);
  assert.ok(calls.every(call => call.env === env));
  assert.ok(calls.every(call => Array.isArray(call.messages)));
});

test('local conversation pipeline fails closed when the scratch worker is unavailable', async () => {
  let providerCalls = 0;
  const result = await classifyMessinhoTurn({
    message: 'Hallo',
    env: { MESSINHO_CONVERSATION_ENGINE: 'hosted', MESSINHO_MODEL_BASE_URL: 'https://provider.example/v1' },
    fetchImpl: async () => { providerCalls += 1; throw new Error('hosted model must not be used'); },
    scratchReplyImpl: async () => ({ status: 'unavailable', error_code: 'scratch_model_artifacts_not_configured' })
  });
  assert.equal(result.status, 'unavailable');
  assert.equal(result.decision, null);
  assert.equal(result.provider_independent, true);
  assert.equal(result.error_code, 'scratch_model_artifacts_not_configured');
  assert.equal(providerCalls, 0);
});
