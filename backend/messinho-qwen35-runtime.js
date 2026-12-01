import { URL } from 'node:url';

export const MESSINHO_QWEN35_RUNTIME_VERSION = '1.0.0-local-cpu';
export const MESSINHO_QWEN35_MODEL_DEFAULT = 'Qwen3.5-2B-Q4_K_M';
export const MESSINHO_QWEN35_BASE_URL_DEFAULT = 'http://127.0.0.1:8011/v1';

function boundedInteger(value, fallback, minimum, maximum) {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) return fallback;
  return Math.max(minimum, Math.min(maximum, parsed));
}

function normalizeLoopbackBaseUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    const url = new URL(value.trim());
    const rawHost = url.hostname.toLowerCase();
    const host = rawHost.startsWith('[') && rawHost.endsWith(']') ? rawHost.slice(1, -1) : rawHost;
    if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '::1'].includes(host)) return '';
    if (url.username || url.password || url.search || url.hash) return '';
    if ((url.pathname.endsWith('/') ? url.pathname.slice(0, -1) : url.pathname) !== '/v1') return '';
    return url.origin + '/v1';
  } catch {
    return '';
  }
}

export function resolveMessinhoQwen35Config(env = process.env) {
  const selected = String(env?.MESSINHO_LANGUAGE_MODEL || 'messinho-scratch').trim().toLowerCase() === 'qwen3.5';
  const port = boundedInteger(env?.MESSINHO_QWEN35_PORT, 8011, 1024, 65535);
  const requestedBaseUrl = env?.MESSINHO_QWEN35_BASE_URL || ('http://127.0.0.1:' + port + '/v1');
  const baseUrl = normalizeLoopbackBaseUrl(requestedBaseUrl);
  const model = String(env?.MESSINHO_QWEN35_MODEL_NAME || MESSINHO_QWEN35_MODEL_DEFAULT).trim().slice(0, 120);
  return {
    selected,
    baseUrl,
    model: model || MESSINHO_QWEN35_MODEL_DEFAULT,
    port,
    contextWindowTokens: boundedInteger(env?.MESSINHO_QWEN35_CONTEXT_TOKENS, 8192, 2048, 16384),
    maxCompletionTokens: boundedInteger(env?.MESSINHO_QWEN35_MAX_OUTPUT_TOKENS, 512, 32, 1024),
    requiresApiKey: false,
    provider: 'qwen-local',
    runtime: 'local-llama.cpp-cpu',
    mode: 'local_qwen35_cpu',
    providerIndependent: true,
    errorCode: selected && !baseUrl ? 'qwen_endpoint_must_be_loopback' : null
  };
}

function validateMessages(messages) {
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > 12) return null;
  let totalChars = 0;
  const clean = [];
  for (const message of messages) {
    if (!message || typeof message !== 'object' || Array.isArray(message)) return null;
    if (!['system', 'user', 'assistant'].includes(message.role)) return null;
    if (typeof message.content !== 'string' || !message.content.trim() || message.content.length > 12000) return null;
    totalChars += message.content.length;
    if (totalChars > 32000) return null;
    clean.push({ role: message.role, content: message.content });
  }
  if (!clean.some(message => message.role === 'user')) return null;
  return clean;
}

function cleanGeneratedText(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/<think>[\s\S]*?<\/think>/giu, '')
    .replace(/<\|im_start\|>assistant(?:\s+analysis)?/giu, '')
    .trim()
    .slice(0, 10000);
}

export async function requestMessinhoQwen35Completion({
  messages,
  maxNewTokens = 256,
  timeoutMs = 30000,
  env = process.env,
  fetchImpl = globalThis.fetch
} = {}) {
  const config = resolveMessinhoQwen35Config(env);
  if (!config.selected) {
    return { status: 'unavailable', content: null, error_code: 'qwen_model_not_selected', model: config.model, runtime: config.runtime, provider_independent: true };
  }
  if (!config.baseUrl) {
    return { status: 'unavailable', content: null, error_code: config.errorCode || 'qwen_local_endpoint_required', model: config.model, runtime: config.runtime, provider_independent: true };
  }
  const cleanMessages = validateMessages(messages);
  if (!cleanMessages) {
    return { status: 'invalid_request', content: null, error_code: 'qwen_invalid_messages', model: config.model, runtime: config.runtime, provider_independent: true };
  }
  if (typeof fetchImpl !== 'function') {
    return { status: 'unavailable', content: null, error_code: 'qwen_fetch_unavailable', model: config.model, runtime: config.runtime, provider_independent: true };
  }

  const tokenLimit = boundedInteger(maxNewTokens, 256, 32, config.maxCompletionTokens);
  const timeout = boundedInteger(timeoutMs, 30000, 1000, 90000);
  try {
    const response = await fetchImpl(config.baseUrl + '/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model: config.model,
        messages: cleanMessages,
        max_tokens: tokenLimit,
        temperature: 0.2,
        top_p: 0.8,
        chat_template_kwargs: { enable_thinking: false }
      }),
      signal: AbortSignal.timeout(timeout)
    });
    if (!response?.ok) {
      return { status: 'unavailable', content: null, error_code: 'qwen_local_http_error', http_status: Number(response?.status) || null, model: config.model, runtime: config.runtime, provider_independent: true };
    }
    const payload = await response.json().catch(() => null);
    const content = cleanGeneratedText(payload?.choices?.[0]?.message?.content);
    if (!content) {
      return { status: 'invalid_output', content: null, error_code: 'qwen_empty_or_invalid_output', model: config.model, runtime: config.runtime, provider_independent: true };
    }
    return {
      status: 'completed',
      content,
      model: config.model,
      provider: config.provider,
      runtime: config.runtime,
      model_origin: 'open_weights_local',
      provider_independent: true
    };
  } catch (error) {
    const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    return {
      status: 'unavailable',
      content: null,
      error_code: timedOut ? 'qwen_local_timeout' : 'qwen_local_runtime_unavailable',
      model: config.model,
      provider: config.provider,
      runtime: config.runtime,
      provider_independent: true
    };
  }
}

export async function checkMessinhoQwen35Readiness({
  env = process.env,
  fetchImpl = globalThis.fetch,
  timeoutMs = 3000
} = {}) {
  const config = resolveMessinhoQwen35Config(env);
  if (!config.selected) return { status: 'not_selected', ready: false, error_code: 'qwen_model_not_selected', model: config.model };
  if (!config.baseUrl) return { status: 'blocked', ready: false, error_code: config.errorCode || 'qwen_local_endpoint_required', model: config.model };
  if (typeof fetchImpl !== 'function') return { status: 'unavailable', ready: false, error_code: 'qwen_fetch_unavailable', model: config.model };
  try {
    const response = await fetchImpl(config.baseUrl + '/models', {
      method: 'GET',
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(boundedInteger(timeoutMs, 3000, 500, 10000))
    });
    if (!response?.ok) return { status: 'unavailable', ready: false, error_code: 'qwen_local_health_http_error', model: config.model };
    const payload = await response.json().catch(() => null);
    const models = Array.isArray(payload?.data) ? payload.data : [];
    const ready = models.some(item => item && item.id === config.model);
    return {
      status: ready ? 'ready' : 'model_mismatch',
      ready,
      error_code: ready ? null : 'qwen_expected_model_not_served',
      model: config.model
    };
  } catch {
    return { status: 'unavailable', ready: false, error_code: 'qwen_local_runtime_unavailable', model: config.model };
  }
}
