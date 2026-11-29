import test from 'node:test';
import assert from 'node:assert/strict';
import {buildMessinhoQualityHypothesisIntake} from '../backend/messinho-quality-intelligence.js';

const now='2026-11-29T12:00:00.000Z';
const rating=(id,value,extra={})=>({
 id,feedback_type:'quality_rating',rating:value,status:'reviewed',
 capability_ids:['player_search'],intent:'player_search',
 comment:'PRIVATE_RAW_FEEDBACK_'+id,question:'PRIVATE_QUESTION_'+id,
 answer:'PRIVATE_ANSWER_'+id,created_at:now,...extra
});

test('creates only admin-reviewable candidates from repeated reviewed quality signals',()=>{
 const rows=Array.from({length:5},(_,i)=>rating('r'+i,2));
 const intake=buildMessinhoQualityHypothesisIntake(rows,{now});
 assert.equal(intake.candidates.length,1);
 assert.equal(intake.candidates[0].hypothesis.type,'repeated_low_quality');
 assert.equal(intake.candidates[0].hypothesis.sample_size,5);
 assert.match(intake.candidates[0].reason,/Admin-initiierter Feedback-Snapshot/);
 assert.equal(intake.governance.requires_explicit_invocation,true);
 assert.equal(intake.governance.creates_review_queue_entries_only,true);
});

test('pending and rejected feedback cannot create hypothesis candidates',()=>{
 const rows=[
  ...Array.from({length:8},(_,i)=>rating('p'+i,1,{status:'pending'})),
  ...Array.from({length:8},(_,i)=>rating('x'+i,1,{status:'rejected'}))
 ];
 const intake=buildMessinhoQualityHypothesisIntake(rows,{now});
 assert.equal(intake.candidates.length,0);
 assert.equal(intake.eligible_signal_counts.reviewed_quality_ratings,0);
});

test('verified factual corrections can create a repeated-correction candidate but never a rating signal',()=>{
 const rows=Array.from({length:3},(_,i)=>({
  id:'c'+i,feedback_type:'factual_correction',rating:null,status:'verified',
  capability_ids:['player_search'],intent:'player_search',
  comment:'Die Position des Spielers war falsch.',created_at:now
 }));
 const intake=buildMessinhoQualityHypothesisIntake(rows,{now});
 assert.ok(intake.candidates.some(item=>item.hypothesis.type==='repeated_verified_corrections'));
 assert.ok(intake.candidates.length>=1);
 assert.equal(intake.eligible_signal_counts.verified_corrections,3);
 assert.equal(intake.eligible_signal_counts.reviewed_quality_ratings,0);
});

test('intake never copies raw questions, answers or comments into persisted candidates',()=>{
 const intake=buildMessinhoQualityHypothesisIntake(Array.from({length:5},(_,i)=>rating('s'+i,1)),{now});
 const serialized=JSON.stringify(intake);
 assert.equal(serialized.includes('PRIVATE_RAW_FEEDBACK'),false);
 assert.equal(serialized.includes('PRIVATE_QUESTION'),false);
 assert.equal(serialized.includes('PRIVATE_ANSWER'),false);
 assert.equal(intake.governance.raw_dialogue_persisted,false);
 assert.equal(intake.governance.automatic_training,false);
});
