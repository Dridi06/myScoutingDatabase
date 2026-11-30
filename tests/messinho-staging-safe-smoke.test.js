import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const smokeScript = path.join(root, 'scripts', 'messinho-staging-safe-smoke.mjs');
const refusal = 'Refusing to contact a host other than the exact MESSINHO Staging service.';

for (const target of [
  'https://myscoutingdatabase.onrender.com',
  'https://example.com',
  'http://myscoutingdatabase-messinho-staging.onrender.com',
  'https://myscoutingdatabase-messinho-staging.onrender.com/other',
]) {
  test(`staging smoke refuses unsafe target ${target}`, () => {
    const result = spawnSync(process.execPath, [smokeScript], {
      encoding: 'utf8',
      env: { ...process.env, MESSINHO_STAGING_URL: target },
      timeout: 5_000,
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, new RegExp(refusal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.doesNotMatch(result.stdout, /"status": "passed"/);
  });
}
