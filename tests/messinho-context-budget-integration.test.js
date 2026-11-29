import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [server, natural, cognitive] = await Promise.all([
  readFile(new URL('../backend/server.js', import.meta.url), 'utf8'),
  readFile(new URL('../backend/messinho-natural-conversation.js', import.meta.url), 'utf8'),
  readFile(new URL('../backend/messinho-conversational-intelligence.js', import.meta.url), 'utf8')
]);

test('remaining specialist server-side model requests receive explicit completion and context-window budgets', () => {
  const calls = server.match(/requestMessinhoModelCompletion\(\{/g) || [];
  assert.equal(calls.length, 3);
  assert.match(server, /maxTokens:researchModel\.maxCompletionTokens,maxTokensLimit:researchModel\.maxCompletionTokens,contextWindowTokens:researchModel\.contextWindowTokens/g);
  assert.match(server, /maxTokens:followUpModel\.maxCompletionTokens,maxTokensLimit:followUpModel\.maxCompletionTokens,contextWindowTokens:followUpModel\.contextWindowTokens/);
  assert.doesNotMatch(server, /conversationModel\.maxCompletionTokens/, 'ordinary chat must not depend on a hosted completion budget');
});

test('natural conversation and cognitive routing use bounded local scratch generation', () => {
  assert.match(natural, /maxNewTokens:256,timeoutMs,env/);
  assert.match(cognitive, /maxNewTokens:256,timeoutMs,env/);
  assert.doesNotMatch(natural, /requestMessinhoModelCompletion|resolveMessinhoModelConfig/);
  assert.doesNotMatch(cognitive, /requestMessinhoModelCompletion|resolveMessinhoModelConfig/);
});
