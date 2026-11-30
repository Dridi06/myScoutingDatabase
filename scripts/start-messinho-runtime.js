import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { access, readFile, stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const EXPECTED_MODEL_SHA256 = 'a8b50de00b780c0f3c16f07cb041a1ecd678b6e22fd8cde91e57fe4b5031523b';
const MINIMUM_MODEL_BYTES = 1_200_000_000;
const MAXIMUM_MODEL_BYTES = 1_500_000_000;
const MINIMUM_AVAILABLE_MEMORY_BYTES = 3 * 1024 * 1024 * 1024;

function boundedInteger(value, fallback, minimum, maximum) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? Math.max(minimum, Math.min(maximum, parsed)) : fallback;
}

async function cgroupAvailableMemoryBytes() {
  const candidates = [
    ['/sys/fs/cgroup/memory.max', '/sys/fs/cgroup/memory.current'],
    ['/sys/fs/cgroup/memory/memory.limit_in_bytes', '/sys/fs/cgroup/memory/memory.usage_in_bytes']
  ];
  for (const [limitPath, usagePath] of candidates) {
    try {
      const [limitText, usageText] = await Promise.all([readFile(limitPath, 'utf8'), readFile(usagePath, 'utf8')]);
      const limitValue = limitText.trim();
      const usageValue = usageText.trim();
      if (!/^\d+$/u.test(limitValue) || !/^\d+$/u.test(usageValue)) continue;
      const limit = BigInt(limitValue);
      const usage = BigInt(usageValue);
      if (limit >= (1n << 60n)) continue;
      return Number(limit > usage ? limit - usage : 0n);
    } catch {
      // Try the other cgroup layout.
    }
  }
  return null;
}

async function sha256File(path) {
  const hash = createHash('sha256');
  await new Promise((resolvePromise, rejectPromise) => {
    const stream = createReadStream(path);
    stream.on('data', chunk => hash.update(chunk));
    stream.on('error', rejectPromise);
    stream.on('end', resolvePromise);
  });
  return hash.digest('hex');
}

async function waitForLocalModel(port, child, timeoutMs = 120000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null) return false;
    try {
      const response = await fetch('http://127.0.0.1:' + port + '/health', { signal: AbortSignal.timeout(2000) });
      if (response.ok) return true;
    } catch {
      // The local model is still loading.
    }
    await delay(1000);
  }
  return false;
}

async function startBackend(modelProcess = null) {
  const backend = spawn(process.execPath, ['backend/server.js'], {
    cwd: ROOT,
    env: process.env,
    stdio: 'inherit'
  });
  let shuttingDown = false;
  const shutdown = signal => {
    if (shuttingDown) return;
    shuttingDown = true;
    if (backend.exitCode === null) backend.kill(signal);
    if (modelProcess && modelProcess.exitCode === null) modelProcess.kill(signal);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  backend.on('error', error => {
    process.stderr.write('MESSINHO backend start failed: ' + error.message + '\n');
    shutdown('SIGTERM');
    process.exitCode = 1;
  });
  backend.on('exit', (code, signal) => {
    if (modelProcess && modelProcess.exitCode === null) modelProcess.kill('SIGTERM');
    process.exitCode = signal ? 1 : (code ?? 0);
  });
}

async function main() {
  if (String(process.env.MESSINHO_LANGUAGE_MODEL || 'messinho-scratch').trim().toLowerCase() !== 'qwen3.5') {
    await startBackend();
    return;
  }

  const modelValue = String(process.env.MESSINHO_QWEN35_MODEL_PATH || '').trim();
  const executableValue = String(process.env.MESSINHO_QWEN35_SERVER_EXECUTABLE || '.runtime/llama-server').trim();
  const modelPath = modelValue ? resolve(ROOT, modelValue) : '';
  const executablePath = resolve(ROOT, executableValue);
  const port = boundedInteger(process.env.MESSINHO_QWEN35_PORT, 8011, 1024, 65535);
  const context = boundedInteger(process.env.MESSINHO_QWEN35_CONTEXT_TOKENS, 8192, 2048, 16384);
  const threads = boundedInteger(process.env.MESSINHO_QWEN35_THREADS, 2, 1, 4);
  const modelName = String(process.env.MESSINHO_QWEN35_MODEL_NAME || 'Qwen3.5-2B-Q4_K_M').trim();

  if (!modelPath) {
    process.stderr.write('MESSINHO Qwen selected but MESSINHO_QWEN35_MODEL_PATH is empty; model remains unavailable.\n');
    await startBackend();
    return;
  }

  let modelInfo;
  try {
    modelInfo = await stat(modelPath);
    await access(executablePath);
  } catch {
    process.stderr.write('MESSINHO Qwen CPU runtime skipped: local model file or llama-server binary is missing.\n');
    await startBackend();
    return;
  }

  if (!modelInfo.isFile() || modelInfo.size < MINIMUM_MODEL_BYTES || modelInfo.size > MAXIMUM_MODEL_BYTES) {
    process.stderr.write('MESSINHO Qwen CPU runtime skipped: model file size is outside the pinned Q4_K_M artifact bounds.\n');
    await startBackend();
    return;
  }

  const availableMemory = await cgroupAvailableMemoryBytes();
  if (availableMemory === null || availableMemory < MINIMUM_AVAILABLE_MEMORY_BYTES) {
    process.stderr.write('MESSINHO Qwen CPU runtime skipped: at least 3 GiB of available cgroup memory could not be established.\n');
    await startBackend();
    return;
  }

  const actualHash = await sha256File(modelPath);
  if (actualHash !== EXPECTED_MODEL_SHA256) {
    process.stderr.write('MESSINHO Qwen CPU runtime skipped: model SHA-256 does not match the approved Q4_K_M artifact.\n');
    await startBackend();
    return;
  }

  const modelProcess = spawn(executablePath, [
    '--model', modelPath,
    '--alias', modelName,
    '--host', '127.0.0.1',
    '--port', String(port),
    '--ctx-size', String(context),
    '--threads', String(threads),
    '--n-gpu-layers', '0',
    '--parallel', '1',
    '--jinja'
  ], {
    cwd: ROOT,
    env: {
      PATH: process.env.PATH || '/usr/bin:/bin',
      HOME: process.env.HOME || '/tmp',
      TMPDIR: process.env.TMPDIR || '/tmp',
      OMP_NUM_THREADS: String(threads),
      ...(process.env.LD_LIBRARY_PATH ? { LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH } : {})
    },
    stdio: 'inherit'
  });

  modelProcess.on('error', error => {
    process.stderr.write('MESSINHO Qwen server failed to start: ' + error.message + '\n');
  });
  const ready = await waitForLocalModel(port, modelProcess);
  if (!ready) {
    process.stderr.write('MESSINHO Qwen CPU runtime did not become healthy; chat will fail closed without provider fallback.\n');
    if (modelProcess.exitCode === null) modelProcess.kill('SIGTERM');
    await startBackend();
    return;
  }

  process.stdout.write('MESSINHO Qwen CPU runtime ready: ' + modelName + ' on loopback port ' + port + '.\n');
  await startBackend(modelProcess);
}

main().catch(error => {
  process.stderr.write('MESSINHO runtime launcher failed safely: ' + (error?.message || 'unknown error') + '\n');
  process.exitCode = 1;
});
