/**
 * MESSINHO Qwen3.5 runtime adapter.
 * Talks only to a private, self-hosted vLLM-compatible inference service.
 * It never calls a public model API and never falls back when Qwen is enabled.
 */
export const MESSINHO_QWEN_RUNTIME_VERSION = '1.0.0';

const MAX_MESSAGES = 12;
const MAX_INPUT_CHARS = 24000;
const MAX_MESSAGE_CHARS = 12000;
const MAX_OUTPUT_TOKENS = 512;
const MAX_TIMEOUT_MS = 30000;

function privateHost(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/^\[|\]$/gu, '');
  if (['localhost', 'vllm', 'qwen-inference', '127.0.0.1', '::1'].includes(host)) return true;
  if (host.endsWith('.internal')) return true;
  if (/^10\.(?:\d{1,3}\.){2}\d{1,3}$/u.test(host)) return true;
  if (/^192\.168\.(?:\d{1,3}\.)\d{1,3}$/u.test(host)) return true;
  const match = host.match(/^172\.(\d{1,2})\.(?:\d{1,3}\.)\d{1,3}$/u);
  return Boolean(match && Number(match[1]) >= 16 && Number(match[1]) <= 31);
}

export function resolveMessinhoQwenConfig(env = process.env) {
  const enabled = String(env.MESSINHO_QWEN_ENABLED || '').trim().toLowerCase() === 'true';
  const model = String(env.MESSINHO_QWEN_MODEL || 'Qwen/Qwen3.5-2B').trim();
  const apiKey = String(env.MESSINHO_QWEN_API_KEY || '').trim();
  const rawBaseUrl = String(env.MESSINHO_QWEN_BASE_URL || '').trim();
  let baseUrl = '';
  let configError = null;
  if (enabled) {
    try {
      const parsed = new URL(rawBaseUrl);
      if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.search || parsed.hash || !privateHost(parsed.hostname)) {
        configError = 'qwen_endpoint_must_be_private';
      } else {
        baseUrl = parsed.toString().replace(/\/+$/u, '');
      }
    } catch {
      configError = 'qwen_endpoint_not_configured';
    }
    if (!apiKey) configError = 'qwen_api_key_missing';
    if (!model || model.length > 120) configError = 'qwen_model_invalid';
  }
  return {
    enabled,
    ready: enabled && !configError,
    model,
    baseUrl,
    apiKey: enabled && !configError ? apiKey : '',
    configError,
    maxOutputTokens: Math.min(MAX_OUTPUT_TOKENS, Math.max(32, Number(env.MESSINHO_QWEN_MAX_OUTPUT_TOKENS) || 256)),
    timeoutMs: Math.min(MAX_TIMEOUT_MS, Math.max(1000, Number(env.MESSINHO_QWEN_TIMEOUT_MS) || 18000))
  };
}

function validateMessages(messages) {
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > MAX_MESSAGES) return null;
  let total = 0;
  const normalized = [];
  for (const item of messages) {
    if (!item || !['system', 'user', 'assistant'].includes(item.role) || typeof item.content !== 'string') return null;
    const content = item.content.trim();
    if (!content || content.length > MAX_MESSAGE_CHARS) return null;
    total += content.length;
    normalized.push({ role: item.role, content });
  }
  return total <= MAX_INPUT_CHARS ? normalized : null;
}

function safeErrorCode(status) {
  if (status === 401 || status === 403) return 'qwen_authentication_failed';
  if (status === 404) return 'qwen_model_or_route_not_found';
  if (status === 429) return 'qwen_capacity_limited';
  if (status >= 500) return 'qwen_inference_unavailable';
  return 'qwen_request_rejected';
}

export async function generateMessinhoQwenReply({
  messages,
  env = process.env,
  fetchImpl = globalThis.fetch
} = {}) {
  const config = resolveMessinhoQwenConfig(env);
  if (!config.enabled) return { status: 'disabled', content: null, error_code: 'qwen_runtime_disabled', model: 'messinho-scratch', provider_independent: true };
  if (!config.ready) return { status: 'unavailable', content: null, error_code: config.configError || 'qwen_configuration_invalid', model: config.model, provider_independent: true };
  const safeMessages = validateMessages(messages);
  if (!safeMessages) return { status: 'invalid_input', content: null, error_code: 'qwen_invalid_messages', model: config.model, provider_independent: true };
  if (typeof fetchImpl !== 'function') return { status: 'unavailable', content: null, error_code: 'qwen_fetch_unavailable', model: config.model, provider_independent: true };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);
  try {
    const response = await fetchImpl(`${config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${config.apiKey}`
      },
      body: JSON.stringify({
        model: config.model,
        messages: safeMessages,
        max_tokens: config.maxOutputTokens,
        temperature: 0.35,
        stream: false
      }),
      signal: controller.signal
    });
    if (!response?.ok) return { status: 'unavailable', content: null, error_code: safeErrorCode(Number(response?.status) || 0), model: config.model, provider_independent: true };
    const payload = await response.json();
    const content = payload?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim() || content.length > 12000) {
      return { status: 'invalid_output', content: null, error_code: 'qwen_invalid_completion', model: config.model, provider_independent: true };
    }
    return {
      status: 'completed',
      content: content.trim(),
      model: config.model,
      provider: 'qwen3.5-self-hosted',
      runtime: 'private-vllm',
      provider_independent: true
    };
  } catch (error) {
    return {
      status: 'unavailable',
      content: null,
      error_code: error?.name === 'AbortError' ? 'qwen_timeout' : 'qwen_connection_failed',
      model: config.model,
      provider_independent: true
    };
  } finally {
    clearTimeout(timer);
  }
}
