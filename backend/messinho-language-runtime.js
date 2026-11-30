import { generateMessinhoScratchReply } from './messinho-scratch-runtime-bridge.js';
import { requestMessinhoQwen35Completion } from './messinho-qwen35-runtime.js';
import { requestMessinhoCloudflareQwen38Completion } from './messinho-cloudflare-qwen38-runtime.js';

export const MESSINHO_LANGUAGE_RUNTIME_VERSION = '1.0.0';

export async function generateMessinhoLanguageReply({
  messages,
  linguisticContext = null,
  maxNewTokens = 256,
  timeoutMs = 18000,
  env = process.env,
  scratchReplyImpl = generateMessinhoScratchReply,
  qwenReplyImpl = requestMessinhoQwen35Completion,
  cloudflareQwenReplyImpl = requestMessinhoCloudflareQwen38Completion
} = {}) {
  const selected = String(env?.MESSINHO_LANGUAGE_MODEL || 'messinho-scratch').trim().toLowerCase();

  if (selected === 'qwen3.8-cloudflare') {
    const hardstop = String(env?.MESSINHO_CLOUDFLARE_COST_HARDSTOP ?? 'true').trim().toLowerCase() !== 'false';
    const freeTierConfirmed = String(env?.MESSINHO_CLOUDFLARE_FREE_TIER_CONFIRMED ?? '').trim().toLowerCase() === 'true';
    if (hardstop || !freeTierConfirmed) {
      return {
        status: 'unavailable', content: null,
        error_code: hardstop ? 'qwen_cloudflare_cost_hardstop_active' : 'qwen_cloudflare_free_tier_not_confirmed',
        engine: 'qwen3.8-cloudflare', provider: 'cloudflare-workers-ai',
        model: '@cf/qwen/qwen3.8-27b', runtime: 'remote-cloudflare-rest',
        model_origin: 'hosted_open_weight_inference', provider_independent: true
      };
    }
    try {
      const result = await cloudflareQwenReplyImpl({ messages, maxNewTokens, env });
      return {
        ...result,
        engine: 'qwen3.8-cloudflare',
        provider: 'cloudflare-workers-ai',
        model: result?.model || '@cf/qwen/qwen3.8-27b',
        runtime: 'remote-cloudflare-rest',
        model_origin: 'hosted_open_weight_inference',
        provider_independent: true
      };
    } catch {
      return {
        status: 'unavailable',
        content: null,
        error_code: 'qwen_cloudflare_runtime_unavailable',
        engine: 'qwen3.8-cloudflare',
        provider: 'cloudflare-workers-ai',
        model: '@cf/qwen/qwen3.8-27b',
        runtime: 'remote-cloudflare-rest',
        model_origin: 'hosted_open_weight_inference',
        provider_independent: true
      };
    }
  }

  if (selected === 'qwen3.5') {
    try {
      const qwenTimeoutMs = Math.max(Number(timeoutMs) || 18000, 45000);
      const result = await qwenReplyImpl({ messages, maxNewTokens, timeoutMs: qwenTimeoutMs, env });
      return {
        ...result,
        engine: 'qwen3.5',
        provider: 'qwen-local',
        model: result?.model || 'Qwen3.5-2B-Q4_K_M',
        runtime: 'local-llama.cpp-cpu',
        model_origin: 'open_weights_local',
        provider_independent: true
      };
    } catch {
      return {
        status: 'unavailable',
        content: null,
        error_code: 'qwen_local_runtime_unavailable',
        engine: 'qwen3.5',
        provider: 'qwen-local',
        model: 'Qwen3.5-2B-Q4_K_M',
        runtime: 'local-llama.cpp-cpu',
        model_origin: 'open_weights_local',
        provider_independent: true
      };
    }
  }

  if (selected !== 'messinho-scratch') {
    return {
      status: 'unavailable',
      content: null,
      error_code: 'unsupported_messinho_language_model',
      engine: selected.slice(0, 48),
      provider: 'none',
      model: 'none',
      runtime: 'none',
      provider_independent: true
    };
  }

  try {
    const result = await scratchReplyImpl({
      messages,
      linguisticContext,
      maxNewTokens,
      timeoutMs,
      env
    });
    return {
      ...result,
      engine: 'messinho-scratch',
      provider: 'messinho-scratch',
      model: 'messinho-scratch',
      runtime: 'local-python',
      model_origin: 'project_scratch',
      provider_independent: true
    };
  } catch {
    return {
      status: 'unavailable',
      content: null,
      error_code: 'messinho_scratch_runtime_unavailable',
      engine: 'messinho-scratch',
      provider: 'messinho-scratch',
      model: 'messinho-scratch',
      runtime: 'local-python',
      model_origin: 'project_scratch',
      provider_independent: true
    };
  }
}
