import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMessinhoModelLinguisticContext } from '../backend/messinho-linguistic-context-adapter.js';

test('maps six-profile metadata, mixed segments and bounded semantic cues',()=>{
  const result=buildMessinhoModelLinguisticContext({
    linguisticContext:{
      primary_language:'de',response_language:'ar-tn',confidence:0.91,scripts:['Latin','Arabic'],
      segments:[
        {language_hint:'de',scripts:['Latin'],language_analysis:{primary_language:'de',confidence:0.9}},
        {language_hint:'ar-tn',scripts:['Arabic'],language_analysis:{primary_language:'ar-tn',confidence:0.8}}
      ],
      semantic_frames:[{cues:{
        negation_scope_cues:['not_yet'],qualified_evaluation_cues:['not_yet'],
        uncertainty_cues:['uncertainty'],contrast_cues:['contrast']
      }}],
      semantic_relations:{relations:[{type:'qualification_candidate'},{type:'contrast_candidate'}]},
      grammar_analysis:{findings:[{code:'de_subordinate_verb_final_candidate'}]},
      action:{mode:'answer',target_language:null}
    },
    sentenceStructure:{sentences:[{clauses:[
      {clause_type:'subordinate',order_pattern:'verb_before_subject_candidate'}
    ]}]},
    dialogueState:{continuity:{follow_up_signal:'pending_question_reply',assistant_awaiting_answer:true}}
  });
  assert.equal(result.version,'messinho-linguistic-context-v2');
  assert.equal(result.language.response_language,'ar-tn');
  assert.equal(result.segments.length,2);
  assert.deepEqual(result.semantic_cues.negation_scope_cues,['not_yet']);
  assert.deepEqual(result.semantic_relation_types,['qualification_candidate','contrast_candidate']);
  assert.ok(result.sentence_structure_codes.includes('clause_subordinate'));
  assert.ok(result.sentence_structure_codes.includes('order_verb_before_subject_candidate'));
  assert.equal(result.dialogue.assistant_awaiting_answer,true);
});

test('translation without target is explicitly marked for clarification',()=>{
  const result=buildMessinhoModelLinguisticContext({
    linguisticContext:{action:{mode:'translate',target_language:null}}
  });
  assert.deepEqual(result.action,{mode:'translate',explicit:true,target_language:null,requires_clarification:true});
});

test('unknown values and raw source text are excluded from model contract',()=>{
  const result=buildMessinhoModelLinguisticContext({
    linguisticContext:{
      primary_language:'xx',response_language:'de',confidence:9,scripts:['Latin','Cyrillic'],
      source_text:'PRIVATE ORIGINAL TEXT',segments:[{text:'PRIVATE SEGMENT',language_hint:'de',scripts:['Latin']}],
      semantic_frames:[{text:'PRIVATE FRAME',cues:{contrast_cues:['contrast','invented']}}],
      semantic_relations:{relations:[{type:'causal_fact'}]},
      grammar_analysis:{findings:[{code:'unsafe code with spaces'}]},
      action:{mode:'unknown',target_language:'xx'}
    },
    dialogueState:{continuity:{follow_up_signal:'invented',assistant_awaiting_answer:'yes'}}
  });
  const serialized=JSON.stringify(result);
  assert.equal(result.language.primary_language,null);
  assert.equal(result.language.confidence,0);
  assert.deepEqual(result.language.scripts,['Latin']);
  assert.deepEqual(result.semantic_cues.contrast_cues,['contrast']);
  assert.deepEqual(result.semantic_relation_types,[]);
  assert.deepEqual(result.grammar_finding_codes,[]);
  assert.equal(result.action.mode,'answer');
  assert.equal(result.dialogue.follow_up_signal,'none');
  assert.equal(result.dialogue.assistant_awaiting_answer,false);
  assert.equal(serialized.includes('PRIVATE'),false);
});

test('caps segments, cues and structural hints to contract limits',()=>{
  const result=buildMessinhoModelLinguisticContext({
    linguisticContext:{
      segments:Array.from({length:8},(_,i)=>({language_hint:'de',scripts:['Latin'],language_analysis:{confidence:0.5}})),
      semantic_frames:Array.from({length:10},()=>({cues:{contrast_cues:['contrast']}}))
    }
  });
  assert.equal(result.segments.length,4);
  assert.equal(result.semantic_cues.contrast_cues.length,1);
});
