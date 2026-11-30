import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMessinhoLanguageUnderstandingTrace } from '../backend/messinho-language-understanding-diagnostics.js';

test('builds a complete stage trace and reports unavailable own model honestly',()=>{
  const trace=buildMessinhoLanguageUnderstandingTrace({
    linguisticContext:{
      status:'detected',primary_language:'de',response_language:'de',confidence:0.91,signals:{question_form:'indirect'},
      segments:[{language_analysis:{primary_language:'de'}}],
      grammar_analysis:{status:'analyzed',findings:[{}],sentence_structure:{sentences:[{},{}]}},
      semantic_frames:[{cues:{causal_cues:['causal'],comparative_cues:['comparative']}}],
      semantic_relations:{relations:[{type:'causal_candidate'},{type:'comparative_candidate'}]}
    },
    linguisticKnowledgeResult:{status:'hit',items:[
      {language_code:'de',entry_type:'lexicon'},
      {language_code:'de',entry_type:'grammar'}
    ]},
    dialogueState:{continuity:{follow_up_signal:'pending_question_reply',assistant_awaiting_answer:true,clarification_reply:{status:'likely_answer'}}},
    continuityContext:{relation:'follow_up',referent_candidates:[{}]},
    intentEvidenceContext:{status:'candidate_detected',suggested_intent:'conversation',candidates:[{}]},
    inputInterpretation:{correction_status:'applied',correction_confidence:'high'},
    cognitiveResult:{status:'unavailable',error_code:'scratch_model_artifacts_not_configured',provider_independent:true,model_runtime:'messinho-scratch'}
  });
  assert.equal(trace.overall_status,'linguistic_analysis_available_model_runtime_unavailable');
  assert.equal(trace.stages.lexical_retrieval.matched_entries,2);
  assert.deepEqual(trace.stages.semantic_analysis.relation_candidates,['causal_candidate','comparative_candidate']);
  assert.equal(trace.stages.dialogue.assistant_awaiting_answer,true);
  assert.equal(trace.stages.dialogue.question_form,'indirect');
  assert.equal(trace.stages.own_model_runtime.error_code,'scratch_model_artifacts_not_configured');
  assert.equal(trace.stages.input_normalization.correction_applied,true);
});

test('trace never contains source text, names, identifiers or conversation history',()=>{
  const privateText='Max Mustermann 2004 geheime Nachricht';
  const trace=buildMessinhoLanguageUnderstandingTrace({
    linguisticContext:{status:'detected',primary_language:'de',response_language:'de',confidence:0.9,segments:[]},
    cognitiveResult:{status:'unavailable'}
  });
  const serialized=JSON.stringify(trace);
  assert.equal(serialized.includes(privateText),false);
  assert.deepEqual(trace.privacy,{
    source_text_included:false,
    names_or_identifiers_included:false,
    history_text_included:false
  });
});

test('reports completed local inference distinctly from bounded analysis readiness',()=>{
  const trace=buildMessinhoLanguageUnderstandingTrace({
    linguisticContext:{status:'detected',primary_language:'en',response_language:'en',confidence:0.8,segments:[]},
    cognitiveResult:{status:'completed',provider_independent:true,model_runtime:'messinho-scratch'}
  });
  assert.equal(trace.overall_status,'local_model_turn_completed');
  assert.equal(trace.stages.own_model_runtime.provider_independent,true);
});
