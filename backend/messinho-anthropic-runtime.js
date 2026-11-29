/**
 * Optional Anthropic Messages API adapter for MESSINHO conversation composition.
 * Disabled by default. It never uses Claude.ai browser sessions or cookies.
 * No request is sent unless MESSINHO_ANTHROPIC_ENABLED=true and an API key
 * plus an explicit model ID are supplied by the deployment environment.
 */
const API_URL = 'https://api.anthropic.com/v1/messages';
const MAX_MESSAGES = 12;
const MAX_INPUT_CHARS = 24000;
const MAX_OUTPUT_CHARS = 12000;

function boundedText(value, max) {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

function resolveConfig(env = process.env) {
  return {
    enabled: env.MESSINHO_ANTHROPIC_ENABLED === 'true',
    apiKey: boundedText(env.ANTHROPIC_API_KEY, 500).trim(),
    model: boundedText(env.ANTHROPIC_MODEL, 120).trim(),
    maxTokens: Math.max(32, Math.min(1024, Math.floor(Number(env.MESSINHO_ANTHROPIC_MAX_TOKENS) || 256)))
  };
}

function normalizeMessages(messages) {
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > MAX_MESSAGES) throw new TypeError('invalid_message_count');
  const system = [];
  const turns = [];
  let totalChars = 0;
  for (const item of messages) {
    if (!item || !['system', 'user', 'assistant'].includes(item.role)) throw new TypeError('invalid_message_role');
    if (typeof item.content !== 'string') throw new TypeError('empty_message');
    const content = item.content.trim();
    if (!content) throw new TypeError('empty_message');
    if (content.length > 12000) throw new TypeError('input_too_large');
    totalChars += content.length;
    if (totalChars > MAX_INPUT_CHARS) throw new TypeError('input_too_large');
    if (item.role === 'system') { system.push(content); continue; }
    const previous = turns.at(-1);
    if (previous?.role === item.role) previous.content += '\n\n' + content;
    else turns.push({ role: item.role, content });
  }
  if (!turns.length || turns[0].role !== 'user') throw new TypeError('user_turn_required');
  return { system: system.join('\n\n'), messages: turns };
}

function mapApiError(status) {
  if (status === 401 || status === 403) return 'anthropic_auth_failed';
  if (status === 429) return 'anthropic_rate_limited';
  if (status === 529) return 'anthropic_overloaded';
  if (status >= 500) return 'anthropic_service_unavailable';
  return 'anthropic_request_rejected';
}

export async function generateMessinhoAnthropicReply({ messages, maxNewTokens, timeoutMs = 18000, env = process.env, fetchImpl = globalThis.fetch } = {}) {
  const config = resolveConfig(env);
  if (!config.enabled) return { status: 'disabled', content: null, error_code: 'anthropic_runtime_disabled', provider: 'anthropic' };
  if (!config.apiKey) return { status: 'unavailable', content: null, error_code: 'anthropic_api_key_missing', provider: 'anthropic' };
  if (!config.model) return { status: 'unavailable', content: null, error_code: 'anthropic_model_not_configured', provider: 'anthropic' };
  if (typeof fetchImpl !== 'function') return { status: 'unavailable', content: null, error_code: 'fetch_unavailable', provider: 'anthropic' };

  let normalized;
  try { normalized = normalizeMessages(messages); }
  catch (error) { return { status: 'invalid_request', content: null, error_code: error.message, provider: 'anthropic' }; }

  const requestedTokens = Number.isFinite(Number(maxNewTokens)) ? Math.floor(Number(maxNewTokens)) : config.maxTokens;
  const maxTokens = Math.max(32, Math.min(config.maxTokens, 1024, requestedTokens || config.maxTokens));
  const timeout = Math.max(1000, Math.min(30000, Number(timeoutMs) || 18000));
  let response;
  try {
    response = await fetchImpl(API_URL, {
      method: 'POST',
      signal: AbortSignal.timeout(timeout),
      headers: { 'content-type': 'application/json', 'x-api-key': config.apiKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: config.model, max_tokens: maxTokens, ...(normalized.system ? { system: normalized.system } : {}), messages: normalized.messages })
    });
  } catch (error) {
    return { status: 'error', content: null, error_code: error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 'anthropic_timeout' : 'anthropic_network_error', provider: 'anthropic', model: config.model };
  }
  if (!response?.ok) return { status: 'error', content: null, error_code: mapApiError(Number(response?.status) || 0), http_status: Number(response?.status) || null, provider: 'anthropic', model: config.model };

  let payload;
  try { payload = await response.json(); }
  catch { return { status: 'error', content: null, error_code: 'anthropic_invalid_response', provider: 'anthropic', model: config.model }; }
  const content = Array.isArray(payload?.content)
    ? payload.content.filter(block => block?.type === 'text' && typeof block.text === 'string').map(block => block.text).join('\n').trim().slice(0, MAX_OUTPUT_CHARS)
    : '';
  if (!content) return { status: 'error', content: null, error_code: 'anthropic_empty_response', provider: 'anthropic', model: config.model };
  return {
    status: 'completed', content, provider: 'anthropic', model: config.model,
    usage: {
      input_tokens: Number.isFinite(payload?.usage?.input_tokens) ? payload.usage.input_tokens : null,
      output_tokens: Number.isFinite(payload?.usage?.output_tokens) ? payload.usage.output_tokens : null
    }
  };
}

export function inspectMessinhoAnthropicConfig(env = process.env) {
  const config = resolveConfig(env);
  return { enabled: config.enabled, configured: Boolean(config.apiKey && config.model), model: config.model || null, max_tokens: config.maxTokens, sends_requests: config.enabled && Boolean(config.apiKey && config.model) };
}
