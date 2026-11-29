import { buildMessinhoLinguisticContext } from './messinho-linguistic-intelligence.js';
import { buildMessinhoDialogueState, buildMessinhoSafeDialogueHistory } from './messinho-dialogue-engine.js';

export const MESSINHO_SCRATCH_CONTEXT_VERSION = 'messinho-linguistic-context-v5';

const LANGUAGES = new Set(['de', 'en', 'fr', 'es', 'ar', 'ar-tn']);
const SCRIPTS = new Set(['Latin', 'Arabic', 'unknown']);
const ACTION_MODES = new Set(['answer', 'translate', 'correct', 'explain', 'rephrase']);
const SEMANTIC_RELATIONS = new Set(['qualification_candidate', 'contrast_candidate', 'concept_recurrence_candidate', 'causal_candidate', 'conditional_candidate', 'comparative_candidate', 'temporal_candidate']);
const SEMANTIC_CONCEPTS = new Set(['player_readiness', 'performance_quality', 'development', 'capability', 'availability']);
const CLAUSE_TYPES = new Set(['main_or_initial', 'subordinate', 'coordinate', 'unclassified']);
const ORDER_PATTERNS = new Set(['verb_not_detected', 'verb_detected_subject_uncertain', 'subject_before_verb_candidate', 'verb_before_subject_candidate']);
const WORD_ORDER_EVIDENCE = new Set(['insufficient_lexical_evidence', 'finite_verb_final_candidate', 'subordinate_verb_position_uncertain', 'subject_verb_order_candidate', 'noncanonical_subject_verb_order_candidate', 'verb_subject_order_candidate']);
const QUESTION_FORMS = new Set(['none', 'direct', 'indirect']);
const FOLLOW_UP_SIGNALS = new Set([
  'none', 'discourse_connector', 'referential_question',
  'short_reply', 'pending_question_reply'
]);
const CUE_KEYS = [
  'negation_scope_cues',
  'qualified_evaluation_cues',
  'uncertainty_cues',
  'contrast_cues',
  'causal_cues',
  'conditional_cues',
  'comparative_cues',
  'temporal_cues'
];
const ALLOWED_CUES = {
  negation_scope_cues: new Set(['not_necessarily', 'not_yet', 'not_bad', 'not_enough', 'not_only']),
  qualified_evaluation_cues: new Set(['not_necessarily', 'not_bad', 'not_enough']),
  uncertainty_cues: new Set(['uncertainty']),
  contrast_cues: new Set(['contrast']),
  causal_cues: new Set(['causal']),
  conditional_cues: new Set(['conditional']),
  comparative_cues: new Set(['comparative']),
  temporal_cues: new Set(['temporal'])
};

function uniqueBounded(values, allowed, limit) {
  return [...new Set((Array.isArray(values) ? values : [])
    .filter(value => typeof value === 'string' && allowed.has(value)))].slice(0, limit);
}

function collectCueValues(linguistic, key) {
  return (Array.isArray(linguistic?.semantic_frames) ? linguistic.semantic_frames : [])
    .flatMap(frame => Array.isArray(frame?.cues?.[key]) ? frame.cues[key] : []);
}

/**
 * Reuses the existing deterministic language and dialogue engines and maps
 * only bounded metadata into the scratch-model contract. Source text, history,
 * player records, permissions and free-form instructions are never serialized.
 */
export function buildMessinhoScratchLinguisticContext(message, history = [], userRole = 'scout') {
  const safeHistory=buildMessinhoSafeDialogueHistory(history,{limit:60});
  const linguistic = buildMessinhoLinguisticContext(message, safeHistory);
  const dialogue = buildMessinhoDialogueState({
    message,
    history:safeHistory,
    userRole,
    linguisticContext: linguistic
  });

  const primary = LANGUAGES.has(linguistic.primary_language) ? linguistic.primary_language : null;
  const response = LANGUAGES.has(linguistic.response_language) ? linguistic.response_language : primary;
  const scripts = uniqueBounded(linguistic.scripts, SCRIPTS, 2);
  const segments = (Array.isArray(linguistic.segments) ? linguistic.segments : [])
    .slice(0, 4)
    .map(segment => ({
      language: LANGUAGES.has(segment?.language_analysis?.primary_language)
        ? segment.language_analysis.primary_language
        : (LANGUAGES.has(segment?.language_hint) ? segment.language_hint : null),
      script: uniqueBounded(segment?.scripts, SCRIPTS, 1)[0] || 'unknown',
      confidence: Number.isFinite(segment?.language_analysis?.confidence)
        ? Math.max(0, Math.min(1, segment.language_analysis.confidence))
        : 0
    }));

  const semantic_cues = Object.fromEntries(CUE_KEYS.map(key => [
    key,
    uniqueBounded(collectCueValues(linguistic, key), ALLOWED_CUES[key], 5)
  ]));

  const grammar_findings = Array.isArray(linguistic.grammar_analysis?.findings)
    ? linguistic.grammar_analysis.findings
    : [];
  const grammar_finding_codes = [...new Set(grammar_findings
    .map(item => item?.code)
    .filter(code => typeof code === 'string' && /^[A-Za-z0-9_-]{1,80}$/u.test(code)))].slice(0, 12);

  const structure = linguistic.grammar_analysis?.sentence_structure;
  const sentence_structure_codes = [];
  for (const sentence of Array.isArray(structure?.sentences) ? structure.sentences.slice(0, 8) : []) {
    for (const clause of Array.isArray(sentence?.clauses) ? sentence.clauses.slice(0, 8) : []) {
      if (CLAUSE_TYPES.has(clause?.clause_type)) sentence_structure_codes.push(`clause_${clause.clause_type}`);
      if (ORDER_PATTERNS.has(clause?.order_pattern)) sentence_structure_codes.push(`order_${clause.order_pattern}`);
      if (WORD_ORDER_EVIDENCE.has(clause?.word_order_evidence)) sentence_structure_codes.push(`word_${clause.word_order_evidence}`);
    }
  }
  const semanticConceptTypes = uniqueBounded(
    (Array.isArray(linguistic.semantic_frames) ? linguistic.semantic_frames : [])
      .flatMap(frame => Array.isArray(frame?.concepts) ? frame.concepts : []),
    SEMANTIC_CONCEPTS, 10
  );
  const relationTypes = uniqueBounded(
    (Array.isArray(linguistic.semantic_relations?.relations) ? linguistic.semantic_relations.relations : [])
      .map(item => item?.type), SEMANTIC_RELATIONS, 8
  );
  const action = linguistic.action || {};
  const actionMode = ACTION_MODES.has(action.mode) ? action.mode : 'answer';
  const targetLanguage = LANGUAGES.has(action.target_language) ? action.target_language : null;

  const followUp = FOLLOW_UP_SIGNALS.has(dialogue.continuity?.follow_up_signal)
    ? dialogue.continuity.follow_up_signal
    : 'none';

  return {
    version: MESSINHO_SCRATCH_CONTEXT_VERSION,
    language: {
      primary_language: primary,
      response_language: response,
      confidence: Number.isFinite(linguistic.confidence)
        ? Math.max(0, Math.min(1, linguistic.confidence))
        : 0,
      scripts
    },
    segments,
    semantic_cues,
    grammar_finding_codes,
    sentence_structure_codes: [...new Set(sentence_structure_codes)].slice(0, 24),
    semantic_concept_types: semanticConceptTypes,
    semantic_relation_types: relationTypes,
    action: {
      mode: actionMode,
      explicit: action.explicit === true,
      target_language: targetLanguage,
      requires_clarification: action.requires_clarification === true
    },
    dialogue: {
      follow_up_signal: followUp,
      assistant_awaiting_answer: dialogue.continuity?.assistant_awaiting_answer === true,
      question_form: QUESTION_FORMS.has(linguistic.signals?.question_form)
        ? linguistic.signals.question_form
        : 'none'
    }
  };
}
