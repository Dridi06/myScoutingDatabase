import test from 'node:test';
import assert from 'node:assert/strict';
import {buildMessinhoConversationContinuityContext,MESSINHO_CONVERSATION_CONTINUITY_VERSION} from '../backend/messinho-conversation-continuity.js';

test('continuity context links a short follow-up to the immediately preceding exchange',()=>{
 const context=buildMessinhoConversationContinuityContext({message:'Und wie würdest du das lösen?',history:[
  {role:'user',text:'Ich glaube, wir müssen unsere Spielersuche verbessern.'},
  {role:'assistant',text:'Meinst du die Suchfilter oder die Bewertung?'}
 ]});
 assert.equal(context.version,MESSINHO_CONVERSATION_CONTINUITY_VERSION);
 assert.equal(context.relation,'follow_up');
 assert.equal(context.referential_expression_detected,true);
 assert.match(context.active_topic_candidate,/Spielersuche verbessern/);
 assert.equal(context.referent_candidates[1].authority,'assistant_hypothesis_or_question');
});

test('a correction carries context but does not promote the previous assistant interpretation to fact',()=>{
 const context=buildMessinhoConversationContinuityContext({message:'Nein, ich meinte nicht die Suchfilter, sondern die Bewertung.',history:[
  {role:'user',text:'Wir müssen die Spielersuche verbessern.'},
  {role:'assistant',text:'Dann ändern wir die Suchfilter.'}
 ]});
 assert.equal(context.relation,'correction');
 assert.equal(context.follow_up_likely,true);
 assert.match(context.resolution_policy,/correction invalidates/);
});

test('an explicit topic change drops old task context',()=>{
 const context=buildMessinhoConversationContinuityContext({message:'Unabhängig davon: Wie funktioniert die Einkommensteuer?',history:[
  {role:'user',text:'Suche einen schnellen Stürmer unter 21 Jahren.'},
  {role:'assistant',text:'Soll ich in Deutschland oder international suchen?'}
 ]});
 assert.equal(context.relation,'new_topic');
 assert.equal(context.active_topic_candidate,null);
 assert.deepEqual(context.referent_candidates,[]);
});

test('continuity context is bounded, role-safe and filters sensitive historical text',()=>{
 const history=Array.from({length:40},(_,i)=>({role:i%2?'assistant':'user',text:i===38?'Mein Passwort lautet Geheim123.':'Kontext Nachricht '+i}));
 const context=buildMessinhoConversationContinuityContext({message:'Und damit?',history});
 assert.equal(context.bounded,true);
 assert.ok(context.recent_user_topic_candidates.length<=3);
 assert.ok(context.referent_candidates.length<=2);
 assert.equal(JSON.stringify(context).includes('Geheim123'),false);
 assert.equal(JSON.stringify(context).includes('system'),false);
});

test('standalone messages do not inherit an earlier task merely because history exists',()=>{
 const context=buildMessinhoConversationContinuityContext({message:'Wie funktioniert Photosynthese?',history:[
  {role:'user',text:'Suche einen Flügelspieler.'},
  {role:'assistant',text:'Welche Liga?'}
 ]});
 assert.equal(context.relation,'standalone');
 assert.equal(context.referent_candidates.length,0);
});

test('continuity context reaches the cognitive model request as bounded context',async()=>{
 const {buildMessinhoCognitiveRouterMessages}=await import('../backend/messinho-conversational-intelligence.js');
 const context=buildMessinhoConversationContinuityContext({message:'Und wie würdest du das lösen?',history:[
  {role:'user',text:'Wir müssen die Spielerbewertung verbessern.'},
  {role:'assistant',text:'Meinst du die Datenbasis oder die Bewertungslogik?'}
 ]});
 const messages=buildMessinhoCognitiveRouterMessages({message:'Und wie würdest du das lösen?',conversationContinuityContext:context});
 const payload=JSON.parse(messages[1].content);
 assert.equal(payload.conversation_continuity_context.relation,'follow_up');
 assert.match(messages[0].content,/conversation_continuity_context/);
});

test('authenticated chat builds and forwards continuity context to both conversation turns',async()=>{
 const {readFile}=await import('node:fs/promises');
 const source=await readFile(new URL('../backend/server.js',import.meta.url),'utf8');
 assert.ok(source.includes("import { buildMessinhoConversationContinuityContext } from './messinho-conversation-continuity.js';"));
 assert.match(source,/buildMessinhoConversationContinuityContext\(\{message:interpretedMessage,history,dialogueState\}\)/);
 assert.match(source,/responseCompositionContext,\s*responseIntelligenceContext,\s*reasoningIntelligenceContext,\s*conversationContinuityContext,\s*userRole:profile\.role/);
});

test('ordinary German articles do not create false follow-up references',()=>{
 const context=buildMessinhoConversationContinuityContext({message:'Der Spieler hat eine starke Saison gespielt.',history:[
  {role:'user',text:'Wie funktioniert die Einkommensteuer?'},
  {role:'assistant',text:'Ich erkläre dir das gern.'}
 ]});
 assert.equal(context.relation,'standalone');
 assert.equal(context.referential_expression_detected,false);
});

const multilingualSignals = [
 {language:'de',correction:'Nein, ich meinte die Saison 2024/25, nicht 2023/24.',topic:'Unabhängig davon: Erkläre Photosynthese.',followUp:'Und was ist damit?'},
 {language:'en',correction:'I meant the 2024/25 season, not 2023/24.',topic:'New topic: explain photosynthesis.',followUp:'And what about it?'},
 {language:'fr',correction:'Je voulais dire la saison 2024/25, pas 2023/24.',topic:'Autre sujet : explique la photosynthèse.',followUp:'Et qu’en est-il de cela ?'},
 {language:'es',correction:'No quise decir 2023/24, sino la temporada 2024/25.',topic:'Por cierto: explica la fotosíntesis.',followUp:'Y qué pasa con eso?'},
 {language:'ar',correction:'لا، أقصد موسم 2024/25 وليس 2023/24.',topic:'موضوع آخر: اشرح البناء الضوئي.',followUp:'وماذا عن هذا؟'},
 {language:'ar-tn',correction:'موش هكا، نقصد موسم 2024/25 موش 2023/24.',topic:'سؤال آخر: فسرلي البناء الضوئي.',followUp:'وزيد؟'}
];

test('adversarial correction, topic-change and follow-up signals work across all six language profiles',()=>{
 for(const item of multilingualSignals){
  const history=[{role:'user',text:'Previous task with two possible interpretations.'},{role:'assistant',text:'Did you mean option one or option two?'}];
  const correction=buildMessinhoConversationContinuityContext({message:item.correction,history});
  const topic=buildMessinhoConversationContinuityContext({message:item.topic,history});
  const followUp=buildMessinhoConversationContinuityContext({message:item.followUp,history});
  assert.equal(correction.relation,'correction',item.language+' correction');
  assert.equal(topic.relation,'new_topic',item.language+' topic change');
  assert.equal(topic.active_topic_candidate,null,item.language+' topic context reset');
  assert.equal(followUp.relation,'follow_up',item.language+' follow-up');
  assert.equal(followUp.referent_candidates.length,2,item.language+' ambiguous referents retained as candidates');
  assert.match(followUp.resolution_policy,/ask one focused clarification/,item.language+' clarification policy');
 }
});

test('sensitive historical material is excluded for every supported language profile',()=>{
 for(const item of multilingualSignals){
  const context=buildMessinhoConversationContinuityContext({
   message:item.followUp,
   history:[
    {role:'user',text:'Ordinary previous discussion about the project.'},
    {role:'assistant',text:'API key: TOP_SECRET_MARKER_74291'}
   ]
  });
  assert.equal(JSON.stringify(context).includes('TOP_SECRET_MARKER_74291'),false,item.language+' secret must not leak');
 }
});


const correctionSequences = [
 {language:'de',first:'Nein, ich meinte 2024/25 statt 2023/24.',second:'Ich meinte 2025/26 statt 2024/25.'},
 {language:'en',first:'I meant 2024/25, not 2023/24.',second:'I meant 2025/26, not 2024/25.'},
 {language:'fr',first:'Je voulais dire 2024/25, pas 2023/24.',second:'Je voulais dire 2025/26, pas 2024/25.'},
 {language:'es',first:'No quise decir 2023/24, sino 2024/25.',second:'No quise decir 2024/25, sino 2025/26.'},
 {language:'ar',first:'لا، أقصد 2024/25 وليس 2023/24.',second:'لا، أقصد 2025/26 وليس 2024/25.'},
 {language:'ar-tn',first:'موش هكا، نقصد 2024/25 موش 2023/24.',second:'موش هكا، نقصد 2025/26 موش 2024/25.'}
];

test('multi-turn corrections reconcile the newest user-stated value without promoting stale assistant output',()=>{
 for(const item of correctionSequences){
  const history=[
   {role:'user',text:'Please analyze the performance for season 2023/24.'},
   {role:'assistant',text:'I will analyze season 2023/24.'}
  ];
  const first=buildMessinhoConversationContinuityContext({message:item.first,history});
  assert.equal(first.relation,'correction',item.language+' first correction');
  assert.equal(first.correction_requires_reconciliation,true,item.language+' first reconciliation required');
  assert.match(first.correction_policy,/current user correction as authoritative/,item.language+' user correction precedence');
  history.push({role:'user',text:item.first},{role:'assistant',text:'Understood. I will use 2024/25.'});
  const second=buildMessinhoConversationContinuityContext({message:item.second,history});
  assert.equal(second.relation,'correction',item.language+' second correction');
  assert.equal(second.correction_requires_reconciliation,true,item.language+' second reconciliation required');
  assert.equal(second.correction_target_candidate,'Understood. I will use 2024/25.',item.language+' latest assistant interpretation is explicitly identified for reconciliation');
  assert.match(second.correction_policy,/Do not reuse conflicting earlier values/,item.language+' stale value protection');
  assert.match(second.current_message,/2025\/26/,item.language+' latest correction retained');
 }
});

test('ambiguous multi-turn reference preserves alternatives and never selects one implicitly',()=>{
 const history=[
  {role:'user',text:'Compare Club Alpha and Club Beta for the next season.'},
  {role:'assistant',text:'Club Alpha has stronger pressing; Club Beta has better build-up play.'},
  {role:'user',text:'I am interested in both playing styles.'},
  {role:'assistant',text:'Would you like pressing or build-up play as the priority?'}
 ];
 const context=buildMessinhoConversationContinuityContext({message:'And that one?',history});
 assert.equal(context.relation,'follow_up');
 assert.equal(context.referent_candidates.length,2);
 assert.deepEqual(context.referent_candidates.map(item=>item.authority),['user_stated_context','assistant_hypothesis_or_question']);
 assert.match(context.resolution_policy,/If multiple referents remain plausible, ask one focused clarification/);
 assert.equal(context.selected_referent,undefined);
});

