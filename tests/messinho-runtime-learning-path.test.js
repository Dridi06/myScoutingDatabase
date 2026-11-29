import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMessinhoRuntimeLearningPath,
  getMessinhoRuntimeCurriculumSummary,
  parseMessinhoRuntimeLearningPathRequest,
  resolveMessinhoRuntimeLearningTarget
} from '../backend/messinho-runtime-learning-path.js';

test('runtime curricula cover every curated knowledge entry exactly once',()=>{
 const summary=getMessinhoRuntimeCurriculumSummary();
 assert.equal(summary.curriculum_count,20);
 assert.equal(summary.runtime_entry_count,185);
 assert.equal(summary.curriculum_concept_count,185);
 assert.equal(summary.unique_curriculum_concept_count,185);
 assert.equal(summary.mapped_concept_count,185);
 assert.deepEqual(summary.unmapped_concepts,[]);
 assert.deepEqual(summary.runtime_entries_without_curriculum,[]);
});

test('all 185 runtime knowledge concepts have ready prerequisite-first paths',()=>{
 const summary=getMessinhoRuntimeCurriculumSummary();
 for(const key of summary.mapped_concepts){
  const result=buildMessinhoRuntimeLearningPath(key);
  assert.equal(result.status,'ready',key);
  assert.equal(result.ready,true,key);
  assert.deepEqual(result.missing_prerequisites,[],key);
  assert.deepEqual(result.cycles,[],key);
  assert.equal(result.steps.at(-1).concept_key,key,key);
  assert.ok(result.steps.length>=1,key);
 }
});

test('cross-domain prerequisites resolve through the shared runtime inventory',()=>{
 const forecast=buildMessinhoRuntimeLearningPath('research.forecast-scoring');
 const forecastKeys=forecast.steps.map(step=>step.concept_key);
 assert.equal(forecast.status,'ready');
 assert.ok(forecastKeys.indexOf('statistics.probability')<forecastKeys.indexOf('research.forecast-scoring'));
 const psychometrics=buildMessinhoRuntimeLearningPath('psychology.psychometric-validity');
 const psychologyKeys=psychometrics.steps.map(step=>step.concept_key);
 assert.equal(psychometrics.status,'ready');
 assert.ok(psychologyKeys.indexOf('math.statistics')<psychologyKeys.indexOf('psychology.psychometric-validity'));
});

test('advanced linguistic paths include their intermediate and foundational prerequisites',()=>{
 const result=buildMessinhoRuntimeLearningPath('linguistics.arabic-morphosyntax');
 const keys=result.steps.map(step=>step.concept_key);
 assert.ok(keys.indexOf('linguistics.morphology')<keys.indexOf('linguistics.arabic-morphosyntax'));
 assert.ok(keys.indexOf('linguistics.syntax')<keys.indexOf('linguistics.arabic-morphosyntax'));
 assert.ok(keys.indexOf('linguistics.arabic-diglossia')<keys.indexOf('linguistics.arabic-morphosyntax'));
 assert.equal(result.curriculum_id,'linguistics');
 assert.equal(result.persistence,'read_only_no_database_writes');
});

test('runtime curriculum does not invent a learning path for unknown targets',()=>{
 const result=buildMessinhoRuntimeLearningPath('not.a.real.concept');
 assert.equal(result.status,'curriculum_not_defined');
 assert.equal(result.ready,false);
 assert.deepEqual(result.steps,[]);
});

test('invalid targets fail closed',()=>{
 assert.equal(buildMessinhoRuntimeLearningPath('').status,'invalid_target');
 assert.equal(buildMessinhoRuntimeLearningPath(null).status,'invalid_target');
});

test('explicit learning-path requests are recognized in all six language profiles',()=>{
 const cases=[
  ['Erstelle einen Lernpfad für arabische Morphosyntax.','arabische Morphosyntax'],
  ['Create a learning path for Bayesian statistics.','Bayesian statistics'],
  ['Crée un parcours d’apprentissage pour la phonologie.','phonologie'],
  ['Crea una ruta de aprendizaje para la genética.','genética'],
  ['أريد مسار تعلم لعلم الأعصاب','علم الأعصاب'],
  ['علمني على النيروپلاستيسيتي','النيروپلاستيسيتي']
 ];
 for(const [message,query] of cases){
  assert.deepEqual(parseMessinhoRuntimeLearningPathRequest(message),{query},message);
 }
 assert.equal(parseMessinhoRuntimeLearningPathRequest('Was ist Neuroplastizität?'),null);
});

test('specific learning target resolves to a read-only path with authored step content',()=>{
 const resolution=resolveMessinhoRuntimeLearningTarget('arabische Morphosyntax');
 assert.equal(resolution.status,'ready');
 assert.equal(resolution.target.key,'linguistics.arabic-morphosyntax');
 const path=buildMessinhoRuntimeLearningPath(resolution.target.key);
 assert.equal(path.status,'ready');
 assert.equal(path.persistence,'read_only_no_database_writes');
 assert.equal(path.model_weights_changed,false);
 assert.ok(path.steps.every(step=>typeof step.definition==='string'&&step.definition.length>=120));
 assert.ok(path.steps.some(step=>step.concept_key==='linguistics.morphology'));
});

test('broad learning requests ask for a target instead of choosing arbitrarily',()=>{
 const resolution=resolveMessinhoRuntimeLearningTarget('Mathematik');
 assert.equal(resolution.status,'needs_clarification');
 assert.ok(resolution.candidates.length>1);
 assert.ok(resolution.candidates.every(item=>item.key&&item.title));
});
