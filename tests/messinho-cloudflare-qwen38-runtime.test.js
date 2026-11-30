import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MESSINHO_CLOUDFLARE_QWEN38_MODEL,
  requestMessinhoCloudflareQwen38Completion,
  resolveMessinhoCloudflareQwen38Config
} from '../backend/messinho-cloudflare-qwen38-runtime.js';

const env = {
  MESSINHO_LANGUAGE_MODEL: 'qwen3.8-cloudflare',
  CLOUDFLARE_ACCOUNT_ID: '74ca6eb919000d7e2992831d38f89ab8',
  CLOUDFLARE_WORKERS_AI_TOKEN: 'test-secret-token',
  MESSINHO_CLOUDFLARE_COST_HARDSTOP: 'false',
  MESSINHO_CLOUDFLARE_FREE_TIER_CONFIRMED: 'true'
};

test('Cloudflare Qwen 3.8 is opt-in and defaults to disabled', () => {
  const config = resolveMessinhoCloudflareQwen38Config({});
  assert.equal(config.selected, false);
  assert.equal(config.model, MESSINHO_CLOUDFLARE_QWEN38_MODEL);
  assert.equal(config.errorCode, 'qwen_cloudflare_not_selected');
});

test('Cloudflare Qwen 3.8 cost hardstop blocks even valid credentials by default', async () => {
  let calls = 0;
  const guardedEnv = { ...env };
  delete guardedEnv.MESSINHO_CLOUDFLARE_COST_HARDSTOP;
  delete guardedEnv.MESSINHO_CLOUDFLARE_FREE_TIER_CONFIRMED;
  const config = resolveMessinhoCloudflareQwen38Config(guardedEnv);
  assert.equal(config.costHardstopEnabled, true);
  assert.equal(config.requestsAllowed, false);
  assert.equal(config.errorCode, 'qwen_cloudflare_cost_hardstop_active');
  const result = await requestMessinhoCloudflareQwen38Completion({
    messages: [{ role: 'user', content: 'Hallo' }], env: guardedEnv,
    fetchImpl: async () => { calls += 1; throw new Error('hardstop must block'); }
  });
  assert.equal(result.status, 'unavailable');
  assert.equal(result.error_code, 'qwen_cloudflare_cost_hardstop_active');
  assert.equal(calls, 0);
});

test('Cloudflare Qwen 3.8 requires explicit Free-tier confirmation after hardstop override', () => {
  const config = resolveMessinhoCloudflareQwen38Config({ ...env, MESSINHO_CLOUDFLARE_FREE_TIER_CONFIRMED: 'false' });
  assert.equal(config.requestsAllowed, false);
  assert.equal(config.errorCode, 'qwen_cloudflare_free_tier_not_confirmed');
});

test('Cloudflare Qwen 3.8 resolves the exact model and server-side credentials', () => {
  const config = resolveMessinhoCloudflareQwen38Config(env);
  assert.equal(config.selected, true);
  assert.equal(config.accountId, env.CLOUDFLARE_ACCOUNT_ID);
  assert.equal(config.hasApiToken, true);
  assert.equal(Object.hasOwn(config, 'apiToken'), false);
  assert.equal(JSON.stringify(config).includes(env.CLOUDFLARE_WORKERS_AI_TOKEN), false);
  assert.equal(config.model, '@cf/qwen/qwen3.8-27b');
  assert.equal(config.runtime, 'remote-cloudflare-rest');
});

test('Cloudflare Qwen 3.8 sends one bounded non-streaming request to the account endpoint', async () => {
  let requestUrl = '';
  let options;
  const result = await requestMessinhoCloudflareQwen38Completion({
    messages: [
      { role: 'system', content: 'Use only supplied project knowledge.' },
      { role: 'user', content: 'Antworte nur mit Hallo.' }
    ],
    maxNewTokens: 48,
    env,
    fetchImpl: async (url, requestOptions) => {
      requestUrl = String(url);
      options = requestOptions;
      return {
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: 'Hallo.' } }] })
      };
    }
  });
  assert.equal(result.status, 'completed');
  assert.equal(result.content, 'Hallo.');
  assert.equal(result.model, '@cf/qwen/qwen3.8-27b');
  assert.equal(requestUrl, 'https://api.cloudflare.com/client/v4/accounts/74ca6eb919000d7e2992831d38f89ab8/ai/v1/chat/completions');
  assert.equal(options.method, 'POST');
  assert.equal(options.headers.authorization, 'Bearer test-secret-token');
  const body = JSON.parse(options.body);
  assert.equal(body.model, '@cf/qwen/qwen3.8-27b');
  assert.equal(body.max_tokens, 48);
  assert.equal(body.stream, false);
});

test('Cloudflare Qwen 3.8 never sends a request without valid credentials', async () => {
  let calls = 0;
  const result = await requestMessinhoCloudflareQwen38Completion({
    messages: [{ role: 'user', content: 'Hallo' }],
    env: { MESSINHO_LANGUAGE_MODEL: 'qwen3.8-cloudflare', MESSINHO_CLOUDFLARE_COST_HARDSTOP: 'false', MESSINHO_CLOUDFLARE_FREE_TIER_CONFIRMED: 'true' },
    fetchImpl: async () => { calls += 1; throw new Error('must not call without credentials'); }
  });
  assert.equal(result.status, 'unavailable');
  assert.equal(result.error_code, 'qwen_cloudflare_account_id_invalid');
  assert.equal(calls, 0);
});

test('Cloudflare Qwen 3.8 rejects untrusted endpoints and oversized messages before fetch', async () => {
  let calls = 0;
  const badEndpoint = await requestMessinhoCloudflareQwen38Completion({
    messages: [{ role: 'user', content: 'Hallo' }],
    env: { ...env, MESSINHO_CLOUDFLARE_BASE_URL: 'https://example.com' },
    fetchImpl: async () => { calls += 1; throw new Error('must not call untrusted endpoint'); }
  });
  assert.equal(badEndpoint.status, 'unavailable');
  assert.equal(badEndpoint.error_code, 'qwen_cloudflare_base_url_invalid');

  const oversized = await requestMessinhoCloudflareQwen38Completion({
    messages: [{ role: 'user', content: 'x'.repeat(12001) }],
    env,
    fetchImpl: async () => { calls += 1; throw new Error('must not call with oversized message'); }
  });
  assert.equal(oversized.status, 'invalid_request');
  assert.equal(oversized.error_code, 'qwen_cloudflare_invalid_messages');
  assert.equal(calls, 0);
});

test('Cloudflare errors do not expose credentials or response bodies', async () => {
  const result = await requestMessinhoCloudflareQwen38Completion({
    messages: [{ role: 'user', content: 'Hallo' }],
    env,
    fetchImpl: async () => ({ ok: false, status: 429 })
  });
  assert.equal(result.status, 'unavailable');
  assert.equal(result.error_code, 'qwen_cloudflare_http_error');
  assert.equal(JSON.stringify(result).includes('test-secret-token'), false);
});
