import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { generateMessinhoScratchReply } from '../backend/messinho-scratch-runtime-bridge.js';

function fakeSpawn(response, exitCode = 0) {
  return (_command, _args, options) => {
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.stdin = new PassThrough();
    child.kill = () => {};
    child.stdin.on('finish', () => {
      queueMicrotask(() => {
        child.stdout.end(JSON.stringify(response) + '\n');
        child.emit('close', exitCode);
      });
    });
    return child;
  };
}

test('fails closed if local scratch artifacts are not configured', async () => {
  const result = await generateMessinhoScratchReply({
    messages: [{ role: 'user', content: 'Hallo' }],
    env: {}
  });
  assert.equal(result.status, 'unavailable');
  assert.equal(result.error_code, 'scratch_model_artifacts_not_configured');
});

test('rejects invalid chat input before starting a worker', async () => {
  let started = false;
  const result = await generateMessinhoScratchReply({
    messages: [{ role: 'system', content: 'Only system' }],
    env: { MESSINHO_SCRATCH_CHECKPOINT: '/local/model.pt', MESSINHO_SCRATCH_TOKENIZER: '/local/tokenizer.json' },
    spawnImpl: () => { started = true; throw new Error('must not start'); }
  });
  assert.equal(result.status, 'invalid_request');
  assert.equal(started, false);
});

test('returns only validated local worker output', async () => {
  const result = await generateMessinhoScratchReply({
    messages: [{ role: 'user', content: 'Hallo' }],
    env: { MESSINHO_SCRATCH_CHECKPOINT: '/local/model.pt', MESSINHO_SCRATCH_TOKENIZER: '/local/tokenizer.json' },
    spawnImpl: fakeSpawn({ status: 'completed', content: 'Guten Tag.' })
  });
  assert.deepEqual(result, {
    status: 'completed', content: 'Guten Tag.',
    model: 'messinho-scratch', runtime: 'local-python'
  });
});

test('does not convert worker failure into a provider fallback', async () => {
  const result = await generateMessinhoScratchReply({
    messages: [{ role: 'user', content: 'Hallo' }],
    env: { MESSINHO_SCRATCH_CHECKPOINT: '/local/model.pt', MESSINHO_SCRATCH_TOKENIZER: '/local/tokenizer.json' },
    spawnImpl: fakeSpawn({ status: 'unavailable', error_code: 'scratch_model_artifacts_missing' })
  });
  assert.equal(result.status, 'unavailable');
  assert.equal(result.error_code, 'scratch_model_artifacts_missing');
});
