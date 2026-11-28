import { buildMessinhoLinguisticContext } from './messinho-linguistic-intelligence.js';
import { buildMessinhoDialogueState } from './messinho-dialogue-engine.js';

export const MESSINHO_SCRATCH_CONTEXT_VERSION = 'messinho-scratch-context-adapter-v1';

const LANGUAGES = new Set(['de', 'en', 'fr', 'es', 'ar', 'ar-tn']);
const SCRIPTS = new Set(['Latin', 'Arabic', 'unknown']);
const FOLLOW_UP_SIGNALS = new Set([
  'none', 'discourse_connector', 'referential_question',
  'short_reply', 'pending_question_reply'
]);
const CUE_KEYS = [
  'negation_scope_cues',
  'qualified_evaluation_cues',
  'uncertainty_cues',
  'contrast_cues'
];
const ALLOWED_CUES = {
  negation_scope_cues: new Set(['not_necessarily', 'not_yet', 'not_bad', 'not_enough', 'not_only']),
  qualified_evaluation_cues: new Set(['not_necessarily', 'not_bad', 'not_enough']),
  uncertainty_cues: new Set(['uncertainty']),
  contrast_cues: new Set(['contrast'])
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
  const linguistic = buildMessinhoLinguisticContext(message, history);
  const dialogue = buildMessinhoDialogueState({
    message,
    history,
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

  const followUp = FOLLOW_UP_SIGNALS.has(dialogue.continuity?.follow_up_signal)
    ? dialogue.continuity.follow_up_signal
    : 'none';

  return {
    version: 'messinho-linguistic-context-v1',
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
    dialogue: {
      follow_up_signal: followUp,
      assistant_awaiting_answer: dialogue.continuity?.assistant_awaiting_answer === true
    }
  };
}
