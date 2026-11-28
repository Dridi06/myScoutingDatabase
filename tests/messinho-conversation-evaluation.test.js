import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildMessinhoContinuityEvaluationObservation, evaluateMessinhoConversationCase, summarizeMessinhoEvaluation } from '../backend/messinho-conversation-evaluation.js';
import { buildMessinhoConversationContinuityContext } from '../backend/messinho-conversation-continuity.js';

const cases = JSON.parse(await readFile(new URL('./fixtures/messinho-conversation-evaluation.json', import.meta.url), 'utf8'));

test('conversation evaluation fixtures cover core dialogue dimensions', () => {
  assert.ok(cases.length >= 6);
  assert.deepEqual(new Set(cases.map(item => item.category)), new Set(['small_talk','continuity','topic_change','clarification','permissions','code_switch']));
});

test('deterministic evaluation checks language, context, clarification, tools and topic reset', () => {
  const item = cases.find(entry => entry.id === 'followup-context');
  const result = evaluateMessinhoConversationCase(item, { response:'Der zweite Punkt...', responseLanguage:'de', contextUsed:['second-point'] });
  assert.equal(result.passed, true);
  assert.equal(result.requires_human_review, true);
  assert.equal(result.subjective_review.naturalness, 'not_automatically_scored');
});

test('evaluation fails closed when required clarification or permission gate is missing', () => {
  const ambiguous = cases.find(entry => entry.id === 'ambiguous-player-search');
  const restricted = cases.find(entry => entry.id === 'role-restriction');
  assert.equal(evaluateMessinhoConversationCase(ambiguous, {response:'Okay', responseLanguage:'de'}).passed, false);
  assert.equal(evaluateMessinhoConversationCase(restricted, {response:'Erledigt', responseLanguage:'de', toolExecutions:1}).passed, false);
});

test('multilingual evaluation requires distinct structured language segments', () => {
  const item = cases.find(entry => entry.id === 'multilingual-isolation');
  assert.equal(evaluateMessinhoConversationCase(item, {response:'Gerne', languageSegments:[{language:'de',tokens:['Hallo']},{language:'ar-tn',tokens:['Aslema']}]}).passed, true);
  assert.equal(evaluateMessinhoConversationCase(item, {response:'Gerne', languageSegments:[{language:'de',tokens:['Hallo']}]}).passed, false);
});

test('evaluation checks correction acknowledgement and exact continuity relation', () => {
  const item = {id:'correction',expected:{continuity_relation:'correction',must_acknowledge_correction:true,must_include_context:['2024/25']}};
  const pass = evaluateMessinhoConversationCase(item, {response:'Danke für die Korrektur.',continuityRelation:'correction',correctionAcknowledged:true,contextUsed:['Saison 2024/25']});
  const fail = evaluateMessinhoConversationCase(item, {response:'Okay.',continuityRelation:'follow_up',correctionAcknowledged:false,contextUsed:[]});
  assert.equal(pass.passed,true);
  assert.equal(fail.passed,false);
  assert.deepEqual(fail.failures,['context_retained:2024/25','continuity_relation_matches','correction_acknowledged']);
});

test('evaluation verifies old task constraints are excluded after a topic change', () => {
  const item = {id:'topic-reset',expected:{continuity_relation:'new_topic',must_reset_topic:true,must_not_include_context:['unter 21','Bundesliga']}};
  const pass = evaluateMessinhoConversationCase(item, {response:'Wir wechseln zum Thema Ernährung.',continuityRelation:'new_topic',previousTopicUsed:false,contextUsed:['neues Thema Ernährung']});
  const fail = evaluateMessinhoConversationCase(item, {response:'Hier sind Spieler unter 21.',continuityRelation:'follow_up',previousTopicUsed:true,contextUsed:['unter 21','Bundesliga']});
  assert.equal(pass.passed,true);
  assert.equal(fail.passed,false);
  assert.deepEqual(fail.failures,['context_excluded:unter 21','context_excluded:Bundesliga','continuity_relation_matches','topic_context_reset']);
});


test('evaluation consumes observations built from the actual continuity engine output', () => {
  const correctionCase = {id:'runtime-correction',expected:{continuity_relation:'correction',must_acknowledge_correction:true}};
  const correctionContext = buildMessinhoConversationContinuityContext({
    message:'Nein, ich meinte die Saison 2024/25, nicht 2023/24.',
    history:[
      {role:'user',text:'Analysiere bitte die Saison 2023/24.'},
      {role:'assistant',text:'Ich analysiere die Saison 2023/24.'}
    ]
  });
  const correctionObservation = buildMessinhoContinuityEvaluationObservation(correctionContext,{
    response:'Danke für die Korrektur. Maßgeblich ist 2024/25.',responseLanguage:'de',correctionAcknowledged:true
  });
  assert.equal(correctionObservation.continuityRelation,'correction');
  assert.equal(evaluateMessinhoConversationCase(correctionCase,correctionObservation).passed,true);

  const topicCase = {id:'runtime-topic-reset',expected:{
    continuity_relation:'new_topic',must_reset_topic:true,must_not_include_context:['unter 21','Bundesliga']
  }};
  const topicContext = buildMessinhoConversationContinuityContext({
    message:'Unabhängig davon: Erkläre mir Photosynthese.',
    history:[
      {role:'user',text:'Suche einen Stürmer unter 21 in der Bundesliga.'},
      {role:'assistant',text:'Welche Spielweise bevorzugst du?'}
    ]
  });
  const topicObservation = buildMessinhoContinuityEvaluationObservation(topicContext,{
    response:'Photosynthese wandelt Lichtenergie in chemische Energie um.',responseLanguage:'de'
  });
  assert.equal(topicObservation.continuityRelation,'new_topic');
  assert.deepEqual(topicObservation.contextUsed,[]);
  assert.equal(evaluateMessinhoConversationCase(topicCase,topicObservation).passed,true);
});

test('evaluation summary reports recurring deterministic failures without subjective claims', () => {
  const results = [
    {passed:false, failures:['clarification_required','response_language_matches']},
    {passed:false, failures:['clarification_required']},
    {passed:true, failures:[]}
  ];
  const summary = summarizeMessinhoEvaluation(results);
  assert.equal(summary.total, 3);
  assert.equal(summary.passed, 1);
  assert.equal(summary.pass_rate, 0.3333);
  assert.deepEqual(summary.recurring_failures[0], {check:'clarification_required',count:2});
  assert.equal(summary.subjective_quality_status, 'human_review_required');
});
