/**
 * MESSINHO Language Understanding Diagnostics.
 * Produces a privacy-minimized, admin-only stage trace for one chat turn.
 * It reports component evidence and runtime readiness, never claims human-level understanding.
 */
export const MESSINHO_LANGUAGE_UNDERSTANDING_DIAGNOSTICS_VERSION = '1.0.0';

const count = value => Array.isArray(value) ? value.length : 0;
const unique = values => [...new Set((Array.isArray(values) ? values : []).filter(value => typeof value === 'string'))].slice(0, 12);

export function buildMessinhoLanguageUnderstandingTrace({
  linguisticContext = null,
  linguisticKnowledgeResult = null,
  dialogueState = null,
  continuityContext = null,
  intentEvidenceContext = null,
  inputInterpretation = null,
  cognitiveResult = null
} = {}) {
  const segments = Array.isArray(linguisticContext?.segments) ? linguisticContext.segments : [];
  const grammar = linguisticContext?.grammar_analysis || {};
  const frames = Array.isArray(linguisticContext?.semantic_frames) ? linguisticContext.semantic_frames : [];
  const relations = linguisticContext?.semantic_relations?.relations || [];
  const cues = frames.flatMap(frame => Object.entries(frame?.cues || {}).flatMap(([key, values]) =>
    (Array.isArray(values) ? values : []).map(value => key + ':' + value)
  ));
  const entries = Array.isArray(linguisticKnowledgeResult?.items) ? linguisticKnowledgeResult.items : [];
  const runtimeStatus = cognitiveResult?.status || 'not_run';
  const unavailable = runtimeStatus !== 'completed';

  return {
    version: MESSINHO_LANGUAGE_UNDERSTANDING_DIAGNOSTICS_VERSION,
    privacy: {
      source_text_included: false,
      names_or_identifiers_included: false,
      history_text_included: false
    },
    stages: {
      input_normalization: {
        status: inputInterpretation?.correction_status || 'not_reported',
        correction_applied: inputInterpretation?.correction_status === 'applied',
        confidence: inputInterpretation?.correction_confidence || null
      },
      language_detection: {
        status: linguisticContext?.status || 'not_run',
        primary_language: linguisticContext?.primary_language || null,
        response_language: linguisticContext?.response_language || null,
        confidence: Number.isFinite(linguisticContext?.confidence) ? linguisticContext.confidence : 0,
        segment_count: segments.length,
        segment_languages: unique(segments.map(item => item?.language_analysis?.primary_language || item?.language_hint))
      },
      grammar_analysis: {
        status: grammar.status || 'not_run',
        finding_count: count(grammar.findings),
        sentence_count: count(grammar.sentence_structure?.sentences)
      },
      lexical_retrieval: {
        status: linguisticKnowledgeResult?.status || 'not_run',
        matched_entries: entries.length,
        matched_languages: unique(entries.map(item => item?.language_code)),
        matched_types: unique(entries.map(item => item?.entry_type))
      },
      semantic_analysis: {
        frame_count: frames.length,
        cue_candidates: unique(cues),
        relation_candidates: unique(relations.map(item => item?.type)),
        relation_count: count(relations),
        scope: 'bounded_candidates_not_verified_meaning'
      },
      dialogue: {
        question_form: ['direct', 'indirect'].includes(linguisticContext?.signals?.question_form)
          ? linguisticContext.signals.question_form : 'none',
        follow_up_signal: dialogueState?.continuity?.follow_up_signal || 'none',
        assistant_awaiting_answer: dialogueState?.continuity?.assistant_awaiting_answer === true,
        clarification_status: dialogueState?.continuity?.clarification_reply?.status || 'none',
        continuity_relation: continuityContext?.relation || null,
        referent_candidate_count: count(continuityContext?.referent_candidates)
      },
      intent_evidence: {
        status: intentEvidenceContext?.status || 'not_run',
        suggested_intent: intentEvidenceContext?.suggested_intent || null,
        candidate_count: count(intentEvidenceContext?.candidates),
        conflict: intentEvidenceContext?.conflict === true
      },
      own_model_runtime: {
        status: runtimeStatus,
        error_code: cognitiveResult?.error_code || null,
        provider_independent: cognitiveResult?.provider_independent === true,
        model_runtime: cognitiveResult?.model_runtime || 'messinho-scratch'
      }
    },
    overall_status: unavailable ? 'linguistic_analysis_available_model_runtime_unavailable' : 'local_model_turn_completed',
    interpretation_limit: 'This trace measures pipeline coverage and bounded signals. It does not prove that the model understood the full meaning or generated a correct answer.'
  };
}
