/**
 * MESSINHO Context Intelligence — prioritized, source-attributed turn context.
 * Candidate context only: no facts are verified, no memory is persisted, and no
 * permission or action is granted by this module.
 */
import { isSensitiveMessinhoMemoryText } from './messinho-sensitive-context.js';

export const MESSINHO_CONTEXT_INTELLIGENCE_VERSION = '1.2.0';

const MAX_TEXT = 260;
const MAX_TURNS = 12;
const MAX_CANDIDATES = 5;
const clean = (value, max = MAX_TEXT) => String(value ?? '')
  .replace(/[\u0000-\u001f\u007f]/gu, ' ').replace(/\s+/gu, ' ').trim().slice(0, max);
const safeRole = role => role === 'assistant' ? 'assistant' : role === 'user' ? 'user' : null;
const safeTurn = item => {
  const role = safeRole(item?.role);
  const text = clean(item?.text, MAX_TEXT);
  return role && text && !isSensitiveMessinhoMemoryText(text) ? { role, text } : null;
};
// Derived historical candidates can arrive through several independently
// built context channels. Apply the same privacy boundary to every text field,
// not only to raw history turns.
const safeCandidate = (value, max = MAX_TEXT) => {
  if (typeof value !== 'string') return null;
  const text = clean(value, max);
  return text && !isSensitiveMessinhoMemoryText(text) ? text : null;
};

export function buildMessinhoContextIntelligence({
  message, history = [], dialogueState = null, clarificationContinuity = null,
  conversationContinuityContext = null, conversationMemoryContext = null,
  entityResolution = null, discourseReferences = null, reasoningContext = null, intentEvidenceContext = null
} = {}) {
  const current = clean(message, 1200);
  const turns = (Array.isArray(history) ? history : []).slice(-MAX_TURNS).map(safeTurn).filter(Boolean);
  const latestUser = [...turns].reverse().find(item => item.role === 'user') || null;
  const latestAssistant = [...turns].reverse().find(item => item.role === 'assistant') || null;
  const relation = ['new_topic', 'correction', 'follow_up', 'standalone'].includes(conversationContinuityContext?.relation)
    ? conversationContinuityContext.relation : 'standalone';
  const clarificationStatus = ['none','likely_answer','ambiguous','candidate_answer','new_topic','missing_goal'].includes(clarificationContinuity?.status)
    ? clarificationContinuity.status : 'none';
  const dialogueContinuity = dialogueState?.continuity || {};
  const memoryFrame = conversationMemoryContext?.active_frame || {};
  const inheritedTopic = safeCandidate(memoryFrame.active_topic_candidate, 360)
    || safeCandidate(conversationContinuityContext?.active_topic_candidate, 360)
    || safeCandidate(dialogueContinuity.prior_user_goal_candidate, 360)
    || safeCandidate(latestUser?.text, 360)
    || safeCandidate(current, 360);
  const activeTopic = relation === 'new_topic' || relation === 'correction'
    ? current || null
    : inheritedTopic;
  // A new topic invalidates the prior assistant question even if the bounded
  // dialogue state still contains it as historical evidence.
  const pendingQuestionCandidate = relation === 'new_topic' || clarificationStatus === 'new_topic'
    ? null
    : clarificationContinuity?.question || dialogueContinuity.pending_question?.text ||
      dialogueContinuity.pending_assistant_question || memoryFrame.pending_question?.question || null;
  const pendingQuestion = safeCandidate(pendingQuestionCandidate, 220);
  const unresolvedQuestion = ['ambiguous','candidate_answer'].includes(clarificationStatus)
    ? clean(pendingQuestion, 220) : null;
  const openQuestions = [];
  if (pendingQuestion && clarificationStatus !== 'new_topic') {
    openQuestions.push({
      text: clean(pendingQuestion, 220),
      status: clarificationStatus === 'ambiguous' ? 'ambiguous'
        : clarificationStatus === 'candidate_answer' ? 'candidate_answer_received'
          : clarificationStatus === 'likely_answer' ? 'answer_candidate_received' : 'awaiting_answer',
      source: 'prior_assistant_question',
      requires_confirmation: ['ambiguous','candidate_answer','likely_answer'].includes(clarificationStatus)
    });
  }
  if (unresolvedQuestion && !openQuestions.some(item => item.text === unresolvedQuestion)) {
    openQuestions.push({ text: unresolvedQuestion, status: 'unresolved', source: 'clarification_continuity', requires_confirmation: true });
  }
  const userCandidates = turns.filter(item => item.role === 'user')
    .slice(-MAX_CANDIDATES).map(item => ({ text: item.text, source: 'user_message', authority: 'user_assertion_not_verified' }));
  const assistantCandidates = turns.filter(item => item.role === 'assistant')
    .slice(-MAX_CANDIDATES).map(item => ({ text: item.text, source: 'assistant_message', authority: 'assistant_claim_not_user_fact' }));
  const explicitAnswers = Array.isArray(clarificationContinuity?.applied_answers)
    ? clarificationContinuity.applied_answers.slice(-4).map(text => safeCandidate(text, 120)).filter(Boolean) : [];
  const safeEntityType = value => ['player','club','team'].includes(value) ? value : null;
  const safeEntityId = value => {
    if (Number.isSafeInteger(value) && value >= 0) return value;
    if (typeof value !== 'string') return null;
    const id = value.trim();
    return /^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/u.test(id) ? id : null;
  };
  const entity = entityResolution && typeof entityResolution === 'object' ? {
    status: ['resolved','ambiguous','unresolved','not_applicable'].includes(entityResolution.status) ? entityResolution.status : 'not_applicable',
    reference_type: ['player','club','team','multiple','club_or_team','unknown'].includes(entityResolution.reference_type)
      ? entityResolution.reference_type : null,
    entity: entityResolution.entity ? {
      entity_type: safeEntityType(entityResolution.entity.entity_type),
      name: safeCandidate(entityResolution.entity.name, 100) || '',
      id: safeEntityId(entityResolution.entity.id)
    } : null,
    candidates: Array.isArray(entityResolution.candidates) ? entityResolution.candidates.slice(0, 4).map(item => ({
      entity_type: safeEntityType(item?.entity_type), name: safeCandidate(item?.name, 100) || '', id: safeEntityId(item?.id)
    })) : [],
    confidence: Number.isFinite(entityResolution.confidence) ? Math.max(0, Math.min(1, entityResolution.confidence)) : 0,
    reason: safeCandidate(entityResolution.reason, 100) || ''
  } : null;
  const discourse = discourseReferences && typeof discourseReferences === 'object' ? {
    version: clean(discourseReferences.version, 40) || null,
    status: ['reference_candidates_found','no_reference_candidates'].includes(discourseReferences.status)
      ? discourseReferences.status : 'no_reference_candidates',
    links: Array.isArray(discourseReferences.links) ? discourseReferences.links.slice(0, 8).map(item => ({
      reference: {
        phrase: safeCandidate(item?.reference?.phrase, 40) || '',
        kind: ['pronoun_reference_candidate','ellipsis_reference_candidate'].includes(item?.reference?.kind) ? item.reference.kind : null,
        segment_index: Number.isInteger(item?.reference?.segment_index) ? Math.max(0, Math.min(20, item.reference.segment_index)) : null,
        language_id: ['de','en','fr','es','ar','ar-tn'].includes(item?.reference?.language_id) ? item.reference.language_id : null
      },
      antecedent_candidates: Array.isArray(item?.antecedent_candidates) ? item.antecedent_candidates.slice(0, 5).map(candidate => ({
        phrase: safeCandidate(candidate?.phrase, 40) || '',
        segment_index: Number.isInteger(candidate?.segment_index) ? Math.max(0, Math.min(20, candidate.segment_index)) : null,
        language_id: ['de','en','fr','es','ar','ar-tn'].includes(candidate?.language_id) ? candidate.language_id : null,
        chain_depth: Number.isInteger(candidate?.chain_depth) ? Math.max(0, Math.min(MAX_TURNS, candidate.chain_depth)) : 0,
        via_reference: candidate?.via_reference === true,
        latest_anchor_segment_index: Number.isInteger(candidate?.latest_anchor_segment_index)
          ? Math.max(0, Math.min(20, candidate.latest_anchor_segment_index))
          : null
      })) : [],
      status: ['single_antecedent_candidate','ambiguous_antecedent_candidates','unresolved_no_supported_antecedent'].includes(item?.status)
        ? item.status : 'unresolved_no_supported_antecedent',
      identity_resolved: false
    })) : [],
    identity_resolved: false,
    source_text_preserved: true
  } : null;
  const intent = intentEvidenceContext && typeof intentEvidenceContext === 'object' ? {
    status: ['conflicting_candidates','clarification_pending','candidate_detected','conversation_default'].includes(intentEvidenceContext.status)
      ? intentEvidenceContext.status : null,
    candidate: ['memory_save','memory_recall','engineering','scouting','general_research','conversation'].includes(intentEvidenceContext.suggested_intent)
      ? intentEvidenceContext.suggested_intent : null,
    domains: Array.isArray(intentEvidenceContext.domains)
      ? [...new Set(intentEvidenceContext.domains.filter(value => ['football','science','finance','software'].includes(value)))].slice(0, 4)
      : [],
    conflict: intentEvidenceContext.conflict === true
  } : null;
  const correction = relation === 'correction' ? {
    detected: true, current_user_correction: current,
    supersedes: 'contradicted_prior_interpretation_only',
    source: 'current_user_message'
  } : { detected: false, current_user_correction: null, supersedes: null, source: null };
  const topicChange = relation === 'new_topic';
  const constraintCandidates = explicitAnswers.map(text => ({
    text, source: 'user_reply_to_pending_question', status: 'candidate_not_verified'
  }));
  return {
    version: MESSINHO_CONTEXT_INTELLIGENCE_VERSION,
    priority_order: [
      'current_user_message',
      'explicit_user_correction_or_topic_change',
      'unresolved_clarification',
      'confirmed_application_authorization',
      'grounded_entity_resolution',
      'recent_user_stated_context',
      'assistant_context_as_hypothesis_only'
    ],
    current_turn: { message: current, intent_candidate: intent },
    conversation: {
      relation, active_topic_candidate: activeTopic,
      topic_changed: topicChange, correction,
      follow_up_likely: dialogueContinuity.follow_up_likely === true && !topicChange,
      pending_question: pendingQuestion ? clean(pendingQuestion, 220) : null
    },
    open_questions: openQuestions.slice(0, 3),
    confirmed_user_constraints: [],
    user_constraint_candidates: constraintCandidates.slice(0, 4),
    entity_reference: entity,
    discourse_reference_candidates: discourse,
    source_attribution: {
      user_context_candidates: userCandidates,
      assistant_context_candidates: assistantCandidates,
      latest_user_message: latestUser?.text || null,
      latest_assistant_message: latestAssistant?.text || null
    },
    policy: 'Candidate context only. User statements are attributed but not independently verified. Assistant statements are never user facts. Confirmed user constraints remain empty unless a dedicated confirmation source supplies them. A correction supersedes only the contradicted interpretation. A new topic carries no prior task filters. Authorization is enforced separately by server-side controls.',
    bounded: true
  };
}
