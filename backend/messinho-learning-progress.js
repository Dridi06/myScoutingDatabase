/**
 * Deterministic, read-only MESSINHO knowledge-quality and learning-progress metrics.
 *
 * This module does not write learning records, approve knowledge, train weights,
 * or infer mastery from unverified self-reports. Persistence requires a separately
 * reviewed schema, authenticated ownership model, and explicit rollout.
 */
const finite = value => typeof value === 'number' && Number.isFinite(value);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const clean = value => typeof value === 'string' ? value.trim() : '';

function sourceUrl(source) {
  try {
    const url = new URL(source?.url);
    return url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

function rightsVerified(source) {
  const rights = source?.rights && typeof source.rights === 'object' ? source.rights : source;
  return rights?.status === 'verified_permitted' &&
    rights?.ai_tdm === true &&
    rights?.commercial_use === true &&
    rights?.derivative_use === true;
}

function validityState(concept, nowMs) {
  const from = concept?.valid_from ? Date.parse(concept.valid_from) : null;
  const until = concept?.valid_until ? Date.parse(concept.valid_until) : null;
  if (from !== null && (!Number.isFinite(from) || from > nowMs)) return 'not_yet_valid';
  if (until !== null && (!Number.isFinite(until) || until <= nowMs)) return 'expired';
  return 'valid';
}

/**
 * Transparent 0-100 quality indicator. It is a review aid, never an activation
 * decision. Rights, corroboration, validity and conflicts are hard gates.
 */
export function evaluateMessinhoKnowledgeQuality(concept, { now = new Date() } = {}) {
  const row = concept && typeof concept === 'object' ? concept : {};
  const sources = Array.isArray(row.sources) ? row.sources : [];
  const claims = Array.isArray(row.claims) ? row.claims : [];
  const domains = new Set(sources.map(sourceUrl).filter(Boolean).map(url => url.hostname.toLowerCase().replace(/^www\./, '')));
  const rightsCount = sources.filter(rightsVerified).length;
  const rightsRatio = sources.length ? rightsCount / sources.length : 0;
  const corroboratedClaims = claims.filter(claim => {
    const urls = Array.isArray(claim?.source_urls) ? [...new Set(claim.source_urls.filter(url => typeof url === 'string'))] : [];
    return urls.length >= 2 && urls.every(url => sources.some(source => source.url === url && rightsVerified(source)));
  }).length;
  const claimRatio = claims.length ? corroboratedClaims / claims.length : 0;
  const nowMs = new Date(now).getTime();
  const validity = validityState(row, nowMs);
  const reviewDue = row.review_due_at ? Date.parse(row.review_due_at) : null;
  const reviewCurrent = reviewDue === null || (Number.isFinite(reviewDue) && reviewDue > nowMs);
  const completenessFields = [clean(row.domain), clean(row.title), clean(row.definition), clean(row.knowledge_level)];
  const completeness = completenessFields.filter(Boolean).length / completenessFields.length;
  const openConflicts = Array.isArray(row.conflicts)
    ? row.conflicts.filter(conflict => conflict?.status === 'open').length
    : (Number.isSafeInteger(row.open_conflict_count) && row.open_conflict_count > 0 ? row.open_conflict_count : 0);

  const components = {
    source_diversity: domains.size >= 2 ? 20 : domains.size === 1 ? 10 : 0,
    rights: Math.round(25 * rightsRatio),
    claim_corroboration: Math.round(25 * claimRatio),
    validity_and_review: validity !== 'valid' ? 0 : (reviewCurrent ? 10 : 5),
    completeness: Math.round(10 * completeness),
    conflict_free: openConflicts === 0 ? 10 : 0
  };
  const score = Object.values(components).reduce((sum, value) => sum + value, 0);
  const hardGates = {
    active: row.knowledge_status === 'active',
    rights_verified: sources.length >= 2 && rightsCount === sources.length,
    independent_sources: domains.size >= 2,
    claims_corroborated: claims.length > 0 && corroboratedClaims === claims.length,
    currently_valid: validity === 'valid',
    conflict_free: openConflicts === 0
  };
  const eligible = Object.values(hardGates).every(Boolean) && score >= 80;
  return {
    score,
    band: score >= 85 ? 'strong' : score >= 65 ? 'review' : 'insufficient',
    status: eligible ? 'eligible_for_human_review' : 'not_eligible',
    hard_gates: hardGates,
    components,
    metrics: {
      source_count: sources.length,
      independent_source_domains: domains.size,
      rights_verified_sources: rightsCount,
      claim_count: claims.length,
      corroborated_claims: corroboratedClaims,
      open_conflicts: openConflicts,
      validity,
      review_due: reviewDue !== null && Number.isFinite(reviewDue) && reviewDue <= nowMs
    },
    activation_allowed: false,
    note: 'This score supports human review only. It never activates knowledge or replaces source/legal review.'
  };
}

/**
 * Evaluate a ready prerequisite path against recent, explicitly verified
 * assessments. A self-report or unverified score never counts as mastery.
 */
export function evaluateMessinhoLearningProgress(path, assessments = [], {
  now = new Date(),
  maxAgeDays = 90,
  masteryThreshold = 80
} = {}) {
  const steps = Array.isArray(path?.steps) ? path.steps : [];
  const nowMs = new Date(now).getTime();
  const ageLimit = clamp(Number.isFinite(maxAgeDays) ? maxAgeDays : 90, 1, 3650) * 86400000;
  const threshold = clamp(Number.isFinite(masteryThreshold) ? masteryThreshold : 80, 50, 100);
  if (!path || path.ready !== true || path.status !== 'ready' || !steps.length) {
    return {
      status: 'blocked',
      ready: false,
      completion_percent: 0,
      mastered_steps: 0,
      total_steps: steps.length,
      steps: steps.map(step => ({ concept_key: clean(step?.concept_key), status: 'blocked' })),
      note: 'A complete, ready prerequisite path is required before progress can be assessed.'
    };
  }

  const latest = new Map();
  for (const attempt of Array.isArray(assessments) ? assessments : []) {
    const key = clean(attempt?.concept_key);
    const score = attempt?.score;
    const timestamp = Date.parse(attempt?.assessed_at);
    if (!key || !finite(score) || score < 0 || score > 100 || !Number.isFinite(timestamp)) continue;
    const previous = latest.get(key);
    if (!previous || timestamp > previous.timestamp) latest.set(key, { score, timestamp, verified: attempt.verified === true });
  }

  let mastered = 0;
  const evaluated = steps.map(step => {
    const key = clean(step?.concept_key);
    const attempt = latest.get(key);
    let status = 'not_started';
    let score = null;
    let assessedAt = null;
    if (attempt) {
      score = attempt.score;
      assessedAt = new Date(attempt.timestamp).toISOString();
      if (nowMs - attempt.timestamp > ageLimit || attempt.timestamp > nowMs) status = 'stale';
      else if (!attempt.verified) status = 'unverified';
      else if (attempt.score >= threshold) {
        status = 'mastered';
        mastered += 1;
      } else status = 'in_progress';
    }
    return { concept_key: key, status, score, assessed_at: assessedAt, verified: attempt?.verified === true };
  });
  const total = evaluated.length;
  const completion = total ? Math.round((mastered / total) * 100) : 0;
  return {
    status: mastered === total ? 'completed' : mastered ? 'in_progress' : 'not_started',
    ready: true,
    completion_percent: completion,
    mastered_steps: mastered,
    total_steps: total,
    mastery_threshold: threshold,
    max_assessment_age_days: Math.round(ageLimit / 86400000),
    steps: evaluated,
    note: 'Mastery counts only recent, explicitly verified assessments; this calculation does not persist learner records.'
  };
}
