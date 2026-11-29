import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMessinhoRuntimeLearningPath,
  getMessinhoRuntimeCurriculumSummary
} from '../backend/messinho-runtime-learning-path.js';

test('runtime curriculum maps every existing linguistic concept exactly once',()=>{
 const summary=getMessinhoRuntimeCurriculumSummary();
 assert.equal(summary.curriculum_count,1);
 assert.deepEqual(summary.curricula,['linguistics']);
 assert.equal(summary.linguistics_concept_count,19);
 assert.equal(summary.mapped_concept_count,19);
 assert.deepEqual(summary.unmapped_concepts,[]);
});

test('all linguistic learning paths are prerequisite-first and cycle-free',()=>{
 const summary=getMessinhoRuntimeCurriculumSummary();
 for(const target of [
  'linguistics.phonetics','linguistics.phonology','linguistics.morphology',
  'linguistics.syntax','linguistics.semantics','linguistics.pragmatics',
  'linguistics.lexicography','linguistics.corpus-methods',
  'linguistics.second-language-acquisition','linguistics.arabic-diglossia',
  'linguistics.multilingual-code-switching','linguistics.arabizi-normalization',
  'linguistics.sociolinguistics-register','linguistics.discourse-cohesion',
  'linguistics.arabic-morphosyntax','linguistics.cross-language-transfer',
  'linguistics.computational-linguistics-evaluation',
  'linguistics.language-competence-evaluation','linguistics.prosody-pragmatic-meaning'
 ]) {
  const result=buildMessinhoRuntimeLearningPath(target);
  assert.equal(result.status,'ready',target);
  assert.equal(result.ready,true,target);
  assert.deepEqual(result.missing_prerequisites,[],target);
  assert.deepEqual(result.cycles,[],target);
  assert.equal(result.steps.at(-1).concept_key,target,target);
  assert.ok(result.steps.length>=1,target);
 }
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

test('runtime curriculum does not invent a learning path for unmapped domains',()=>{
 const result=buildMessinhoRuntimeLearningPath('math.bayes');
 assert.equal(result.status,'curriculum_not_defined');
 assert.equal(result.ready,false);
 assert.deepEqual(result.steps,[]);
});

test('invalid targets fail closed',()=>{
 assert.equal(buildMessinhoRuntimeLearningPath('').status,'invalid_target');
 assert.equal(buildMessinhoRuntimeLearningPath(null).status,'invalid_target');
});
