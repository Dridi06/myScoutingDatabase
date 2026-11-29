import test from 'node:test';
import assert from 'node:assert/strict';
import { generateMessinhoAnthropicReply, inspectMessinhoAnthropicConfig } from '../backend/messinho-anthropic-runtime.js';
import { generateMessinhoNaturalConversationReply } from '../backend/messinho-natural-conversation.js';

const enabledEnv = { MESSINHO_ANTHROPIC_ENABLED: 'true', ANTHROPIC_API_KEY: 'test-secret', ANTHROPIC_MODEL: 'claude-test-model', MESSINHO_ANTHROPIC_MAX_TOKENS: '256' };

test('Anthropic runtime is disabled by default and never calls fetch', async () => {
  let calls = 0;
  const result = await generateMessinhoAnthropicReply({ messages: [{ role: 'user', content: 'Hallo' }], env: {}, fetchImpl: async () => { calls += 1; } });
  assert.equal(result.status, 'disabled');
  assert.equal(result.error_code, 'anthropic_runtime_disabled');
  assert.equal(calls, 0);
});

test('Anthropic runtime requires an API key and an explicit model', async () => {
  let calls = 0;
  const missingKey = await generateMessinhoAnthropicReply({ messages: [{ role: 'user', content: 'Hallo' }], env: { ...enabledEnv, ANTHROPIC_API_KEY: '' }, fetchImpl: async () => { calls += 1; } });
  const missingModel = await generateMessinhoAnthropicReply({ messages: [{ role: 'user', content: 'Hallo' }], env: { ...enabledEnv, ANTHROPIC_MODEL: '' }, fetchImpl: async () => { calls += 1; } });
  assert.equal(missingKey.error_code, 'anthropic_api_key_missing');
  assert.equal(missingModel.error_code, 'anthropic_model_not_configured');
  assert.equal(calls, 0);
});

test('Anthropic request maps system instructions and preserves chat turns', async () => {
  let request;
  const result = await generateMessinhoAnthropicReply({
    messages: [{ role: 'system', content: 'Du bist MESSINHO.' }, { role: 'user', content: 'Hallo' }, { role: 'assistant', content: 'Guten Tag.' }, { role: 'user', content: 'Wie geht es weiter?' }],
    maxNewTokens: 200, env: enabledEnv,
    fetchImpl: async (url, options) => {
      request = { url, options, body: JSON.parse(options.body) };
      return { ok: true, json: async () => ({ content: [{ type: 'text', text: 'Wir machen weiter.' }], usage: { input_tokens: 31, output_tokens: 8 } }) };
    }
  });
  assert.equal(result.status, 'completed');
  assert.equal(result.content, 'Wir machen weiter.');
  assert.equal(result.provider, 'anthropic');
  assert.equal(result.usage.input_tokens, 31);
  assert.equal(request.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(request.options.headers['x-api-key'], 'test-secret');
  assert.equal(request.options.headers['anthropic-version'], '2023-06-01');
  assert.equal(request.body.system, 'Du bist MESSINHO.');
  assert.equal(request.body.max_tokens, 200);
  assert.deepEqual(request.body.messages.map(item => item.role), ['user', 'assistant', 'user']);
});

test('Anthropic runtime rejects malformed and oversized messages without a request', async () => {
  let calls = 0;
  const invalid = await generateMessinhoAnthropicReply({ messages: [{ role: 'tool', content: 'run' }], env: enabledEnv, fetchImpl: async () => { calls += 1; } });
  const oversized = await generateMessinhoAnthropicReply({ messages: [{ role: 'user', content: 'x'.repeat(25000) }], env: enabledEnv, fetchImpl: async () => { calls += 1; } });
  assert.equal(invalid.status, 'invalid_request');
  assert.equal(oversized.status, 'invalid_request');
  assert.equal(calls, 0);
});

test('Anthropic errors expose bounded codes but never provider response bodies', async () => {
  const result = await generateMessinhoAnthropicReply({ messages: [{ role: 'user', content: 'Hallo' }], env: enabledEnv, fetchImpl: async () => ({ ok: false, status: 429, text: async () => 'secret provider details' }) });
  assert.equal(result.error_code, 'anthropic_rate_limited');
  assert.equal(Object.hasOwn(result, 'body'), false);
});

test('Anthropic config inspection never exposes the API key', () => {
  const config = inspectMessinhoAnthropicConfig(enabledEnv);
  assert.equal(config.enabled, true);
  assert.equal(config.configured, true);
  assert.equal(config.model, 'claude-test-model');
  assert.equal(Object.hasOwn(config, 'api_key'), false);
});

test('natural conversation selects Anthropic only after explicit enablement', async () => {
  let anthropicCalls = 0, scratchCalls = 0;
  const result = await generateMessinhoNaturalConversationReply({
    message: 'Hallo MESSINHO', env: enabledEnv,
    scratchReplyImpl: async () => { scratchCalls += 1; return { status: 'completed', content: 'local' }; },
    anthropicReplyImpl: async ({ messages }) => { anthropicCalls += 1; assert.ok(messages.some(item => item.role === 'system')); return { status: 'completed', content: 'Guten Tag!', provider: 'anthropic', model: 'claude-test-model' }; }
  });
  assert.equal(result.status, 'completed');
  assert.equal(result.reply, 'Guten Tag!');
  assert.equal(result.provider, 'anthropic');
  assert.equal(anthropicCalls, 1);
  assert.equal(scratchCalls, 0);
});

test('natural conversation remains local-only when Anthropic is not enabled', async () => {
  let anthropicCalls = 0, scratchCalls = 0;
  const result = await generateMessinhoNaturalConversationReply({
    message: 'Hallo MESSINHO', env: {},
    scratchReplyImpl: async () => { scratchCalls += 1; return { status: 'completed', content: 'Lokale Antwort.' }; },
    anthropicReplyImpl: async () => { anthropicCalls += 1; return { status: 'completed', content: 'Hosted.' }; }
  });
  assert.equal(result.status, 'completed');
  assert.equal(result.reply, 'Lokale Antwort.');
  assert.equal(result.model, 'messinho-scratch');
  assert.equal(anthropicCalls, 0);
  assert.equal(scratchCalls, 1);
});
