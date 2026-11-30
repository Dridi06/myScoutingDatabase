/**
 * Local-only bridge from the Node backend to the project-owned Python scratch model.
 * It fails closed unless an explicit, integrity-checked checkpoint and tokenizer exist.
 */
import { spawn as nodeSpawn } from 'node:child_process';
import { lstat as nodeLstat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const MESSINHO_SCRATCH_BRIDGE_VERSION = '0.1.0';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WORKER = path.join(ROOT, 'messinho-model', 'inference', 'messinho_scratch_worker.py');
const MAX_INPUT_BYTES = 48 * 1024;
const MAX_OUTPUT_BYTES = 16 * 1024;
const MAX_TURNS = 12;

function resolveArtifactPath(value) {
  const expanded = value.startsWith('~/') ? path.join(homedir(), value.slice(2)) : value;
  return path.isAbsolute(expanded) ? expanded : path.resolve(ROOT, expanded);
}

/** Presence only; integrity and model configuration are verified by the worker on inference. */
export async function inspectMessinhoScratchArtifacts({ env = process.env, statImpl = nodeLstat } = {}) {
  const checkpoint = boundedText(env.MESSINHO_SCRATCH_CHECKPOINT, 1000).trim();
  const tokenizer = boundedText(env.MESSINHO_SCRATCH_TOKENIZER, 1000).trim();
  if (!checkpoint || !tokenizer) return { status: 'not_configured', artifacts_present: false };
  const checkpointPath = resolveArtifactPath(checkpoint);
  const tokenizerPath = resolveArtifactPath(tokenizer);
  try {
    const [checkpointStat, tokenizerStat, manifestStat] = await Promise.all([
      statImpl(checkpointPath), statImpl(tokenizerPath), statImpl(checkpointPath + '.json')
    ]);
    const valid = checkpointStat.isFile() && tokenizerStat.isFile() && manifestStat.isFile()
      && checkpointStat.size > 0 && checkpointStat.size <= 128 * 1024 * 1024
      && tokenizerStat.size > 0 && tokenizerStat.size <= 8 * 1024 * 1024
      && manifestStat.size > 0 && manifestStat.size <= 128 * 1024;
    return { status: valid ? 'artifacts_present' : 'invalid_artifacts', artifacts_present: valid };
  } catch {
    return { status: 'artifacts_missing', artifacts_present: false };
  }
}

function buildScratchWorkerEnvironment(env, checkpoint, tokenizer) {
  // The model worker needs paths, locale and CPU-thread settings only. Do not
  // inherit database credentials, provider keys, session secrets or app config.
  const allowedKeys = [
    'PATH', 'HOME', 'TMPDIR', 'LANG', 'LC_ALL', 'VIRTUAL_ENV',
    'SYSTEMROOT', 'WINDIR', 'PATHEXT', 'COMSPEC',
    'OMP_NUM_THREADS', 'MKL_NUM_THREADS', 'OPENBLAS_NUM_THREADS'
  ];
  const clean = {};
  for (const key of allowedKeys) {
    if (typeof env[key] === 'string' && env[key].length <= 4096) clean[key] = env[key];
  }
  if (!clean.PATH && typeof process.env.PATH === 'string') clean.PATH = process.env.PATH;
  if (!clean.HOME) clean.HOME = homedir();
  clean.MESSINHO_SCRATCH_CHECKPOINT = checkpoint;
  clean.MESSINHO_SCRATCH_TOKENIZER = tokenizer;
  clean.PYTHONUNBUFFERED = '1';
  clean.PYTHONNOUSERSITE = '1';
  clean.PYTHONDONTWRITEBYTECODE = '1';
  clean.CUDA_VISIBLE_DEVICES = '';
  return clean;
}

function boundedText(value, max = 4000) {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

function validateMessages(messages) {
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > MAX_TURNS) {
    throw new TypeError('messages must contain between one and twelve turns');
  }
  const clean = messages.map(message => {
    if (!message || !['system', 'user', 'assistant'].includes(message.role)) {
      throw new TypeError('unsupported message role');
    }
    const content = boundedText(message.content, 6000);
    if (!content.trim()) throw new TypeError('message content is empty');
    return { role: message.role, content };
  });
  if (!clean.some(message => message.role === 'user')) {
    throw new TypeError('at least one user message is required');
  }
  return clean;
}

/**
 * Calls one isolated local Python worker per request. No URL, provider, or
 * network transport is accepted. A missing model returns unavailable.
 */
export async function generateMessinhoScratchReply({
  messages,
  linguisticContext = null,
  maxNewTokens = 96,
  timeoutMs = 20000,
  pythonExecutable = process.env.MESSINHO_PYTHON_EXECUTABLE || 'python3',
  env = process.env,
  spawnImpl = nodeSpawn
} = {}) {
  const checkpoint = boundedText(env.MESSINHO_SCRATCH_CHECKPOINT, 1000);
  const tokenizer = boundedText(env.MESSINHO_SCRATCH_TOKENIZER, 1000);
  if (!checkpoint || !tokenizer) {
    return { status: 'unavailable', error_code: 'scratch_model_artifacts_not_configured' };
  }
  if (typeof pythonExecutable !== 'string' || !pythonExecutable.trim()) {
    return { status: 'unavailable', error_code: 'scratch_python_runtime_not_configured' };
  }

  let cleanMessages;
  try {
    cleanMessages = validateMessages(messages);
  } catch (error) {
    return { status: 'invalid_request', error_code: 'invalid_chat_messages' };
  }

  const payload = {
    messages: cleanMessages,
    linguistic_context: linguisticContext,
    max_new_tokens: Math.max(1, Math.min(256, Math.floor(Number(maxNewTokens) || 96)))
  };
  const input = JSON.stringify(payload);
  if (Buffer.byteLength(input, 'utf8') > MAX_INPUT_BYTES) {
    return { status: 'invalid_request', error_code: 'scratch_request_too_large' };
  }

  return new Promise(resolve => {
    let child;
    try {
      child = spawnImpl(pythonExecutable, ['-u', WORKER], {
        cwd: ROOT,
        env: buildScratchWorkerEnvironment(env, checkpoint, tokenizer),
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true
      });
    } catch {
      resolve({ status: 'unavailable', error_code: 'scratch_worker_start_failed' });
      return;
    }

    let stdout = '';
    let stderr = '';
    let settled = false;
    const finish = result => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      finish({ status: 'error', error_code: 'scratch_worker_timeout' });
    }, Math.max(1000, Math.min(60000, Number(timeoutMs) || 20000)));

    child.stdout?.on('data', chunk => {
      stdout += chunk.toString('utf8');
      if (Buffer.byteLength(stdout, 'utf8') > MAX_OUTPUT_BYTES) {
        child.kill('SIGKILL');
        finish({ status: 'error', error_code: 'scratch_worker_output_too_large' });
      }
    });
    child.stderr?.on('data', chunk => {
      stderr = (stderr + chunk.toString('utf8')).slice(-2000);
    });
    // Child-process streams can fail asynchronously (for example EPIPE when
    // Python exits before consuming stdin). Handle every stream error so it
    // cannot become an uncaught EventEmitter error in the Node server.
    const failWorker = errorCode => {
      if (settled) return;
      try { child.kill('SIGKILL'); } catch {}
      finish({ status: 'error', error_code: errorCode });
    };
    child.stdin?.on('error', () => failWorker('scratch_worker_input_failed'));
    child.stdout?.on('error', () => failWorker('scratch_worker_output_failed'));
    child.stderr?.on('error', () => {});
    child.on('error', () => finish({ status: 'unavailable', error_code: 'scratch_worker_start_failed' }));
    child.on('close', code => {
      if (settled) return;
      let result;
      try {
        result = JSON.parse(stdout.trim());
      } catch {
        finish({ status: 'error', error_code: code === 0 ? 'scratch_worker_invalid_response' : 'scratch_worker_failed' });
        return;
      }
      if (!result || typeof result !== 'object') {
        finish({ status: 'error', error_code: code === 0 ? 'scratch_worker_invalid_response' : 'scratch_worker_failed' });
        return;
      }
      // Preserve the worker's bounded machine-readable failure code even when
      // Python exits non-zero; never expose stderr or traceback to the caller.
      if (result.status === 'error') {
        finish({ status: 'error',
          error_code: boundedText(result.error_code, 100) || 'scratch_worker_failed' });
        return;
      }
      if (code !== 0) {
        finish({ status: 'error', error_code: 'scratch_worker_failed' });
        return;
      }
      if (result.status !== 'completed' || typeof result.content !== 'string') {
        finish({ status: result.status === 'unavailable' ? 'unavailable' : 'error',
          error_code: boundedText(result.error_code, 100) || 'scratch_worker_failed' });
        return;
      }
      finish({ status: 'completed', content: result.content.slice(0, 5000),
        model: 'messinho-scratch', runtime: 'local-python' });
    });
    try {
      child.stdin.end(input);
    } catch {
      child.kill('SIGKILL');
      finish({ status: 'error', error_code: 'scratch_worker_input_failed' });
    }
  });
}
