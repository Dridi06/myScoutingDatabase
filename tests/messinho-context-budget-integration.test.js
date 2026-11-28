import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [server, natural, cognitive] = await Promise.all([
  readFile(new URL('../backend/server.js', import.meta.url), 'utf8'),
  readFile(new URL('../backend/messinho-natural-conversation.js', import.meta.url), 'utf8'),
  readFile(new URL('../backend/messinho-conversational-intelligence.js', import.meta.url), 'utf8')
]);

test('every server-side model request receives explicit completion and context-window budgets', () => {
  const calls = server.match(/requestMessinhoModelCompletion\(\{/g) || [];
  assert.equal(calls.length, 4);
  assert.match(server, /maxTokens:researchModel\.maxCompletionTokens,maxTokensLimit:researchModel\.maxCompletionTokens,contextWindowTokens:researchModel\.contextWindowTokens/g);
  assert.match(server, /maxTokens:followUpModel\.maxCompletionTokens,maxTokensLimit:followUpModel\.maxCompletionTokens,contextWindowTokens:followUpModel\.contextWindowTokens/);
  assert.match(server, /maxTokens:conversationModel\.maxCompletionTokens,maxTokensLimit:conversationModel\.maxCompletionTokens,contextWindowTokens:conversationModel\.contextWindowTokens/);
});

test('natural conversation and cognitive routing both use the configured context window', () => {
  assert.match(natural, /contextWindowTokens: config\.contextWindowTokens/);
  assert.match(cognitive, /contextWindowTokens:config\.contextWindowTokens/);
});
