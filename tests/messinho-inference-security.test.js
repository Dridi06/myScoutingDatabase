import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [caddy, compose, ignore] = await Promise.all([
  readFile(new URL('../inference/Caddyfile', import.meta.url), 'utf8'),
  readFile(new URL('../inference/docker-compose.yml', import.meta.url), 'utf8'),
  readFile(new URL('../.gitignore', import.meta.url), 'utf8')
]);

test('inference proxy allowlists only the exact MESSINHO model-list and chat endpoints', () => {
  assert.match(caddy, /path \/v1\/models\s+method GET/s);
  assert.match(caddy, /path \/v1\/chat\/completions\s+method POST/s);
  assert.match(caddy, /handle\s*\{\s*respond "Not Found" 404\s*\}/s);
  assert.doesNotMatch(caddy, /path \/invocations|path \/pause|path \/update_weights/i);
});

test('vLLM API key is injected through its documented environment variable, not command arguments', () => {
  assert.match(compose, /VLLM_API_KEY: \$\{MESSINHO_MODEL_API_KEY:/);
  assert.doesNotMatch(compose, /--api-key/);
  assert.match(compose, /VLLM_REQUEST_BODY_LOG_LEVEL: WARNING/);
  assert.match(compose, /expose:\s+- "8000"/);
  assert.doesNotMatch(compose, /ports:\s+- ["']?8000:/);
});

test('model weights, runtime secrets and generated benchmark responses stay outside Git', () => {
  assert.match(ignore, /inference\/\.env/);
  assert.match(ignore, /models/);
  assert.match(ignore, /inference\/benchmark-results\//);
});
