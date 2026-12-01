import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { generateMessinhoScratchReply, inspectMessinhoScratchArtifacts } from '../backend/messinho-scratch-runtime-bridge.js';
import { buildMessinhoScratchLinguisticContext } from '../backend/messinho-scratch-context-adapter.js';

function fakeSpawn(response, exitCode = 0, onInput = () => {}) {
  return (_command, _args, options) => {
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.stdin = new PassThrough();
    child.kill = () => {};
    let input = '';
    child.stdin.on('data', chunk => { input += chunk.toString('utf8'); });
    child.stdin.on('finish', () => {
      queueMicrotask(() => {
        onInput(JSON.parse(input));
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


test('passes only the local worker allowlist and excludes application secrets', async () => {
  let workerOptions;
  const result = await generateMessinhoScratchReply({
    messages: [{ role: 'user', content: 'Hallo' }],
    env: {
      PATH: '/usr/bin',
      HOME: '/tmp/messinho-home',
      TMPDIR: '/tmp',
      LANG: 'C.UTF-8',
      MESSINHO_SCRATCH_CHECKPOINT: '/local/model.pt',
      MESSINHO_SCRATCH_TOKENIZER: '/local/tokenizer.json',
      DATABASE_URL: 'database-secret',
      SUPABASE_SERVICE_ROLE_KEY: 'supabase-secret',
      OPENAI_API_KEY: 'provider-secret',
      TAVILY_API_KEY: 'research-secret',
      MESSINHO_MODEL_API_KEY: 'legacy-secret',
      PYTHONPATH: '/untrusted/python/path',
      NODE_ENV: 'production'
    },
    spawnImpl: (command, args, options) => {
      workerOptions = options;
      return fakeSpawn({ status: 'completed', content: 'Guten Tag.' })(command, args, options);
    }
  });
  assert.equal(result.status, 'completed');
  assert.equal(workerOptions.env.PATH, '/usr/bin');
  assert.equal(workerOptions.env.HOME, '/tmp/messinho-home');
  assert.equal(workerOptions.env.TMPDIR, '/tmp');
  assert.equal(workerOptions.env.MESSINHO_SCRATCH_CHECKPOINT, '/local/model.pt');
  assert.equal(workerOptions.env.MESSINHO_SCRATCH_TOKENIZER, '/local/tokenizer.json');
  assert.equal(workerOptions.env.PYTHONUNBUFFERED, '1');
  assert.equal(workerOptions.env.PYTHONNOUSERSITE, '1');
  assert.equal(workerOptions.env.PYTHONDONTWRITEBYTECODE, '1');
  assert.equal(workerOptions.env.CUDA_VISIBLE_DEVICES, '');
  for (const key of [
    'DATABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'OPENAI_API_KEY',
    'TAVILY_API_KEY', 'MESSINHO_MODEL_API_KEY', 'PYTHONPATH', 'NODE_ENV'
  ]) {
    assert.equal(Object.hasOwn(workerOptions.env, key), false, key);
  }
});

test('forwards adapter-generated linguistic context v5 unchanged to the Python worker', async () => {
  const linguisticContext = buildMessinhoScratchLinguisticContext(
    'Bitte übersetze diesen Bericht ins Englische. Der Spieler ist vielleicht bereit, aber noch nicht konstant.'
  );
  let workerPayload;
  const result = await generateMessinhoScratchReply({
    messages: [{ role: 'user', content: 'Bitte übersetze diesen Bericht ins Englische.' }],
    linguisticContext,
    env: {
      MESSINHO_SCRATCH_CHECKPOINT: '/local/model.pt',
      MESSINHO_SCRATCH_TOKENIZER: '/local/tokenizer.json'
    },
    spawnImpl: fakeSpawn({ status: 'completed', content: 'The player may be ready, but is not yet consistent.' }, 0,
      payload => { workerPayload = payload; })
  });
  assert.equal(result.status, 'completed');
  assert.deepEqual(workerPayload.linguistic_context, linguisticContext);
  assert.equal(workerPayload.linguistic_context.version, 'messinho-linguistic-context-v5');
  assert.ok(Array.isArray(workerPayload.linguistic_context.semantic_concept_types));
  assert.equal(workerPayload.linguistic_context.dialogue.question_form, 'none');
  assert.equal(workerPayload.messages[0].content, 'Bitte übersetze diesen Bericht ins Englische.');
});

test('surfaces Python contract rejection without provider fallback', async () => {
  const result = await generateMessinhoScratchReply({
    messages: [{ role: 'user', content: 'Hallo' }],
    linguisticContext: { version: 'unsupported-contract' },
    env: {
      MESSINHO_SCRATCH_CHECKPOINT: '/local/model.pt',
      MESSINHO_SCRATCH_TOKENIZER: '/local/tokenizer.json'
    },
    spawnImpl: fakeSpawn({ status: 'error', error_code: 'scratch_worker_execution_failed' }, 1)
  });
  assert.equal(result.status, 'error');
  assert.equal(result.error_code, 'scratch_worker_execution_failed');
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

test('handles asynchronous stdin EPIPE without an uncaught stream error', async () => {
  let killed = 0;
  const spawnImpl = () => {
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.stdin = new PassThrough();
    child.kill = () => { killed += 1; };
    queueMicrotask(() => child.stdin.emit('error', new Error('EPIPE')));
    return child;
  };
  const result = await generateMessinhoScratchReply({
    messages: [{ role: 'user', content: 'Hallo' }],
    env: { MESSINHO_SCRATCH_CHECKPOINT: '/local/model.pt', MESSINHO_SCRATCH_TOKENIZER: '/local/tokenizer.json' },
    spawnImpl
  });
  assert.deepEqual(result, { status: 'error', error_code: 'scratch_worker_input_failed' });
  assert.equal(killed, 1);
});

test('handles asynchronous stdout stream errors and kills the worker', async () => {
  let killed = 0;
  const spawnImpl = () => {
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.stdin = new PassThrough();
    child.kill = () => { killed += 1; };
    queueMicrotask(() => child.stdout.emit('error', new Error('stdout read failed')));
    return child;
  };
  const result = await generateMessinhoScratchReply({
    messages: [{ role: 'user', content: 'Hallo' }],
    env: { MESSINHO_SCRATCH_CHECKPOINT: '/local/model.pt', MESSINHO_SCRATCH_TOKENIZER: '/local/tokenizer.json' },
    spawnImpl
  });
  assert.deepEqual(result, { status: 'error', error_code: 'scratch_worker_output_failed' });
  assert.equal(killed, 1);
});

test('terminates a worker that exceeds the bounded stdout response size', async () => {
  let killed = 0;
  const spawnImpl = () => {
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.stdin = new PassThrough();
    child.kill = () => { killed += 1; };
    child.stdin.on('finish', () => {
      queueMicrotask(() => {
        child.stdout.end(Buffer.alloc(16 * 1024 + 1, 0x61));
        child.emit('close', 0);
      });
    });
    return child;
  };
  const result = await generateMessinhoScratchReply({
    messages: [{ role: 'user', content: 'Hallo' }],
    env: { MESSINHO_SCRATCH_CHECKPOINT: '/local/model.pt', MESSINHO_SCRATCH_TOKENIZER: '/local/tokenizer.json' },
    spawnImpl
  });
  assert.deepEqual(result, { status: 'error', error_code: 'scratch_worker_output_too_large' });
  assert.equal(killed, 1);
});

test('enforces the worker timeout and terminates the child process', async () => {
  let killed = 0;
  const spawnImpl = () => {
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.stdin = new PassThrough();
    child.kill = signal => { assert.equal(signal, 'SIGKILL'); killed += 1; };
    return child;
  };
  const result = await generateMessinhoScratchReply({
    messages: [{ role: 'user', content: 'Hallo' }],
    timeoutMs: 1000,
    env: { MESSINHO_SCRATCH_CHECKPOINT: '/local/model.pt', MESSINHO_SCRATCH_TOKENIZER: '/local/tokenizer.json' },
    spawnImpl
  });
  assert.deepEqual(result, { status: 'error', error_code: 'scratch_worker_timeout' });
  assert.equal(killed, 1);
});

test('reports only local artifact presence and does not claim model weights are loaded', async () => {
  const statImpl = async () => ({ isFile: () => true, size: 1024 });
  const result = await inspectMessinhoScratchArtifacts({
    env: { MESSINHO_SCRATCH_CHECKPOINT: '/local/model.pt', MESSINHO_SCRATCH_TOKENIZER: '/local/tokenizer.json' },
    statImpl
  });
  assert.deepEqual(result, { status: 'artifacts_present', artifacts_present: true });
});
test('does not report symlinked checkpoint, tokenizer or manifest as present', async () => {
  const env = {
    MESSINHO_SCRATCH_CHECKPOINT: '/local/model.pt',
    MESSINHO_SCRATCH_TOKENIZER: '/local/tokenizer.json'
  };
  for (const linkedPath of ['/local/model.pt', '/local/tokenizer.json', '/local/model.pt.json']) {
    const result = await inspectMessinhoScratchArtifacts({
      env,
      statImpl: async path => path === linkedPath
        ? { isFile: () => false, isSymbolicLink: () => true, size: 1024 }
        : { isFile: () => true, isSymbolicLink: () => false, size: 1024 }
    });
    assert.deepEqual(result, { status: 'invalid_artifacts', artifacts_present: false }, linkedPath);
  }
});

test('does not report missing or oversized local artifacts as present', async () => {
  const missing = await inspectMessinhoScratchArtifacts({
    env: { MESSINHO_SCRATCH_CHECKPOINT: '/local/model.pt', MESSINHO_SCRATCH_TOKENIZER: '/local/tokenizer.json' },
    statImpl: async () => { throw new Error('missing'); }
  });
  assert.deepEqual(missing, { status: 'artifacts_missing', artifacts_present: false });
  const oversized = await inspectMessinhoScratchArtifacts({
    env: { MESSINHO_SCRATCH_CHECKPOINT: '/local/model.pt', MESSINHO_SCRATCH_TOKENIZER: '/local/tokenizer.json' },
    statImpl: async () => ({ isFile: () => true, size: 129 * 1024 * 1024 })
  });
  assert.deepEqual(oversized, { status: 'invalid_artifacts', artifacts_present: false });
});
