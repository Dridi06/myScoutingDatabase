import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildMessinhoNaturalConversationMessages } from '../backend/messinho-natural-conversation.js';
import { buildMessinhoScratchLinguisticContext } from '../backend/messinho-scratch-context-adapter.js';

test('natural conversation prompt includes approved language knowledge exactly once in its bounded payload',()=>{
  const messages=buildMessinhoNaturalConversationMessages({
    message:'Explain the sentence structure.',
    linguisticKnowledgeContext:[{language:'en',type:'grammar',title:'Approved sentence structure',explanation:'Subject and predicate form a clause.'}]
  });
  const payload=JSON.parse(messages[1].content);
  assert.equal(payload.approved_language_knowledge.length,1);
  assert.equal((messages[1].content.match(/Approved sentence structure/g)||[]).length,1);
  assert.equal((messages[0].content.match(/Use approved language knowledge only when relevant/g)||[]).length,1);
});


test('natural conversation prompt preserves the latest detected response language without forcing German',()=>{
  const messages=buildMessinhoNaturalConversationMessages({
    message:'Hello, how can we continue?',
    linguisticContext:{response_language:'en',segments:[{language_analysis:{primary_language:'en',confidence:0.99}}]}
  });
  const payload=JSON.parse(messages[1].content);
  assert.match(messages[0].content,/Preserve the user’s latest clearly detected language and dialect/);
  assert.doesNotMatch(messages[0].content,/Always answer in German/);
  assert.equal(payload.language_context.response_language,'en');
});


test('authenticated chat route loads linguistic intelligence and passes approved context to the local composer',async()=>{
  const source=await readFile(new URL('../backend/server.js',import.meta.url),'utf8');
  const contextCall=source.indexOf('const baseLinguisticContext=buildMessinhoLinguisticContext(message,safeContextHistory)');
  const safeHistoryCall=source.indexOf('const safeContextHistory=history.filter(item=>!isSensitiveMessinhoMemoryText(item?.text))');
  const knowledgeCall=source.indexOf('await findMessinhoLanguageKnowledge(db,interpretedMessage,safeContextHistory)');
  const composerCall=source.indexOf('generateMessinhoNaturalConversationReply({',knowledgeCall);
  assert.ok(safeHistoryCall>0&&contextCall>safeHistoryCall,'chat route must filter sensitive history before building linguistic context');
  assert.ok(knowledgeCall>contextCall,'chat route must retrieve language knowledge after context detection');
  assert.ok(composerCall>knowledgeCall,'the local composer must receive the retrieved language context');
  assert.ok(source.slice(composerCall,composerCall+1600).includes('linguisticContext,'));
  assert.ok(source.slice(composerCall,composerCall+1600).includes('linguisticKnowledgeContext,'));
  assert.match(source,/const linguisticIntelligence=buildMessinhoLinguisticResponseMetadata\(linguisticContext\)/);
  assert.match(source,/linguistic_intelligence:clientLinguisticIntelligence/);
  const intelligence=await readFile(new URL('../backend/messinho-linguistic-intelligence.js',import.meta.url),'utf8');
  assert.match(intelligence,/response_language:context\.response_language/);
  assert.match(intelligence,/latest_segment_language:context\.latest_segment_language/);
  assert.match(source,/linguistic_knowledge:\{status:linguisticKnowledgeStatus\}/);
  const messages=buildMessinhoNaturalConversationMessages({
    message:'Hello there.',
    linguisticContext:{response_language:'en',segments:[{language_analysis:{primary_language:'en',confidence:0.99}}]},
    linguisticKnowledgeContext:[{language:'en',type:'grammar',title:'Approved language note'}]
  });
  const payload=JSON.parse(messages[1].content);
  assert.equal(payload.language_context.response_language,'en');
  assert.equal(payload.approved_language_knowledge[0].title,'Approved language note');
});

test('package build invokes Vite through Node instead of an executable shim',async()=>{
  const packageJson=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8'));
  assert.match(packageJson.scripts.build,/node \.\/node_modules\/vite\/bin\/vite\.js build$/);
});


test('local conversation payload preserves response language and the order of detected segments',()=>{
  const messages=buildMessinhoNaturalConversationMessages({
    message:'Hello. Bonjour.',
    linguisticContext:{response_language:'fr',segments:[
      {language_analysis:{primary_language:'en',confidence:0.97}},
      {language_analysis:{primary_language:'fr',confidence:0.98}}
    ]}
  });
  const payload=JSON.parse(messages[1].content);
  assert.equal(payload.language_context.response_language,'fr');
  assert.equal(payload.language_context.segments[0].language,'en');
  assert.equal(payload.language_context.segments[1].language,'fr');
});


test('scratch linguistic context preserves negation scope, qualified evaluation, uncertainty and contrast cues',()=>{
  const context=buildMessinhoScratchLinguisticContext('The player is not necessarily ready; he is not bad, but not enough for this league. Perhaps he will be ready later.');
  assert.ok(context.semantic_cues.negation_scope_cues.includes('not_necessarily'));
  assert.ok(context.semantic_cues.qualified_evaluation_cues.includes('not_bad'));
  assert.ok(context.semantic_cues.uncertainty_cues.includes('uncertainty'));
  assert.ok(context.semantic_cues.contrast_cues.includes('contrast'));
});


test('MESSINHO chat UI consumes response-language metadata and limits semantic cues to Admin',async()=>{
  const ui=await readFile(new URL('../src/asi/MessinhoWorkspace.jsx',import.meta.url),'utf8');
  const server=await readFile(new URL('../backend/server.js',import.meta.url),'utf8');
  assert.match(ui,/linguisticIntelligence:payload\.linguistic_intelligence\|\|null/);
  assert.match(ui,/linguisticIntelligence:item\.linguisticIntelligence\|\|null/);
  assert.match(ui,/dir=\{message\.linguisticIntelligence\?\.response_language\?\.startsWith\('ar'\)\?'rtl':'auto'\}/);
  assert.match(ui,/profile\?\.role==='admin'&&getMessinhoSemanticCueLabels/);
  assert.match(ui,/negation_scope_cues/);
  assert.match(ui,/qualified_evaluation_cues/);
  assert.match(server,/linguisticIntelligence:persistedLinguisticIntelligence/);
  assert.match(server,/profile\.role==='admin'\?linguisticIntelligence/);
  assert.match(server,/profile\.role==='admin'\?\(row\.metadata\?\.linguisticIntelligence\|\|null\)/);
});
