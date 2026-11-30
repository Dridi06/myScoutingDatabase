import test from 'node:test';
import assert from 'node:assert/strict';
import { generateMessinhoLanguageReply } from '../backend/messinho-language-runtime.js';

test('language runtime keeps the project scratch model as the safe default', async () => {
  let scratchCalls = 0;
  let qwenCalls = 0;
  const result = await generateMessinhoLanguageReply({
    messages: [{ role: 'user', content: 'Hallo' }],
    env: {},
    scratchReplyImpl: async () => { scratchCalls += 1; return { status: 'completed', content: 'Hallo zurück.' }; },
    qwenReplyImpl: async () => { qwenCalls += 1; throw new Error('Qwen must not be selected implicitly'); }
  });
  assert.equal(result.status, 'completed');
  assert.equal(result.engine, 'messinho-scratch');
  assert.equal(result.runtime, 'local-python');
  assert.equal(scratchCalls, 1);
  assert.equal(qwenCalls, 0);
});

test('explicit Qwen selection uses only the local Qwen runtime', async () => {
  let scratchCalls = 0;
  let qwenCalls = 0;
  const result = await generateMessinhoLanguageReply({
    messages: [{ role: 'user', content: 'Hallo' }],
    env: { MESSINHO_LANGUAGE_MODEL: 'qwen3.5' },
    scratchReplyImpl: async () => { scratchCalls += 1; throw new Error('must not silently fall back'); },
    qwenReplyImpl: async () => { qwenCalls += 1; return { status: 'completed', content: 'Guten Tag.' }; }
  });
  assert.equal(result.status, 'completed');
  assert.equal(result.engine, 'qwen3.5');
  assert.equal(result.model, 'Qwen3.5-2B-Q4_K_M');
  assert.equal(result.runtime, 'local-llama.cpp-cpu');
  assert.equal(result.provider_independent, true);
  assert.equal(qwenCalls, 1);
  assert.equal(scratchCalls, 0);
});

test('selected Qwen failure is returned without scratch or hosted-provider fallback', async () => {
  let scratchCalls = 0;
  const result = await generateMessinhoLanguageReply({
    messages: [{ role: 'user', content: 'Hallo' }],
    env: { MESSINHO_LANGUAGE_MODEL: 'qwen3.5', MESSINHO_MODEL_BASE_URL: 'https://external.example/v1' },
    scratchReplyImpl: async () => { scratchCalls += 1; return { status: 'completed', content: 'fallback' }; },
    qwenReplyImpl: async () => ({ status: 'unavailable', error_code: 'qwen_endpoint_must_be_loopback' })
  });
  assert.equal(result.status, 'unavailable');
  assert.equal(result.error_code, 'qwen_endpoint_must_be_loopback');
  assert.equal(result.engine, 'qwen3.5');
  assert.equal(scratchCalls, 0);
});

test('unknown language runtime identifiers fail closed', async () => {
  const result = await generateMessinhoLanguageReply({
    messages: [{ role: 'user', content: 'Hallo' }],
    env: { MESSINHO_LANGUAGE_MODEL: 'unknown-engine' }
  });
  assert.equal(result.status, 'unavailable');
  assert.equal(result.error_code, 'unsupported_messinho_language_model');
});

test('explicit Cloudflare Qwen 3.8 selection uses the hosted adapter without local fallback', async () => {
  let scratchCalls = 0;
  let cloudflareCalls = 0;
  const result = await generateMessinhoLanguageReply({
    messages: [{ role: 'user', content: 'Hallo' }],
    env: { MESSINHO_LANGUAGE_MODEL: 'qwen3.8-cloudflare', MESSINHO_CLOUDFLARE_COST_HARDSTOP: 'false', MESSINHO_CLOUDFLARE_FREE_TIER_CONFIRMED: 'true' },
    scratchReplyImpl: async () => { scratchCalls += 1; throw new Error('must not fall back'); },
    cloudflareQwenReplyImpl: async () => {
      cloudflareCalls += 1;
      return { status: 'completed', content: 'Hallo.', model: '@cf/qwen/qwen3.8-27b' };
    }
  });
  assert.equal(result.status, 'completed');
  assert.equal(result.engine, 'qwen3.8-cloudflare');
  assert.equal(result.provider, 'cloudflare-workers-ai');
  assert.equal(result.runtime, 'remote-cloudflare-rest');
  assert.equal(result.model, '@cf/qwen/qwen3.8-27b');
  assert.equal(cloudflareCalls, 1);
  assert.equal(scratchCalls, 0);
});

test('Cloudflare Qwen 3.8 failure remains closed without local or alternate-provider fallback', async () => {
  let scratchCalls = 0;
  const result = await generateMessinhoLanguageReply({
    messages: [{ role: 'user', content: 'Hallo' }],
    env: { MESSINHO_LANGUAGE_MODEL: 'qwen3.8-cloudflare', MESSINHO_CLOUDFLARE_COST_HARDSTOP: 'false', MESSINHO_CLOUDFLARE_FREE_TIER_CONFIRMED: 'true' },
    scratchReplyImpl: async () => { scratchCalls += 1; return { status: 'completed', content: 'fallback' }; },
    cloudflareQwenReplyImpl: async () => ({ status: 'unavailable', error_code: 'qwen_cloudflare_token_missing' })
  });
  assert.equal(result.status, 'unavailable');
  assert.equal(result.error_code, 'qwen_cloudflare_token_missing');
  assert.equal(result.engine, 'qwen3.8-cloudflare');
  assert.equal(scratchCalls, 0);
});


test('Cloudflare cost hardstop blocks dispatcher before any provider invocation', async () => {
  let cloudflareCalls = 0;
  const result = await generateMessinhoLanguageReply({
    messages: [{ role: 'user', content: 'Hallo' }],
    env: { MESSINHO_LANGUAGE_MODEL: 'qwen3.8-cloudflare' },
    cloudflareQwenReplyImpl: async () => { cloudflareCalls += 1; return { status: 'completed', content: 'must not run' }; }
  });
  assert.equal(result.status, 'unavailable');
  assert.equal(result.error_code, 'qwen_cloudflare_cost_hardstop_active');
  assert.equal(cloudflareCalls, 0);
});
