import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [server, natural, cognitive] = await Promise.all([
  readFile(new URL('../backend/server.js', import.meta.url), 'utf8'),
  readFile(new URL('../backend/messinho-natural-conversation.js', import.meta.url), 'utf8'),
  readFile(new URL('../backend/messinho-conversational-intelligence.js', import.meta.url), 'utf8')
]);

test('specialist ASI and player follow-up requests use only the local MESSINHO scratch runtime', () => {
  assert.doesNotMatch(server, /requestMessinhoModelCompletion|resolveMessinhoModelConfig/);
  assert.match(server, /generateMessinhoScratchReply/);
  assert.match(server, /local_model_artifacts_unavailable/);
  assert.match(server, /analysis:'messinho-scratch'/);
});

test('natural conversation and cognitive routing use bounded local scratch generation', () => {
  assert.match(natural, /maxNewTokens:\s*256,\s*timeoutMs,\s*env/);
  assert.match(cognitive, /maxNewTokens:256,timeoutMs,env/);
  assert.doesNotMatch(natural, /requestMessinhoModelCompletion|resolveMessinhoModelConfig/);
  assert.doesNotMatch(cognitive, /requestMessinhoModelCompletion|resolveMessinhoModelConfig/);
});
