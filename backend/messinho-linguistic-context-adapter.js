/**
 * Maps existing backend Linguistic Intelligence into the scratch-model contract.
 * Metadata only: source text, user memory, identities and raw evidence are never copied.
 */
export const MESSINHO_LINGUISTIC_CONTEXT_ADAPTER_VERSION = '1.0.0';
export const MESSINHO_LINGUISTIC_CONTEXT_CONTRACT = 'messinho-linguistic-context-v2';

const LANGUAGES = new Set(['de','en','fr','es','ar','ar-tn']);
const SCRIPTS = new Set(['Latin','Arabic','unknown']);
const CUE_KEYS = ['negation_scope_cues','qualified_evaluation_cues','uncertainty_cues','contrast_cues'];
const CUE_VALUES = {
  negation_scope_cues:new Set(['not_necessarily','not_yet','not_bad','not_enough','not_only']),
  qualified_evaluation_cues:new Set(['not_necessarily','not_bad','not_enough']),
  uncertainty_cues:new Set(['uncertainty']),
  contrast_cues:new Set(['contrast'])
};
const RELATIONS = new Set(['qualification_candidate','contrast_candidate','concept_recurrence_candidate']);
const STRUCTURE_CODES = new Set([
  'clause_main_or_initial','clause_subordinate','clause_coordinate','clause_unclassified',
  'order_verb_not_detected','order_verb_detected_subject_uncertain',
  'order_subject_before_verb_candidate','order_verb_before_subject_candidate',
  'word_insufficient_lexical_evidence','word_finite_verb_final_candidate',
  'word_subordinate_verb_position_uncertain','word_subject_verb_order_candidate',
  'word_noncanonical_subject_verb_order_candidate','word_verb_subject_order_candidate'
]);
const ACTIONS = new Set(['answer','translate','correct','explain','rephrase']);
const FOLLOW_UP = new Set(['none','discourse_connector','referential_question','short_reply','pending_question_reply']);

function unique(values, allowed, limit) {
  return [...new Set((Array.isArray(values)?values:[]).filter(value=>allowed.has(value)))].slice(0,limit);
}
function language(value) { return LANGUAGES.has(value) ? value : null; }
function confidence(value) {
  const number=Number(value);
  return Number.isFinite(number)&&number>=0&&number<=1?number:0;
}
function scriptList(values) {
  return [...new Set((Array.isArray(values)?values:[]).filter(value=>SCRIPTS.has(value)))].slice(0,2);
}
function safeIdentifier(value) {
  return typeof value==='string' && value.length>0 && value.length<=80 && /^[\p{L}\p{N}_-]+$/u.test(value);
}
function structureCode(clause) {
  const type=clause?.clause_type;
  const clauseCode=type==='main_or_initial'?'clause_main_or_initial':
    type==='subordinate'?'clause_subordinate':
    type==='coordinate'?'clause_coordinate':'clause_unclassified';
  const order=String(clause?.order_pattern||'').toLowerCase();
  const orderCode=order.includes('subject_before_verb')?'order_subject_before_verb_candidate':
    order.includes('verb_before_subject')?'order_verb_before_subject_candidate':
    order.includes('verb_not_detected')?'order_verb_not_detected':
    order.includes('subject_uncertain')?'order_verb_detected_subject_uncertain':null;
  return [clauseCode,orderCode].filter(code=>code&&STRUCTURE_CODES.has(code));
}

/**
 * @param {object} args Existing backend linguistic context plus optional
 * sentence-structure and dialogue state objects.
 */
export function buildMessinhoModelLinguisticContext({
  linguisticContext=null, sentenceStructure=null, dialogueState=null
}={}) {
  const source=linguisticContext&&typeof linguisticContext==='object'?linguisticContext:{};
  const action=source.action&&typeof source.action==='object'?source.action:{};
  const mode=ACTIONS.has(action.mode)?action.mode:'answer';
  const target=language(action.target_language);
  const requiresClarification=mode==='translate'&&target===null;
  const frames=Array.isArray(source.semantic_frames)?source.semantic_frames:[];
  const mergedCues=Object.fromEntries(CUE_KEYS.map(key=>[key,[]]));
  for(const frame of frames.slice(0,12)) {
    const cues=frame?.cues&&typeof frame.cues==='object'?frame.cues:{};
    for(const key of CUE_KEYS) mergedCues[key].push(...(Array.isArray(cues[key])?cues[key]:[]));
  }
  const semanticRelations=source.semantic_relations?.relations;
  const relationTypes=unique(
    Array.isArray(semanticRelations)?semanticRelations.map(item=>item?.type):[],
    RELATIONS,8
  );
  const grammarFindings=source.grammar_analysis?.findings;
  const grammarCodes=unique(
    Array.isArray(grammarFindings)?grammarFindings.map(item=>item?.code).filter(safeIdentifier):[],
    new Set(Array.isArray(grammarFindings)?grammarFindings.map(item=>item?.code).filter(safeIdentifier):[]),12
  );
  const clauses=(Array.isArray(sentenceStructure?.sentences)?sentenceStructure.sentences:[])
    .slice(0,8).flatMap(sentence=>(Array.isArray(sentence?.clauses)?sentence.clauses:[]).slice(0,4));
  const structureCodes=unique(clauses.flatMap(structureCode),STRUCTURE_CODES,24);
  const segments=(Array.isArray(source.segments)?source.segments:[]).slice(0,4).map(segment=>({
    language:language(segment?.language_analysis?.primary_language||segment?.language_hint),
    script:scriptList(segment?.scripts)[0]||'unknown',
    confidence:confidence(segment?.language_analysis?.confidence)
  }));
  const continuity=dialogueState?.continuity||{};
  const followUp=FOLLOW_UP.has(continuity.follow_up_signal)?continuity.follow_up_signal:'none';
  const scripts=scriptList(source.scripts);
  return {
    version:MESSINHO_LINGUISTIC_CONTEXT_CONTRACT,
    language:{
      primary_language:language(source.primary_language),
      response_language:language(source.response_language||source.conversation_language_hint||source.primary_language),
      confidence:confidence(source.confidence),
      scripts:scripts.length?scripts:['unknown']
    },
    segments,
    semantic_cues:Object.fromEntries(CUE_KEYS.map(key=>[
      key,unique(mergedCues[key],CUE_VALUES[key],5)
    ])),
    grammar_finding_codes:grammarCodes,
    sentence_structure_codes:structureCodes,
    semantic_relation_types:relationTypes,
    action:{
      mode,explicit:mode!=='answer',target_language:target,
      requires_clarification:requiresClarification
    },
    dialogue:{
      follow_up_signal:followUp,
      assistant_awaiting_answer:continuity.assistant_awaiting_answer===true
    }
  };
}
