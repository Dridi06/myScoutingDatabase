import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const sourcePromise = readFile(new URL('../backend/server.js', import.meta.url), 'utf8');

function chatRoute(source) {
  const start = source.indexOf("app.post('/api/agent/chat'");
  const end = source.indexOf("app.use(express.static", start);
  assert.notEqual(start, -1, 'the authenticated MESSINHO chat route must exist');
  assert.ok(end > start, 'the chat route must have a bounded source region');
  return source.slice(start, end);
}

test('HTTP chat route authenticates and validates role before persisting a user message', async () => {
  const route = chatRoute(await sourcePromise);
  const auth = route.indexOf('db.auth.getUser(token)');
  const role = route.indexOf("!['admin','scout'].includes(profile.role)");
  const userInsert = route.indexOf("role:'user'");
  const userPersistCheck = route.indexOf('if(userMessageError||!storedUserMessage)');
  assert.ok(auth >= 0 && role > auth && userInsert > role && userPersistCheck > userInsert);
  assert.match(route, /\.eq\('owner_id',ownerId\)/);
  assert.match(route, /\.eq\('conversation_id',conversationId\)/);
});

test('HTTP chat route passes the explicit process runtime mode into router and composer', async () => {
  const route = chatRoute(await sourcePromise);
  const routerAt = route.indexOf('classifyMessinhoTurn({');
  const composerAt = route.indexOf('generateMessinhoNaturalConversationReply({');
  const revisionAt = route.indexOf('const revisedReply=await generateMessinhoNaturalConversationReply({');
  assert.ok(routerAt >= 0 && composerAt > routerAt && revisionAt > composerAt);

  const routerCall = route.slice(routerAt, route.indexOf("if(cognitiveResult.status", routerAt));
  const composerCall = route.slice(composerAt, route.indexOf('let finalReply=', composerAt));
  const revisionCall = route.slice(revisionAt, route.indexOf("if(revisedReply.status", revisionAt));
  for (const call of [routerCall, composerCall, revisionCall]) {
    assert.match(call, /env:process\.env/);
  }
  assert.doesNotMatch(route, /MESSINHO_MODEL_API_KEY|MESSINHO_MODEL_BASE_URL|OPENAI_API_KEY/);
});

test('ordinary conversation intent returns through local composer and answer guard before feature dispatch', async () => {
  const route = chatRoute(await sourcePromise);
  const conversationAt = route.indexOf("if(cognitive.intent==='conversation')");
  const nextIntentAt = route.indexOf("if(cognitive.intent==='engineering'&&profile.role!=='admin')", conversationAt);
  assert.ok(conversationAt >= 0 && nextIntentAt > conversationAt);
  const conversationBranch = route.slice(conversationAt, nextIntentAt);
  assert.match(conversationBranch, /generateMessinhoNaturalConversationReply/);
  assert.match(conversationBranch, /guardMessinhoConversationReply/);
  assert.match(conversationBranch, /return respond\(/);
  assert.doesNotMatch(conversationBranch, /requestMessinhoModelCompletion|fetch\(/);
});

test('HTTP chat response persists assistant linkage and returns the event timestamps', async () => {
  const route = chatRoute(await sourcePromise);
  assert.match(route, /role:'assistant',content:safeAssistant\.text/);
  assert.match(route, /input_message_id:storedUserMessage\.id/);
  assert.match(route, /server_received_at:serverReceivedAt/);
  assert.match(route, /processing_started_at:processingStartedAt/);
  assert.match(route, /output_generated_at:outputGeneratedAt/);
  assert.match(route, /output_persisted_at:storedAssistantMessage\?\.created_at\|\|null/);
  assert.match(route, /return res\.json\(\{\.\.\.payload,conversation_id:conversationId/);
});

test('ASI research, player follow-ups and diagnostics do not use hosted model runtime', async () => {
  const source = await sourcePromise;
  assert.match(source, /generateMessinhoScratchReply/);
  assert.match(source, /inspectMessinhoScratchArtifacts/);
  assert.doesNotMatch(source, /resolveMessinhoModelConfig|requestMessinhoModelCompletion/);
});

test('all local scratch prompts use the shared sensitive-history filter', async () => {
  const route = chatRoute(await sourcePromise);
  const uses = route.match(/buildMessinhoSafeDialogueHistory\(history,\{limit:10\}\)/g) || [];
  assert.equal(uses.length, 2);
  assert.doesNotMatch(route, /history\.slice\(-10\)\.map\(item=>\(\{role:item\.role,content:item\.text\}\)\)/);
});

test('read-only runtime learning path is routed before ordinary conversation', async () => {
  const route = chatRoute(await sourcePromise);
  const learningAt = route.indexOf('parseMessinhoRuntimeLearningPathRequest');
  const conversationAt = route.indexOf("if(cognitive.intent==='conversation')");
  const routerUnavailableAt = route.indexOf("if(cognitiveResult.status!=='completed'");
  assert.ok(learningAt >= 0 && routerUnavailableAt > learningAt);
  assert.ok(conversationAt > learningAt);
  const branch = route.slice(learningAt, conversationAt);
  assert.match(branch, /buildMessinhoRuntimeLearningPath/);
  assert.match(branch, /read_only_runtime_curriculum/);
  assert.match(branch, /model_weights_changed:false/);
  assert.doesNotMatch(branch, /requestMessinhoModelCompletion|fetch\(/);
});


test('high-confidence corrected German text is re-analyzed and the same interpreted text feeds lexical retrieval', async () => {
  const route = chatRoute(await sourcePromise);
  assert.match(route, /correctionApplied\?buildMessinhoLinguisticContext\(interpretedMessage,safeContextHistory\):baseLinguisticContext/);
  assert.match(route, /findMessinhoLanguageKnowledge\(db,interpretedMessage,safeContextHistory\)/);
  assert.ok(route.indexOf('const interpretedMessage=') < route.indexOf('const linguisticContext='));
  assert.ok(route.indexOf('const linguisticContext=') < route.indexOf('findMessinhoLanguageKnowledge'));
});


test('admin chat response exposes only the privacy-minimized language understanding trace', async () => {
  const source = await sourcePromise;
  const route = chatRoute(source);
  assert.match(source, /buildMessinhoLanguageUnderstandingTrace/);
  assert.match(route, /languageUnderstandingTrace=buildMessinhoLanguageUnderstandingTrace/);
  assert.match(route, /profile\.role==='admin'&&languageUnderstandingTrace\?\{language_understanding_trace:languageUnderstandingTrace\}:\{\}/);
  assert.doesNotMatch(route, /language_understanding_trace:languageUnderstandingTrace[^\n]*profile\.role==='scout'/);
});

test('natural conversation reaches the guarded language dispatcher before deterministic fallback handlers', async () => {
  const route = chatRoute(await sourcePromise);
  const cognitiveRouterAt = route.indexOf('const cognitiveResult=await classifyMessinhoTurn');
  const unavailableAt = route.indexOf("if(cognitiveResult.status!=='completed'", cognitiveRouterAt);
  const localModelAt = route.indexOf('const localReply=await generateMessinhoLanguageReply', unavailableAt);
  const socialFallbackAt = route.indexOf('const socialReply=getMessinhoSocialReply', unavailableAt);
  const followUpFallbackAt = route.indexOf('const deterministicFollowUp=resolveMessinhoDeterministicFollowUp', unavailableAt);
  const curatedKnowledgeFallbackAt = route.indexOf('const coreFallback=', unavailableAt);
  assert.ok(cognitiveRouterAt >= 0);
  assert.ok(unavailableAt > cognitiveRouterAt);
  assert.ok(localModelAt > unavailableAt);
  assert.ok(socialFallbackAt > localModelAt);
  assert.ok(followUpFallbackAt > socialFallbackAt);
  assert.ok(curatedKnowledgeFallbackAt > followUpFallbackAt);
  assert.equal(route.indexOf('const socialReply=getMessinhoSocialReply'), socialFallbackAt);
  assert.equal(route.indexOf('const deterministicFollowUp=resolveMessinhoDeterministicFollowUp'), followUpFallbackAt);
});
