export const MESSINHO_CLOUDFLARE_QWEN38_VERSION = '1.0.0';
export const MESSINHO_CLOUDFLARE_QWEN38_MODEL = '@cf/qwen/qwen3.8-27b';
const DEFAULT_BASE_URL = 'https://api.cloudflare.com/client/v4';

function boundedInteger(value, fallback, minimum, maximum) {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) return fallback;
  return Math.max(minimum, Math.min(maximum, parsed));
}

function safeString(value, max = 256) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function validateMessages(messages) {
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > 12) return null;
  let total = 0;
  const clean = [];
  for (const item of messages) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
    if (!['system', 'user', 'assistant'].includes(item.role)) return null;
    if (typeof item.content !== 'string' || !item.content.trim() || item.content.length > 12000) return null;
    total += item.content.length;
    if (total > 32000) return null;
    clean.push({ role: item.role, content: item.content });
  }
  return clean.some(item => item.role === 'user') ? clean : null;
}

function resolveBaseUrl(value) {
  const raw = safeString(value, 500) || DEFAULT_BASE_URL;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return '';
    if (url.hostname !== 'api.cloudflare.com') return '';
    return url.origin + url.pathname.replace(/\/$/u, '');
  } catch {
    return '';
  }
}

export function resolveMessinhoCloudflareQwen38Config(env = process.env) {
  const selected = safeString(env?.MESSINHO_LANGUAGE_MODEL, 80).toLowerCase() === 'qwen3.8-cloudflare';
  // Fail-closed cost circuit breaker: requests stay blocked unless the owner
  // explicitly disables the hardstop AND confirms the account is on Free.
  const costHardstopEnabled = safeString(env?.MESSINHO_CLOUDFLARE_COST_HARDSTOP, 8).toLowerCase() !== 'false';
  const freeTierConfirmed = safeString(env?.MESSINHO_CLOUDFLARE_FREE_TIER_CONFIRMED, 8).toLowerCase() === 'true';
  const accountId = safeString(env?.CLOUDFLARE_ACCOUNT_ID, 80);
  const apiToken = safeString(env?.CLOUDFLARE_WORKERS_AI_TOKEN, 4096);
  const baseUrl = resolveBaseUrl(env?.MESSINHO_CLOUDFLARE_BASE_URL);
  const maxOutputTokens = boundedInteger(env?.MESSINHO_CLOUDFLARE_MAX_OUTPUT_TOKENS, 256, 16, 1024);
  return {
    selected,
    costHardstopEnabled,
    freeTierConfirmed,
    requestsAllowed: !costHardstopEnabled && freeTierConfirmed,
    accountId: /^[a-f0-9]{32}$/iu.test(accountId) ? accountId : '',
    hasApiToken: Boolean(apiToken),
    baseUrl,
    model: MESSINHO_CLOUDFLARE_QWEN38_MODEL,
    maxOutputTokens,
    timeoutMs: boundedInteger(env?.MESSINHO_CLOUDFLARE_TIMEOUT_MS, 45000, 3000, 90000),
    provider: 'cloudflare-workers-ai',
    runtime: 'remote-cloudflare-rest',
    errorCode: !selected ? 'qwen_cloudflare_not_selected'
      : costHardstopEnabled ? 'qwen_cloudflare_cost_hardstop_active'
      : !freeTierConfirmed ? 'qwen_cloudflare_free_tier_not_confirmed'
      : !/^[a-f0-9]{32}$/iu.test(accountId) ? 'qwen_cloudflare_account_id_invalid'
      : !apiToken ? 'qwen_cloudflare_token_missing'
      : !baseUrl ? 'qwen_cloudflare_base_url_invalid' : null
  };
}

export async function requestMessinhoCloudflareQwen38Completion({
  messages, maxNewTokens = 256, env = process.env, fetchImpl = globalThis.fetch
} = {}) {
  const config = resolveMessinhoCloudflareQwen38Config(env);
  const metadata = { model: config.model, provider: config.provider, runtime: config.runtime, model_origin: 'hosted_open_weight_inference' };
  if (!config.selected) return { status: 'unavailable', content: null, error_code: config.errorCode, ...metadata };
  if (config.errorCode) return { status: 'unavailable', content: null, error_code: config.errorCode, ...metadata };
  const cleanMessages = validateMessages(messages);
  if (!cleanMessages) return { status: 'invalid_request', content: null, error_code: 'qwen_cloudflare_invalid_messages', ...metadata };
  if (typeof fetchImpl !== 'function') return { status: 'unavailable', content: null, error_code: 'qwen_cloudflare_fetch_unavailable', ...metadata };

  const outputTokens = boundedInteger(maxNewTokens, config.maxOutputTokens, 16, config.maxOutputTokens);
  const endpoint = config.baseUrl + '/accounts/' + config.accountId + '/ai/v1/chat/completions';
  try {
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        authorization: 'Bearer ' + safeString(env?.CLOUDFLARE_WORKERS_AI_TOKEN, 4096),
        'content-type': 'application/json',
        accept: 'application/json'
      },
      body: JSON.stringify({
        model: config.model,
        messages: cleanMessages,
        max_tokens: outputTokens,
        stream: false
      }),
      signal: AbortSignal.timeout(config.timeoutMs)
    });
    if (!response?.ok) {
      return { status: 'unavailable', content: null, error_code: 'qwen_cloudflare_http_error', http_status: Number(response?.status) || null, ...metadata };
    }
    const payload = await response.json().catch(() => null);
    const content = typeof payload?.choices?.[0]?.message?.content === 'string'
      ? payload.choices[0].message.content.trim().slice(0, 10000)
      : '';
    if (!content) return { status: 'invalid_output', content: null, error_code: 'qwen_cloudflare_empty_output', ...metadata };
    return { status: 'completed', content, ...metadata };
  } catch (error) {
    const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    return { status: 'unavailable', content: null, error_code: timedOut ? 'qwen_cloudflare_timeout' : 'qwen_cloudflare_request_failed', ...metadata };
  }
}
