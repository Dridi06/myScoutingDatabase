import test from 'node:test';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import {
  buildMessinhoCognitiveRouterMessages,
  validateMessinhoCognitiveDecision,
  appendMessinhoLongTermMemories,
  isSensitiveMessinhoMemoryText,
  classifyMessinhoTurn
} from '../backend/messinho-conversational-intelligence.js';

test('router prompt prioritizes meaning, context and natural language over fixed commands',()=>{
  const messages=buildMessinhoCognitiveRouterMessages({
    message:'Merk die Staging Alpha',
    history:[{role:'assistant',text:'Wir testen gerade dein persönliches Gedächtnis.'}],
    memory:{long_term_memory:[{text:'Arbeitet am myScoutingDatabase Projekt',category:'project'}]}
  });
  assert.match(messages[0].content,/spelling mistakes, speech-to-text errors, autocorrect/i);
  assert.match(messages[0].content,/meaning, not exact keywords/i);
  assert.match(messages[0].content,/thoughtful, natural conversation partner/i);
  assert.match(messages[0].content,/does not need to contain a question or command/i);
  assert.match(messages[1].content,/Wir testen gerade/);
  assert.match(messages[1].content,/myScoutingDatabase/);
});

test('approved grammar and vocabulary knowledge reaches the same cognitive turn without mixing language segments',()=>{
  const messages=buildMessinhoCognitiveRouterMessages({
    message:'Wie sagt man das auf Deutsch und tunesischer Derja?',
    linguisticContext:{segments:[{language_analysis:{primary_language:'de'}},{language_analysis:{primary_language:'ar-tn'}}]},
    linguisticKnowledgeContext:[
      {language:'de',type:'grammar',topic:'word_order',title:'Deutsche Satzstellung',explanation:'Verbzweitstellung im Hauptsatz.'},
      {language:'ar-tn',type:'lexicon',topic:'greetings',title:'Derja-Begrüßungen',terms:[{term:'Aslema',meaning_de:'Hallo'}]}
    ]
  });
  const payload=JSON.parse(messages[1].content);
  assert.equal(payload.approved_language_knowledge.length,2);
  assert.equal(payload.approved_language_knowledge[0].language,'de');
  assert.equal(payload.approved_language_knowledge[1].language,'ar-tn');
  assert.match(messages[0].content,/Use approved_language_knowledge as supporting grammar/i);
  assert.match(messages[0].content,/never transfer words or grammar rules from one language into another/i);
});

test('cognitive router receives relevant first-party project knowledge for factual intent understanding',()=>{
 const messages=buildMessinhoCognitiveRouterMessages({message:'Wie berechne ich Prozent?'});
 const payload=JSON.parse(messages[1].content);
 assert.equal(payload.project_knowledge_context.source_policy,'project_first_party_and_rights_cleared_only');
 assert.ok(payload.project_knowledge_context.core_knowledge.some(item=>item.key==='math.percentage'));
 assert.match(messages[0].content,/only project-approved source/i);
 assert.match(messages[0].content,/do not invent facts/i);
});

test('cognitive classifier forwards only rights-cleared active project records to the local model',async()=>{
 const projectKnowledgeSources={
  knowledge_graph:[
   {concept_key:'mathematics.linear_algebra.matrix_multiplication',domain:'mathematics',topic:'Lineare Algebra',title:'Matrixmultiplikation',definition:'Die inneren Dimensionen zweier Matrizen müssen übereinstimmen.',knowledge_level:'foundational',knowledge_type:'formula',rights:{status:'verified_permitted',ai_tdm:true},knowledge_status:'active'},
   {concept_key:'mathematics.pending',domain:'mathematics',title:'Nicht freigegeben',definition:'Nicht verwenden.',rights:{status:'pending',ai_tdm:false},knowledge_status:'active'}
  ]
 };
 const result=await classifyMessinhoTurn({
  message:'Wie funktioniert Matrixmultiplikation?',
  projectKnowledgeSources,
  scratchReplyImpl:async({messages})=>{
   const payload=JSON.parse(messages[1].content);
   assert.equal(payload.project_knowledge_context.knowledge_graph.length,1);
   assert.equal(payload.project_knowledge_context.knowledge_graph[0].concept_key,'mathematics.linear_algebra.matrix_multiplication');
   return {status:'completed',content:JSON.stringify({intent:'conversation',confidence:0.94,reply:'Die inneren Dimensionen müssen übereinstimmen.',clarification_question:'',memory_items:[]})};
  }
 });
 assert.equal(result.status,'completed');
 assert.equal(result.model_runtime,'messinho-scratch');
 assert.equal(result.provider_independent,true);
});

test('decision validation rejects unknown intents, low confidence and sensitive/unsupported categories',()=>{
  assert.equal(validateMessinhoCognitiveDecision({intent:'player_guess',confidence:1}),null);
  assert.equal(validateMessinhoCognitiveDecision({intent:'clarify',confidence:2}),null);
  const decision=validateMessinhoCognitiveDecision({
    intent:'memory_save',confidence:0.94,reply:'Gespeichert',clarification_question:'',
    memory_items:[
      {text:'Bevorzugt klare Antworten',category:'preference',confidence:0.95},
      {text:'Religiöse Zugehörigkeit',category:'religion',confidence:1}
    ]
  });
  assert.equal(decision.memory_items.length,1);
  assert.equal(decision.memory_items[0].category,'preference');
});

test('sensitive personal information and secrets are rejected from long-term memory',()=>{
  assert.equal(isSensitiveMessinhoMemoryText('Ich bin Muslim'),true);
  assert.equal(isSensitiveMessinhoMemoryText('Mein API key ist geheim'),true);
  assert.equal(isSensitiveMessinhoMemoryText('Ich bevorzuge kurze Antworten'),false);
  const prefs=appendMessinhoLongTermMemories({},[
    {text:'Ich bin Muslim',category:'stable_fact',confidence:0.99},
    {text:'Ich bevorzuge kurze Antworten',category:'preference',confidence:0.95}
  ]);
  assert.equal(prefs.long_term_memory.length,1);
  assert.equal(prefs.long_term_memory[0].text,'Ich bevorzuge kurze Antworten');
});

test('long-term memory merges, deduplicates, bounds length and preserves existing preferences',()=>{
  let prefs={favorite_position:'ST'};
  prefs=appendMessinhoLongTermMemories(prefs,[
    {text:'Projekt myScoutingDatabase',category:'project',confidence:0.95},
    {text:'Projekt myScoutingDatabase!',category:'project',confidence:0.91}
  ],'2026-11-27T18:00:00.000Z');
  assert.equal(prefs.favorite_position,'ST');
  assert.equal(prefs.long_term_memory.length,1);
  for(let i=0;i<60;i++)prefs=appendMessinhoLongTermMemories(prefs,[{text:'Projekt '+i,category:'project',confidence:0.9}]);
  assert.equal(prefs.long_term_memory.length,50);
});

test('semantic router parses structured local decisions and fails closed on malformed output',async()=>{
  let providerCalls=0;
  const env={MESSINHO_CONVERSATION_ENGINE:'hosted',MESSINHO_MODEL_BASE_URL:'https://provider.example/v1',MESSINHO_MODEL_NAME:'external-model'};
  const result=await classifyMessinhoTurn({message:'Merk die Staging Alpha',env,fetchImpl:async()=>{providerCalls++;throw new Error('hosted model must never be called');},scratchReplyImpl:async({messages})=>{
    const input=JSON.parse(messages[1].content);assert.equal(input.current_message,'Merk die Staging Alpha');
    return {status:'completed',content:JSON.stringify({intent:'clarify',confidence:0.93,reply:'Meinst du, dass ich mir das merken soll?',clarification_question:'Meinst du, dass ich mir das merken soll?',memory_items:[]})};
  }});
  assert.equal(result.status,'completed');assert.equal(result.decision.intent,'clarify');assert.equal(result.model_runtime,'messinho-scratch');assert.equal(result.provider_independent,true);
  const malformed=await classifyMessinhoTurn({message:'x',env,fetchImpl:async()=>{providerCalls++;throw new Error('hosted model must never be called');},scratchReplyImpl:async()=>({status:'completed',content:'not json'})});
  assert.equal(malformed.status,'invalid_output');assert.equal(malformed.decision,null);assert.equal(malformed.error_code,'invalid_decision_json');assert.equal(malformed.provider_independent,true);assert.equal(providerCalls,0);
});

test('semantic router recognizes a memory-save decision from local model output',async()=>{
  const result=await classifyMessinhoTurn({message:'Merk die Staging Alpha',userRole:'admin',linguisticContext:{response_language:'de'},env:{MESSINHO_CONVERSATION_ENGINE:'hosted',MESSINHO_MODEL_BASE_URL:'https://provider.example/v1'},scratchReplyImpl:async({messages})=>{
    const input=JSON.parse(messages[1].content);assert.equal(input.current_message,'Merk die Staging Alpha');assert.equal(input.user_role,'admin');assert.ok(input.linguistic_context);
    return {status:'completed',content:JSON.stringify({intent:'memory_save',confidence:0.91,reply:'Ich halte das für dich fest.',clarification_question:'',memory_items:[{text:'Staging Alpha',category:'project',confidence:0.92}]})};
  }});
  assert.equal(result.status,'completed');assert.equal(result.decision.intent,'memory_save');assert.equal(result.decision.memory_items[0].text,'Staging Alpha');assert.equal(result.provider_independent,true);
});

test('server applies semantic cognitive routing before fixed scouting and external research branches',async()=>{
  const {readFile}=await import('node:fs/promises');
  const source=await readFile(new URL('../backend/server.js',import.meta.url),'utf8');
  const route=source.indexOf('const cognitiveResult=await classifyMessinhoTurn');
  const scouting=source.indexOf('const dialog=parseMessinhoScoutingRequest(',route);
  assert.ok(source.includes('clarificationContinuity.effective_message'));
  const research=source.indexOf("if(cognitive.intent==='general_research'||isMessinhoGeneralResearchQuestion(interpretedMessage))",route);
  assert.ok(route>0&&scouting>route,'semantic routing must precede scouting parsing');
  assert.ok(research>route,'semantic routing must precede external research');
  assert.match(source,/if\(cognitive\.intent==='clarify'\)/);
  assert.match(source,/if\(cognitive\.intent==='conversation'\)/);
  assert.match(source,/appendMessinhoLongTermMemories/);
  assert.match(source,/cognitive\.confidence<0\.72/);
  assert.match(source,/action_blocked:true/);
  assert.doesNotMatch(source,/isMessinhoGreeting|conversation_greeting/,'greetings must use the same conversational model path');
  const runtime=await readFile(new URL('../backend/messinho-model-runtime.js',import.meta.url),'utf8');
  assert.match(runtime,/hosted_model_runtime_disabled/,'legacy hosted model transport must be hard-disabled');
  assert.equal(runtime.includes('fetch'),false,'legacy model shim must never perform network requests');
  const router=await readFile(new URL('../backend/messinho-conversational-intelligence.js',import.meta.url),'utf8');
  assert.match(router,/generateMessinhoScratchReply/);
  assert.doesNotMatch(router,/requestMessinhoModelCompletion|resolveMessinhoModelConfig/,'the cognitive chat router must not have a hosted-model fallback');
  const languageLookup=source.indexOf('const linguisticKnowledgeResult=await findMessinhoLanguageKnowledge(db,interpretedMessage,safeContextHistory)');
  assert.ok(languageLookup>0&&languageLookup<route,'approved language knowledge must be loaded before semantic routing');
  assert.match(source,/linguisticKnowledgeContext,/,'approved language knowledge must be passed into the cognitive turn');
});

test('bounded conversation memory is supplied separately from long-term user memory',()=>{
  const messages=buildMessinhoCognitiveRouterMessages({
    message:'Und wie geht es weiter?',
    history:[{role:'user',text:'Wir planen den nächsten Entwicklungsschritt.'}],
    conversationMemoryContext:{scope:'owner_conversation',source:'persisted_conversation_messages',message_count:2,items:[{role:'user',text:'Wir planen Block 4.'}]}
  });
  const payload=JSON.parse(messages[1].content);
  assert.equal(payload.conversation_memory_context.length,1);
  assert.equal(payload.conversation_memory_context[0].text,'Wir planen Block 4.');
  assert.equal(payload.existing_user_memory.length,0);
});

test('cognitive router forwards linguistic knowledge, conversation memory and reasoning evidence to the local model',async()=>{
 const result=await classifyMessinhoTurn({message:'Wie geht es weiter?',env:{MESSINHO_CONVERSATION_ENGINE:'hosted',MESSINHO_MODEL_BASE_URL:'https://provider.example/v1'},linguisticKnowledgeContext:[{language:'de',type:'grammar',title:'Satzbau'}],conversationMemoryContext:{items:[{role:'user',text:'Wir arbeiten an Block 5.'}]},reasoningContext:{evidence_policy:'attributed_not_verified',evidence:[]},scratchReplyImpl:async({messages})=>{
  const payload=JSON.parse(messages[1].content);assert.equal(payload.approved_language_knowledge[0].language,'de');assert.equal(payload.conversation_memory_context[0].text,'Wir arbeiten an Block 5.');assert.equal(payload.reasoning_context.evidence_policy,'attributed_not_verified');
  return {status:'completed',content:JSON.stringify({intent:'conversation',confidence:0.94,reply:'Wir können daran anknüpfen.',clarification_question:'',memory_items:[]})};
 }});
 assert.equal(result.status,'completed');assert.equal(result.model_runtime,'messinho-scratch');assert.equal(result.provider_independent,true);
});

test('cognitive router receives intent evidence as advisory context, not a permission',()=>{
  const intentEvidenceContext={
    version:'1.0.0',status:'candidate_detected',suggested_intent:'scouting',
    candidates:[{intent:'scouting',strength:'explicit',evidence:'explicit_lexical_action_cue'}],
    domains:['football'],policy:'Candidate evidence only. Never authorizes or executes an action.'
  };
  const messages=buildMessinhoCognitiveRouterMessages({
    message:'Suche einen schnellen linken Flügelspieler.',
    intentEvidenceContext,userRole:'scout'
  });
  const payload=JSON.parse(messages[1].content);
  assert.equal(payload.intent_evidence_context.suggested_intent,'scouting');
  assert.equal(payload.intent_evidence_context.domains[0],'football');
  assert.match(messages[0].content,/suggested intent is not a decision/i);
  assert.equal(Object.hasOwn(payload.intent_evidence_context,'permission'),false);
});

test('classifier forwards intent evidence to the local cognitive model',async()=>{
 const result=await classifyMessinhoTurn({message:'Suche einen schnellen linken Flügelspieler.',intentEvidenceContext:{status:'candidate_detected',suggested_intent:'scouting',domains:['football']},env:{MESSINHO_CONVERSATION_ENGINE:'hosted',MESSINHO_MODEL_BASE_URL:'https://provider.example/v1'},scratchReplyImpl:async({messages})=>{
  const payload=JSON.parse(messages[1].content);assert.equal(payload.intent_evidence_context.suggested_intent,'scouting');
  return {status:'completed',content:JSON.stringify({intent:'scouting',confidence:0.94,reply:'Ich suche passende Spieler.',clarification_question:'',memory_items:[]})};
 }});
 assert.equal(result.status,'completed');assert.equal(result.decision.intent,'scouting');assert.equal(result.provider_independent,true);
});

test('authenticated chat builds intent evidence before semantic routing',async()=>{
  const {readFile}=await import('node:fs/promises');
  const source=await readFile(new URL('../backend/server.js',import.meta.url),'utf8');
  assert.ok(source.includes("import { buildMessinhoIntentEvidence } from './messinho-intent-intelligence.js';"));
  assert.ok(source.includes('buildMessinhoIntentEvidence({message:interpretedMessage,userRole:profile.role,dialogueState,clarificationContinuity})'));
  assert.ok(source.includes('intentEvidenceContext,\n      contextIntelligenceContext,\n      responseIntelligenceContext,\n      reasoningIntelligenceContext,\n      conversationContinuityContext,'));
});

test('cognitive router receives semantic response plan as advisory context',()=>{
 const plan={response_goal:'reassess_and_correct',response_sequence:['recheck_the_disputed_reasoning_or_evidence'],follow_up_policy:{max_questions:1}};
 const messages=buildMessinhoCognitiveRouterMessages({message:'Nein, das stimmt nicht.',responseIntelligenceContext:plan});
 const payload=JSON.parse(messages[1].content);
 assert.equal(payload.response_intelligence_context.response_goal,'reassess_and_correct');
 assert.match(messages[0].content,/semantic answer plan/i);
});


test('cognitive router receives the bounded reasoning plan and keeps it advisory',()=>{
 const plan={task:{kind:'comparison',complexity:'complex'},decomposition:{required:true,steps:[{id:'define_options'}]},evidence_ledger:{verified_facts:[],assumptions:['if X']},confidence_policy:'not_numerically_scored_without_calibrated_evidence'};
 const messages=buildMessinhoCognitiveRouterMessages({message:'Vergleiche A und B.',reasoningIntelligenceContext:plan});
 const payload=JSON.parse(messages[1].content);
 assert.equal(payload.reasoning_intelligence_context.task.kind,'comparison');
 assert.equal(payload.reasoning_intelligence_context.decomposition.required,true);
 assert.match(messages[0].content,/bounded problem-solving plan/i);
 assert.match(messages[0].content,/never private hidden chain-of-thought/i);
});

test('authenticated chat never injects implicit OpenAI endpoint/model defaults',async()=>{
  const server=await readFile(new URL('../backend/server.js',import.meta.url),'utf8');
  assert.equal(server.includes("baseUrl:process.env.MESSINHO_MODEL_BASE_URL||process.env.OPENAI_BASE_URL||'https://api.openai.com/v1'"),false);
  assert.equal(server.includes("model:process.env.MESSINHO_MODEL_NAME||process.env.OPENAI_MODEL||'gpt-4.1-mini'"),false);
  assert.equal(server.includes("analysis:'OpenAI'"),false);
});


test('scratch cognitive mode validates local intent output without calling a model provider', async () => {
  let workerPayload;
  const result = await classifyMessinhoTurn({
    message: 'Hallo, wie geht es dir?',
    history: [{ role: 'assistant', text: 'Guten Abend!' }],
    userRole: 'scout',
    env: { MESSINHO_CONVERSATION_ENGINE: 'scratch' },
    fetchImpl: async () => { throw new Error('provider transport must not be called'); },
    scratchReplyImpl: async payload => {
      workerPayload = payload;
      return {
        status: 'completed',
        content: JSON.stringify({
          intent: 'conversation',
          confidence: 0.96,
          reply: 'Danke, gut! Wie läuft dein Tag?',
          clarification_question: '',
          memory_items: []
        })
      };
    }
  });
  assert.equal(result.status, 'completed');
  assert.equal(result.decision.intent, 'conversation');
  assert.equal(result.model_runtime, 'messinho-scratch');
  assert.equal(result.provider_independent, true);
  assert.equal(workerPayload.linguisticContext.version, 'messinho-linguistic-context-v5');
  assert.equal(workerPayload.messages[0].role, 'system');
  assert.match(workerPayload.messages[0].content, /Required JSON schema/);
  assert.match(workerPayload.messages[0].content, /memory_items/);
});

test('scratch cognitive mode rejects malformed local output and never falls back to a provider', async () => {
  let providerCalled = false;
  const result = await classifyMessinhoTurn({
    message: 'Hallo',
    env: { MESSINHO_CONVERSATION_ENGINE: 'scratch' },
    fetchImpl: async () => { providerCalled = true; throw new Error('must not call provider'); },
    scratchReplyImpl: async () => ({ status: 'completed', content: 'not valid JSON' })
  });
  assert.equal(result.status, 'invalid_output');
  assert.equal(result.decision, null);
  assert.equal(result.error_code, 'invalid_decision_json');
  assert.equal(result.provider_independent, true);
  assert.equal(providerCalled, false);
});

test('scratch cognitive mode preserves local worker unavailability without external fallback', async () => {
  let providerCalled = false;
  const result = await classifyMessinhoTurn({
    message: 'Hallo',
    env: { MESSINHO_CONVERSATION_ENGINE: 'scratch' },
    fetchImpl: async () => { providerCalled = true; throw new Error('must not call provider'); },
    scratchReplyImpl: async () => ({ status: 'unavailable', error_code: 'scratch_model_artifacts_missing' })
  });
  assert.equal(result.status, 'unavailable');
  assert.equal(result.decision, null);
  assert.equal(result.error_code, 'scratch_model_artifacts_missing');
  assert.equal(result.provider_independent, true);
  assert.equal(providerCalled, false);
});


test('cognitive router uses Qwen3.5 for semantic intent classification when explicitly enabled', async () => {
  let scratchCalls = 0;
  let request;
  const env = {
    MESSINHO_QWEN_ENABLED: 'true',
    MESSINHO_QWEN_BASE_URL: 'http://vllm:8000/v1',
    MESSINHO_QWEN_API_KEY: 'test-secret',
    MESSINHO_QWEN_MODEL: 'Qwen/Qwen3.5-2B'
  };
  const result = await classifyMessinhoTurn({
    message: 'Hallo, wie geht es dir?',
    env,
    scratchReplyImpl: async () => { scratchCalls += 1; throw new Error('must not fall back'); },
    fetchImpl: async (url, options) => {
      request = { url, body: JSON.parse(options.body) };
      return {
        ok: true,
        json: async () => ({
          choices: [{ message: { content: JSON.stringify({
            intent: 'conversation', confidence: 0.96, reply: 'Hallo! Mir geht es gut.',
            clarification_question: '', memory_items: []
          }) } }]
        })
      };
    }
  });
  assert.equal(result.status, 'completed');
  assert.equal(result.decision.intent, 'conversation');
  assert.equal(result.model_runtime, 'qwen3.5-self-hosted');
  assert.equal(request.body.model, 'Qwen/Qwen3.5-2B');
  assert.equal(scratchCalls, 0);
});

test('cognitive router fails closed when enabled Qwen runtime is unavailable', async () => {
  let scratchCalls = 0;
  const result = await classifyMessinhoTurn({
    message: 'Hallo',
    env: { MESSINHO_QWEN_ENABLED: 'true', MESSINHO_QWEN_BASE_URL: 'http://vllm:8000/v1', MESSINHO_QWEN_API_KEY: 'test-secret' },
    scratchReplyImpl: async () => { scratchCalls += 1; return { status: 'completed', content: '{}' }; },
    fetchImpl: async () => { throw new Error('inference down'); }
  });
  assert.equal(result.status, 'unavailable');
  assert.equal(result.error_code, 'qwen_connection_failed');
  assert.equal(result.model_runtime, 'qwen3.5-self-hosted');
  assert.equal(scratchCalls, 0);
});
