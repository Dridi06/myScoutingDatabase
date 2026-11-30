import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkMessinhoQwen35Readiness,
  requestMessinhoQwen35Completion,
  resolveMessinhoQwen35Config
} from '../backend/messinho-qwen35-runtime.js';

test('Qwen 3.5 is selected explicitly and resolves to a loopback-only CPU endpoint', () => {
  const config = resolveMessinhoQwen35Config({ MESSINHO_LANGUAGE_MODEL: 'qwen3.5' });
  assert.equal(config.selected, true);
  assert.equal(config.baseUrl, 'http://127.0.0.1:8011/v1');
  assert.equal(config.model, 'Qwen3.5-2B-Q4_K_M');
  assert.equal(config.requiresApiKey, false);
  assert.equal(config.runtime, 'local-llama.cpp-cpu');
});

test('Qwen runtime rejects a remote endpoint and never sends a request to it', async () => {
  let calls = 0;
  const result = await requestMessinhoQwen35Completion({
    messages: [{ role: 'user', content: 'Hallo' }],
    env: {
      MESSINHO_LANGUAGE_MODEL: 'qwen3.5',
      MESSINHO_QWEN35_BASE_URL: 'https://provider.example/v1'
    },
    fetchImpl: async () => { calls += 1; throw new Error('must not call remote provider'); }
  });
  assert.equal(result.status, 'unavailable');
  assert.equal(result.error_code, 'qwen_endpoint_must_be_loopback');
  assert.equal(calls, 0);
});

test('Qwen request sends bounded chat data to loopback without an API key', async () => {
  let requestUrl = '';
  let requestOptions;
  const result = await requestMessinhoQwen35Completion({
    messages: [
      { role: 'system', content: 'Nutze nur den bereitgestellten MESSINHO-Projektkontext.' },
      { role: 'user', content: 'Explain a matrix in English.' }
    ],
    maxNewTokens: 700,
    env: { MESSINHO_LANGUAGE_MODEL: 'qwen3.5' },
    fetchImpl: async (url, options) => {
      requestUrl = String(url);
      requestOptions = options;
      return {
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: '<think>internal</think> A matrix is a rectangular array.' } }] })
      };
    }
  });
  assert.equal(result.status, 'completed');
  assert.equal(result.content, 'A matrix is a rectangular array.');
  assert.equal(result.model, 'Qwen3.5-2B-Q4_K_M');
  assert.equal(requestUrl, 'http://127.0.0.1:8011/v1/chat/completions');
  assert.equal(requestOptions.method, 'POST');
  assert.equal(requestOptions.headers.authorization, undefined);
  const body = JSON.parse(requestOptions.body);
  assert.equal(body.model, 'Qwen3.5-2B-Q4_K_M');
  assert.equal(body.max_tokens, 512);
  assert.equal(body.chat_template_kwargs.enable_thinking, false);
});

test('Qwen rejects malformed and oversized messages before local inference', async () => {
  let calls = 0;
  const result = await requestMessinhoQwen35Completion({
    messages: [{ role: 'user', content: 'x'.repeat(12001) }],
    env: { MESSINHO_LANGUAGE_MODEL: 'qwen3.5' },
    fetchImpl: async () => { calls += 1; throw new Error('invalid input must not be sent'); }
  });
  assert.equal(result.status, 'invalid_request');
  assert.equal(result.error_code, 'qwen_invalid_messages');
  assert.equal(calls, 0);
});

test('Qwen readiness requires the exact configured local model alias', async () => {
  const env = { MESSINHO_LANGUAGE_MODEL: 'qwen3.5' };
  const ready = await checkMessinhoQwen35Readiness({
    env,
    fetchImpl: async url => {
      assert.equal(String(url), 'http://127.0.0.1:8011/v1/models');
      return { ok: true, json: async () => ({ data: [{ id: 'Qwen3.5-2B-Q4_K_M' }] }) };
    }
  });
  assert.equal(ready.ready, true);
  assert.equal(ready.status, 'ready');

  const wrong = await checkMessinhoQwen35Readiness({
    env,
    fetchImpl: async () => ({ ok: true, json: async () => ({ data: [{ id: 'other-model' }] }) })
  });
  assert.equal(wrong.ready, false);
  assert.equal(wrong.error_code, 'qwen_expected_model_not_served');
});
