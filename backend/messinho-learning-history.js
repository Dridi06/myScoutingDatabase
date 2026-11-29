/**
 * Safe boundary helpers for MESSINHO learning-assessment history.
 *
 * These functions validate untrusted assessment submissions and adapt trusted,
 * owner-scoped persisted events to the existing read-only progress evaluator.
 * They do not persist data, authenticate users, approve assessments, or train models.
 */

const ALLOWED_INPUT_KEYS = new Set([
  'concept_key',
  'assessment_type',
  'score',
  'rubric_results',
  'rubric_version',
  'idempotency_key'
]);
const FORBIDDEN_CLIENT_KEYS = new Set([
  'owner_id',
  'verified',
  'verification_status',
  'verification_method',
  'verified_by',
  'verified_at',
  'created_at',
  'expires_at',
  'assessed_at'
]);
const CLIENT_ASSESSMENT_TYPES = new Set(['knowledge_check', 'practical_task']);
const clean = value => typeof value === 'string' ? value.trim() : '';
const finite = value => typeof value === 'number' && Number.isFinite(value);

function fail(...errors) {
  return { ok: false, record: null, errors };
}

function rubricByteLength(value) {
  try {
    return new TextEncoder().encode(JSON.stringify(value)).length;
  } catch {
    return Infinity;
  }
}

/**
 * Normalize a client submission into a server-owned pending event.
 * The caller must derive owner_id from its authenticated server context and
 * must never treat this pending record as verified.
 */
export function normalizeMessinhoLearningAssessmentInput(input, {
  now = new Date(),
  allowedRubricKeys = [],
  maxRubricBytes = 8192
} = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return fail('invalid_input');
  const keys = Object.keys(input);
  if (keys.some(key => FORBIDDEN_CLIENT_KEYS.has(key))) return fail('server_managed_field');
  if (keys.some(key => !ALLOWED_INPUT_KEYS.has(key))) return fail('unknown_field');

  const conceptKey = clean(input.concept_key);
  if (!/^[a-z0-9][a-z0-9._:-]{1,127}$/i.test(conceptKey)) return fail('invalid_concept_key');
  if (!CLIENT_ASSESSMENT_TYPES.has(input.assessment_type)) return fail('invalid_assessment_type');
  if (!finite(input.score) || input.score < 0 || input.score > 100) return fail('invalid_score');

  const rubric = input.rubric_results;
  if (!rubric || typeof rubric !== 'object' || Array.isArray(rubric)) return fail('invalid_rubric');
  const permitted = new Set((Array.isArray(allowedRubricKeys) ? allowedRubricKeys : []).filter(key => typeof key === 'string'));
  const rubricKeys = Object.keys(rubric);
  if (!rubricKeys.length || rubricKeys.some(key => !permitted.has(key))) return fail('unknown_rubric_key');
  if (rubricKeys.some(key => !/^[a-z][a-z0-9_]{0,63}$/.test(key))) return fail('invalid_rubric_key');
  if (rubricKeys.some(key => !(typeof rubric[key] === 'boolean' || (finite(rubric[key]) && rubric[key] >= 0 && rubric[key] <= 100)))) {
    return fail('invalid_rubric_value');
  }
  const rubricBytes = rubricByteLength(rubric);
  const rubricLimit = finite(maxRubricBytes) ? Math.min(8192, Math.max(1, maxRubricBytes)) : 8192;\n  if (rubricBytes > rubricLimit) return fail('rubric_too_large');

  const rubricVersion = clean(input.rubric_version);
  if (!/^[a-z0-9][a-z0-9._-]{0,63}$/i.test(rubricVersion)) return fail('invalid_rubric_version');
  const idempotencyKey = clean(input.idempotency_key);
  if (!/^[a-z0-9_-]{8,128}$/i.test(idempotencyKey)) return fail('invalid_idempotency_key');

  const timestamp = new Date(now).getTime();
  if (!Number.isFinite(timestamp)) return fail('invalid_server_time');

  return {
    ok: true,
    errors: [],
    record: {
      concept_key: conceptKey,
      assessment_type: input.assessment_type,
      score: Math.round(input.score * 100) / 100,
      rubric_results: { ...rubric },
      rubric_version: rubricVersion,
      idempotency_key: idempotencyKey,
      assessed_at: new Date(timestamp).toISOString(),
      verification_status: 'pending',
      verification_method: null,
      verified_by: null,
      verified_at: null
    }
  };
}

/**
 * Convert persisted history to the legacy progress evaluator's narrow input.
 * Only events belonging to the authenticated owner, verified by the server,
 * not expired, and not future-dated are eligible. Unverified later attempts
 * cannot shadow an earlier verified result.
 */
export function buildMessinhoLearningProgressFromHistory(path, history = [], {
  ownerId,
  now = new Date()
} = {}) {
  const nowMs = new Date(now).getTime();
  if (!clean(ownerId) || !Number.isFinite(nowMs)) {
    return { ok: false, assessments: [], error: 'authenticated_owner_and_valid_time_required' };
  }
  const assessments = [];
  for (const event of Array.isArray(history) ? history : []) {
    if (!event || event.owner_id !== ownerId || event.verification_status !== 'verified') continue;
    if (!finite(event.score) || event.score < 0 || event.score > 100) continue;
    const assessedAt = Date.parse(event.assessed_at);
    const verifiedAt = Date.parse(event.verified_at);
    const expiresAt = event.expires_at ? Date.parse(event.expires_at) : NaN;
    if (!Number.isFinite(assessedAt) || assessedAt > nowMs) continue;
    if (!Number.isFinite(verifiedAt) || verifiedAt > nowMs) continue;
    if (event.expires_at && (!Number.isFinite(expiresAt) || expiresAt <= nowMs)) continue;
    if (!clean(event.concept_key)) continue;
    assessments.push({
      concept_key: event.concept_key,
      score: event.score,
      verified: true,
      assessed_at: event.assessed_at
    });
  }
  return { ok: true, assessments, owner_scoped: true, read_only: true };
}
