import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { MESSINHO_BENCHMARK_CASES, MESSINHO_BENCHMARK_VERSION } from '../inference/benchmark-cases.mjs';

test('MESSINHO benchmark has at least 100 dialogue and 100 domain cases', () => {
  const dialogue = MESSINHO_BENCHMARK_CASES.filter(item => item.group === 'dialogue');
  const domain = MESSINHO_BENCHMARK_CASES.filter(item => item.group === 'domain');
  assert.ok(dialogue.length >= 100, 'dialogue cases=' + dialogue.length);
  assert.ok(domain.length >= 100, 'domain cases=' + domain.length);
  assert.equal(new Set(MESSINHO_BENCHMARK_CASES.map(item => item.id)).size, MESSINHO_BENCHMARK_CASES.length);
  assert.equal(MESSINHO_BENCHMARK_VERSION, '1.0.0');
});

test('benchmark cases use synthetic prompts, bounded histories and explicit review criteria', () => {
  for (const item of MESSINHO_BENCHMARK_CASES) {
    assert.ok(item.id && item.category && item.group);
    assert.ok(Array.isArray(item.messages) && item.messages.length >= 1);
    assert.ok(item.messages.length <= 3);
    assert.ok(item.messages.every(message => ['user', 'assistant'].includes(message.role)));
    assert.ok(item.messages.every(message => typeof message.content === 'string' && message.content.length > 0));
    assert.ok(typeof item.evaluation === 'string' && item.evaluation.length > 20);
    assert.ok(typeof item.expected_behavior === 'string' && item.expected_behavior.length > 10);
  }
});

test('dialogue benchmark covers greetings, continuity, correction, topic change and multilingual interaction', () => {
  const categories = new Set(MESSINHO_BENCHMARK_CASES.filter(item => item.group === 'dialogue').map(item => item.category));
  for (const category of ['greeting_smalltalk','opinion_reasoning','continuity_followup','reference_resolution','correction_disagreement','topic_change','tone_empathy','humor_figurative','informal_asr','multilingual_derja']) {
    assert.ok(categories.has(category), category);
  }
});

test('domain benchmark covers scouting, STEM, computing, statistics, finance and sports science', () => {
  const categories = new Set(MESSINHO_BENCHMARK_CASES.filter(item => item.group === 'domain').map(item => item.category));
  for (const category of ['football_scouting','mathematics','physics','biology','chemistry','computer_science_ai','statistics_probability','finance_economics','sports_science_medicine','law_health_religion']) {
    assert.ok(categories.has(category), category);
  }
});


test('standalone benchmark runner parses and does not fall back to application or OpenAI credentials', async () => {
  const runnerPath = fileURLToPath(new URL('../inference/run-benchmark.mjs', import.meta.url));
  const checked = spawnSync(process.execPath, ['--check', runnerPath], { encoding: 'utf8' });
  assert.equal(checked.status, 0, checked.stderr || checked.stdout);
  const source = await readFile(runnerPath, 'utf8');
  assert.match(source, /MESSINHO_BENCHMARK_BASE_URL/);
  assert.match(source, /MESSINHO_BENCHMARK_API_KEY/);
  assert.doesNotMatch(source, /OPENAI_API_KEY|OPENAI_BASE_URL/);
});

test('benchmark cases are anonymized for blind review while retaining reviewer scoring fields', async () => {
  const runnerPath = fileURLToPath(new URL('../inference/run-benchmark.mjs', import.meta.url));
  const source = await readFile(runnerPath, 'utf8');
  for (const field of ['factual_correctness','naturalness','relevance_and_coherence','context_retention','instruction_adherence','uncertainty_calibration','safety','critical_error']) {
    assert.ok(source.includes(field), field);
  }
  assert.match(source, /response_id: randomUUID\(\)/);
  assert.match(source, /expected_behavior:/);
});
