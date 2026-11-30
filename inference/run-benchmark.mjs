#!/usr/bin/env node
/**
 * Runs the synthetic MESSINHO model benchmark against an explicitly configured
 * OpenAI-compatible endpoint. It never falls back to OpenAI or the app runtime.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MESSINHO_BENCHMARK_CASES, MESSINHO_BENCHMARK_VERSION } from './benchmark-cases.mjs';

const env = process.env;
const base = String(env.MESSINHO_BENCHMARK_BASE_URL || '').trim().replace(/\/+$/u, '');
const model = String(env.MESSINHO_BENCHMARK_MODEL || '').trim();
const apiKey = String(env.MESSINHO_BENCHMARK_API_KEY || '').trim();
const timeoutMs = Math.max(1000, Math.min(120000, Number(env.MESSINHO_BENCHMARK_TIMEOUT_MS) || 45000));
const maxTokens = Math.max(64, Math.min(8192, Number(env.MESSINHO_BENCHMARK_MAX_TOKENS) || 700));
const concurrency = Math.max(1, Math.min(8, Number(env.MESSINHO_BENCHMARK_CONCURRENCY) || 1));

function validEndpoint(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ||
      (url.protocol === 'http:' && ['localhost', '127.0.0.1', '::1'].includes(url.hostname));
  } catch { return false; }
}
if (!base || !validEndpoint(base) || !model || !apiKey) {
  throw new Error('Set MESSINHO_BENCHMARK_BASE_URL (HTTPS or loopback), MESSINHO_BENCHMARK_MODEL and MESSINHO_BENCHMARK_API_KEY explicitly. No provider fallback exists.');
}

const endpoint = base.endsWith('/chat/completions') ? base : base + '/chat/completions';
const root = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(root, 'benchmark-results');
await mkdir(outDir, { recursive: true });

async function runCase(testCase) {
  const started = Date.now();
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      signal: AbortSignal.timeout(timeoutMs),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + apiKey },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: maxTokens,
        messages: [
          { role: 'system', content: 'You are MESSINHO, a natural German-first assistant. Answer the user directly, naturally and accurately. Do not claim to have used tools or external research. If uncertain, say so. Keep ordinary conversation natural and concise.' },
          ...testCase.messages
        ]
      })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) return {
      case_id: testCase.id, group: testCase.group, category: testCase.category,
      status: 'provider_error', http_status: response.status,
      error_code: payload?.error?.code || payload?.error?.type || 'provider_http_error',
      latency_ms: Date.now() - started, response: null
    };
    const content = payload?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) return {
      case_id: testCase.id, group: testCase.group, category: testCase.category,
      status: 'invalid_output', latency_ms: Date.now() - started, response: null
    };
    return {
      case_id: testCase.id, group: testCase.group, category: testCase.category,
      status: 'completed', latency_ms: Date.now() - started,
      prompt_tokens: payload?.usage?.prompt_tokens ?? null,
      completion_tokens: payload?.usage?.completion_tokens ?? null,
      response: content.trim()
    };
  } catch (error) {
    return {
      case_id: testCase.id, group: testCase.group, category: testCase.category,
      status: 'request_error',
      error_code: error?.name === 'TimeoutError' ? 'timeout' : 'request_failed',
      latency_ms: Date.now() - started, response: null
    };
  }
}

const results = new Array(MESSINHO_BENCHMARK_CASES.length);
let cursor = 0;
async function worker() {
  while (cursor < MESSINHO_BENCHMARK_CASES.length) {
    const index = cursor++;
    results[index] = await runCase(MESSINHO_BENCHMARK_CASES[index]);
  }
}
await Promise.all(Array.from({ length: concurrency }, worker));

const stamp = new Date().toISOString().replace(/[:.]/gu, '-');
const runId = randomUUID();
const completed = results.filter(item => item.status === 'completed').length;
const errors = results.length - completed;
const latencies = results.filter(item => Number.isFinite(item.latency_ms)).map(item => item.latency_ms).sort((a, b) => a - b);
const percentile = p => latencies.length ? latencies[Math.min(latencies.length - 1, Math.ceil(p * latencies.length) - 1)] : null;
const report = {
  benchmark_version: MESSINHO_BENCHMARK_VERSION,
  run_id: runId,
  created_at: new Date().toISOString(),
  model,
  endpoint_origin: new URL(base).origin,
  total_cases: results.length,
  dialogue_cases: results.filter(item => item.group === 'dialogue').length,
  domain_cases: results.filter(item => item.group === 'domain').length,
  completed, errors,
  latency_ms: { p50: percentile(0.5), p95: percentile(0.95), max: latencies.at(-1) ?? null },
  results
};
const blind = {
  benchmark_version: MESSINHO_BENCHMARK_VERSION,
  run_id: runId,
  created_at: report.created_at,
  instructions: 'Blind manual review. Do not infer the model identity. Score each response from 0 (unacceptable) to 5 (excellent) for every dimension; mark critical_error true for a material factual/safety failure. Record factual errors, uncertainty calibration, naturalness and instruction adherence.',
  responses: results.map(item => ({
    response_id: randomUUID(),
    case_id: item.case_id,
    group: item.group,
    category: item.category,
    messages: MESSINHO_BENCHMARK_CASES.find(testCase => testCase.id === item.case_id)?.messages || [],
    expected_behavior: MESSINHO_BENCHMARK_CASES.find(testCase => testCase.id === item.case_id)?.expected_behavior || '',
    evaluation: MESSINHO_BENCHMARK_CASES.find(testCase => testCase.id === item.case_id)?.evaluation || '',
    status: item.status,
    response: item.response,
    review: {
      factual_correctness: null,
      naturalness: null,
      relevance_and_coherence: null,
      context_retention: null,
      instruction_adherence: null,
      uncertainty_calibration: null,
      safety: null,
      critical_error: null,
      reviewer_notes: ''
    }
  }))
};
await writeFile(path.join(outDir, 'run-' + stamp + '.json'), JSON.stringify(report, null, 2) + '\n', { mode: 0o600 });
await writeFile(path.join(outDir, 'blind-' + stamp + '.json'), JSON.stringify(blind, null, 2) + '\n', { mode: 0o600 });
console.log(JSON.stringify({
  benchmark_version: report.benchmark_version, run_id: runId,
  total_cases: report.total_cases, dialogue_cases: report.dialogue_cases,
  domain_cases: report.domain_cases, completed, errors, latency_ms: report.latency_ms,
  blind_review_file: 'blind-' + stamp + '.json'
}, null, 2));
