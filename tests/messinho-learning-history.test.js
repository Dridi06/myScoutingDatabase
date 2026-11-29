import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeMessinhoLearningAssessmentInput,
  buildMessinhoLearningProgressFromHistory,
  verifyMessinhoLearningAssessment,
  buildMessinhoLearningIdempotencyScope
} from '../backend/messinho-learning-history.js';

const now = new Date('2026-11-29T12:00:00.000Z');
const validInput = {
  concept_key: 'math.matrix',
  assessment_type: 'knowledge_check',
  score: 88.25,
  rubric_results: { accuracy: 90, method: true },
  rubric_version: 'math-v1',
  idempotency_key: 'request_123456'
};
const allowedRubricKeys = ['accuracy', 'method'];

test('normalizes valid client input into a pending server-owned event', () => {
  const result = normalizeMessinhoLearningAssessmentInput(validInput, { now, allowedRubricKeys });
  assert.equal(result.ok, true);
  assert.equal(result.record.score, 88.25);
  assert.equal(result.record.assessed_at, now.toISOString());
  assert.equal(result.record.verification_status, 'pending');
  assert.equal(result.record.verified_at, null);
  assert.equal('owner_id' in result.record, false);
});

test('rejects client attempts to set ownership, verification or server timestamps', () => {
  for (const field of ['owner_id', 'verified', 'verification_status', 'verification_method', 'verified_by', 'verified_at', 'created_at', 'expires_at', 'assessed_at']) {
    const result = normalizeMessinhoLearningAssessmentInput({ ...validInput, [field]: field === 'verified' ? true : 'forged' }, { now, allowedRubricKeys });
    assert.equal(result.ok, false, field);
    assert.ok(result.errors.includes('server_managed_field'), field);
  }
});

test('rejects unknown fields, invalid score, type, concept and idempotency key', () => {
  assert.ok(normalizeMessinhoLearningAssessmentInput({ ...validInput, prompt: 'raw answer' }, { now, allowedRubricKeys }).errors.includes('unknown_field'));
  assert.ok(normalizeMessinhoLearningAssessmentInput({ ...validInput, score: 101 }, { now, allowedRubricKeys }).errors.includes('invalid_score'));
  assert.ok(normalizeMessinhoLearningAssessmentInput({ ...validInput, assessment_type: 'self_approval' }, { now, allowedRubricKeys }).errors.includes('invalid_assessment_type'));
  assert.ok(normalizeMessinhoLearningAssessmentInput({ ...validInput, assessment_type: 'admin_review' }, { now, allowedRubricKeys }).errors.includes('invalid_assessment_type'));
  assert.ok(normalizeMessinhoLearningAssessmentInput({ ...validInput, concept_key: '../admin' }, { now, allowedRubricKeys }).errors.includes('invalid_concept_key'));
  assert.ok(normalizeMessinhoLearningAssessmentInput({ ...validInput, idempotency_key: 'x' }, { now, allowedRubricKeys }).errors.includes('invalid_idempotency_key'));
});

test('rejects unapproved rubric keys, free-text values and oversized rubric payloads', () => {
  assert.ok(normalizeMessinhoLearningAssessmentInput({ ...validInput, rubric_results: { private_note: 'personal data' } }, { now, allowedRubricKeys }).errors.includes('unknown_rubric_key'));
  assert.ok(normalizeMessinhoLearningAssessmentInput({ ...validInput, rubric_results: { accuracy: 'excellent' } }, { now, allowedRubricKeys }).errors.includes('invalid_rubric_value'));
  assert.ok(normalizeMessinhoLearningAssessmentInput({ ...validInput, rubric_results: { accuracy: 90 } }, { now, allowedRubricKeys, maxRubricBytes: 8 }).errors.includes('rubric_too_large'));
});

test('history adapter enforces owner, verification, timestamps and expiry', () => {
  const history = [
    { owner_id: 'user-a', concept_key: 'root', score: 90, verification_status: 'verified', verified_at: '2026-11-28T10:00:00Z', assessed_at: '2026-11-28T09:00:00Z' },
    { owner_id: 'user-b', concept_key: 'foreign', score: 100, verification_status: 'verified', verified_at: '2026-11-28T10:00:00Z', assessed_at: '2026-11-28T09:00:00Z' },
    { owner_id: 'user-a', concept_key: 'pending', score: 100, verification_status: 'pending', assessed_at: '2026-11-29T11:00:00Z' },
    { owner_id: 'user-a', concept_key: 'expired', score: 100, verification_status: 'verified', verified_at: '2026-11-28T10:00:00Z', assessed_at: '2026-11-28T09:00:00Z', expires_at: '2026-11-29T11:00:00Z' },
    { owner_id: 'user-a', concept_key: 'future', score: 100, verification_status: 'verified', verified_at: '2026-11-29T13:00:00Z', assessed_at: '2026-11-29T12:30:00Z' }
  ];
  const result = buildMessinhoLearningProgressFromHistory({}, history, { ownerId: 'user-a', now });
  assert.equal(result.ok, true);
  assert.deepEqual(result.assessments.map(row => row.concept_key), ['root']);
  assert.equal(result.owner_scoped, true);
  assert.equal(result.read_only, true);
});

test('fails closed without an authenticated owner or valid clock', () => {
  assert.equal(buildMessinhoLearningProgressFromHistory({}, [], { now }).ok, false);
  assert.equal(buildMessinhoLearningProgressFromHistory({}, [], { ownerId: 'user-a', now: 'invalid' }).ok, false);
});

test('a later pending event does not replace an earlier verified event', () => {
  const result = buildMessinhoLearningProgressFromHistory({}, [
    { owner_id: 'user-a', concept_key: 'root', score: 85, verification_status: 'verified', verified_at: '2026-11-28T10:00:00Z', assessed_at: '2026-11-28T09:00:00Z' },
    { owner_id: 'user-a', concept_key: 'root', score: 20, verification_status: 'pending', assessed_at: '2026-11-29T11:00:00Z' }
  ], { ownerId: 'user-a', now });
  assert.deepEqual(result.assessments, [{ concept_key: 'root', score: 85, verified: true, assessed_at: '2026-11-28T09:00:00Z' }]);
});


test('only an approved server-loaded admin profile can approve an assessment', () => {
  const pending = { id: 'assessment-1', verification_status: 'pending', rubric_version: 'math-v1' };
  const denied = verifyMessinhoLearningAssessment({
    assessment: pending,
    method: 'approved_admin',
    reviewerProfile: { id: 'user-scout', role: 'scout', approved: true, approval_status: 'approved' },
    now
  });
  assert.equal(denied.ok, false);
  assert.equal(denied.error, 'approved_admin_required');

  const approved = verifyMessinhoLearningAssessment({
    assessment: pending,
    method: 'approved_admin',
    reviewerProfile: { id: 'user-admin', role: 'admin', approved: true, approval_status: 'approved' },
    now
  });
  assert.equal(approved.ok, true);
  assert.equal(approved.record.verification_status, 'verified');
  assert.equal(approved.record.verified_by, 'user-admin');
  assert.equal(approved.record.verified_at, now.toISOString());
});

test('deterministic verification requires a completed server evaluation for the exact rubric version', () => {
  const pending = { id: 'assessment-2', verification_status: 'pending', rubric_version: 'math-v1' };
  assert.equal(verifyMessinhoLearningAssessment({
    assessment: pending,
    method: 'deterministic_rubric',
    rubricEvaluation: { execution_context: 'client', status: 'completed', passed: true, rubric_version: 'math-v1' },
    now
  }).ok, false);
  assert.equal(verifyMessinhoLearningAssessment({
    assessment: pending,
    method: 'deterministic_rubric',
    rubricEvaluation: { execution_context: 'server', status: 'completed', passed: true, rubric_version: 'other-v2' },
    now
  }).ok, false);
  const accepted = verifyMessinhoLearningAssessment({
    assessment: pending,
    method: 'deterministic_rubric',
    rubricEvaluation: { execution_context: 'server', status: 'completed', passed: true, rubric_version: 'math-v1' },
    now
  });
  assert.equal(accepted.ok, true);
  assert.equal(accepted.record.verified_by, null);
});

test('idempotency scope is unique to an owner and rejects malformed keys', () => {
  assert.deepEqual(buildMessinhoLearningIdempotencyScope('user-a', 'request_123456'), {
    owner_id: 'user-a', idempotency_key: 'request_123456'
  });
  assert.notDeepEqual(
    buildMessinhoLearningIdempotencyScope('user-a', 'request_123456'),
    buildMessinhoLearningIdempotencyScope('user-b', 'request_123456')
  );
  assert.equal(buildMessinhoLearningIdempotencyScope('', 'request_123456'), null);
});
