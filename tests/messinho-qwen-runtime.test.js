import test from 'node:test';
import assert from 'node:assert/strict';
import { generateMessinhoQwenReply, resolveMessinhoQwenConfig } from '../backend/messinho-qwen-runtime.js';

const enabledEnv = {
  MESSINHO_QWEN_ENABLED: 'true',
  MESSINHO_QWEN_BASE_URL: 'http://vllm:8000/v1',
  MESSINHO_QWEN_API_KEY: 'test-secret',
  MESSINHO_QWEN_MODEL: 'Qwen/Qwen3.5-2B'
};

test('Qwen runtime is disabled by default', async () => {
  let calls = 0;
  const result = await generateMessinhoQwenReply({
    messages: [{ role: 'user', content: 'Hallo' }],
    env: {},
    fetchImpl: async () => { calls += 1; }
  });
  assert.equal(result.status, 'disabled');
  assert.equal(calls, 0);
});

test('enabled runtime accepts only private self-hosted inference endpoints', () => {
  assert.equal(resolveMessinhoQwenConfig(enabledEnv).ready, true);
  for (const url of ['https://api.example.com/v1', 'http://169.254.169.254/latest', 'file:///tmp/model']) {
    const config = resolveMessinhoQwenConfig({ ...enabledEnv, MESSINHO_QWEN_BASE_URL: url });
    assert.equal(config.ready, false);
    assert.equal(config.configError, 'qwen_endpoint_must_be_private');
  }
});

test('missing key and endpoint fail closed without leaking secrets', async () => {
  const result = await generateMessinhoQwenReply({
    messages: [{ role: 'user', content: 'Hallo' }],
    env: { MESSINHO_QWEN_ENABLED: 'true', MESSINHO_QWEN_BASE_URL: 'http://vllm:8000/v1' },
    fetchImpl: async () => { throw new Error('must not call'); }
  });
  assert.equal(result.status, 'unavailable');
  assert.equal(result.error_code, 'qwen_api_key_missing');
  assert.equal(JSON.stringify(result).includes('test-secret'), false);
});

test('Qwen request sends bounded chat messages to the configured private model', async () => {
  let request;
  const result = await generateMessinhoQwenReply({
    messages: [{ role: 'system', content: 'Du bist MESSINHO.' }, { role: 'user', content: 'Hallo' }],
    env: enabledEnv,
    fetchImpl: async (url, options) => {
      request = { url, options, body: JSON.parse(options.body) };
      return { ok: true, json: async () => ({ choices: [{ message: { content: 'Hallo! Schön, dass du da bist.' } }] }) };
    }
  });
  assert.equal(result.status, 'completed');
  assert.equal(result.provider, 'qwen3.5-self-hosted');
  assert.equal(result.model, 'Qwen/Qwen3.5-2B');
  assert.equal(request.url, 'http://vllm:8000/v1/chat/completions');
  assert.equal(request.options.headers.authorization, 'Bearer test-secret');
  assert.equal(request.body.model, 'Qwen/Qwen3.5-2B');
  assert.equal(request.body.messages.length, 2);
  assert.equal(request.body.stream, false);
});

test('Qwen runtime rejects oversized and malformed inputs before network access', async () => {
  let calls = 0;
  const fetchImpl = async () => { calls += 1; throw new Error('must not call'); };
  const oversized = await generateMessinhoQwenReply({
    messages: [{ role: 'user', content: 'x'.repeat(12001) }], env: enabledEnv, fetchImpl
  });
  const invalid = await generateMessinhoQwenReply({
    messages: [{ role: 'tool', content: 'bad role' }], env: enabledEnv, fetchImpl
  });
  assert.equal(oversized.error_code, 'qwen_invalid_messages');
  assert.equal(invalid.error_code, 'qwen_invalid_messages');
  assert.equal(calls, 0);
});

test('Qwen runtime sanitizes transport errors and rejects malformed output', async () => {
  const unavailable = await generateMessinhoQwenReply({
    messages: [{ role: 'user', content: 'Hallo' }], env: enabledEnv,
    fetchImpl: async () => ({ ok: false, status: 503, json: async () => ({ secret: 'private' }) })
  });
  const invalid = await generateMessinhoQwenReply({
    messages: [{ role: 'user', content: 'Hallo' }], env: enabledEnv,
    fetchImpl: async () => ({ ok: true, json: async () => ({ choices: [] }) })
  });
  assert.equal(unavailable.error_code, 'qwen_inference_unavailable');
  assert.equal(invalid.error_code, 'qwen_invalid_completion');
  assert.equal(JSON.stringify(unavailable).includes('private'), false);
});
