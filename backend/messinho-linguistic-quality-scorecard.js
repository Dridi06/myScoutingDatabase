import { buildMessinhoScratchLinguisticContext } from './messinho-scratch-context-adapter.js';

export const MESSINHO_LINGUISTIC_QUALITY_VERSION = 'messinho-linguistic-quality-v1';

function addCheck(dimensions, failures, fixtureId, dimension, passed, detail) {
  const bucket = dimensions[dimension] || (dimensions[dimension] = { passed: 0, total: 0 });
  bucket.total += 1;
  if (passed) bucket.passed += 1;
  else failures.push({ fixture_id: fixtureId, dimension, detail });
}

function checkBounds(context) {
  return context.segments.length <= 4 &&
    context.grammar_finding_codes.length <= 12 &&
    context.sentence_structure_codes.length <= 24 &&
    context.semantic_relation_types.length <= 8 &&
    Object.values(context.semantic_cues).every(values => Array.isArray(values) && values.length <= 5);
}

/**
 * Scores reviewed fixtures against the deterministic backend linguistic engines.
 * Expected values are explicit evaluation annotations, not labels inferred from
 * the engine itself. This scorecard is separate from token loss/perplexity.
 */
export function evaluateMessinhoLinguisticQuality(fixtures) {
  if (!Array.isArray(fixtures) || fixtures.length === 0) {
    throw new TypeError('at least one reviewed linguistic fixture is required');
  }

  const dimensions = {};
  const failures = [];
  let fixtureCount = 0;

  for (const fixture of fixtures) {
    if (!fixture || typeof fixture.id !== 'string' || !fixture.id.trim() ||
        typeof fixture.input !== 'string' || !fixture.input.trim() ||
        !fixture.expected || typeof fixture.expected !== 'object') {
      throw new TypeError('each fixture requires id, input and expected annotations');
    }
    fixtureCount += 1;
    const context = buildMessinhoScratchLinguisticContext(
      fixture.input,
      Array.isArray(fixture.history) ? fixture.history : [],
      typeof fixture.user_role === 'string' ? fixture.user_role : 'scout'
    );
    const expected = fixture.expected;

    if (Object.hasOwn(expected, 'language')) {
      addCheck(dimensions, failures, fixture.id, 'language_detection',
        context.language.primary_language === expected.language, 'primary language mismatch');
    }
    if (Object.hasOwn(expected, 'response_language')) {
      addCheck(dimensions, failures, fixture.id, 'response_language',
        context.language.response_language === expected.response_language, 'response language mismatch');
    }
    if (Object.hasOwn(expected, 'script')) {
      addCheck(dimensions, failures, fixture.id, 'script_detection',
        context.language.scripts.includes(expected.script), 'script evidence missing');
    }
    if (Array.isArray(expected.segment_languages)) {
      const actualLanguages = new Set(context.segments.map(segment => segment.language).filter(Boolean));
      for (const language of expected.segment_languages) {
        addCheck(dimensions, failures, fixture.id, 'code_switching',
          actualLanguages.has(language), 'language segment missing: ' + language);
      }
    }
    if (Array.isArray(expected.sentence_structure_any)) {
      const hasExpectedStructure = expected.sentence_structure_any.some(code =>
        context.sentence_structure_codes.includes(code));
      addCheck(dimensions, failures, fixture.id, 'sentence_structure_evidence',
        hasExpectedStructure, 'expected sentence-structure evidence missing');
    }
    if (Array.isArray(expected.semantic_relation_types)) {
      for (const relation of expected.semantic_relation_types) {
        addCheck(dimensions, failures, fixture.id, 'semantic_relation_evidence',
          context.semantic_relation_types.includes(relation), 'semantic relation candidate missing: ' + relation);
      }
    }
    if (expected.semantic_cues && typeof expected.semantic_cues === 'object') {
      for (const [key, wanted] of Object.entries(expected.semantic_cues)) {
        if (!Object.hasOwn(context.semantic_cues, key)) {
          addCheck(dimensions, failures, fixture.id, 'semantic_preservation', false, 'unknown semantic cue dimension');
          continue;
        }
        const actual = context.semantic_cues[key];
        const passed = Array.isArray(wanted)
          ? wanted.every(cue => actual.includes(cue))
          : wanted === true ? actual.length > 0 : wanted === false ? actual.length === 0 : false;
        addCheck(dimensions, failures, fixture.id, 'semantic_preservation',
          passed, 'semantic cue expectation mismatch: ' + key);
      }
    }
    if (expected.action && typeof expected.action === 'object') {
      for (const [key, wanted] of Object.entries(expected.action)) {
        addCheck(dimensions, failures, fixture.id, 'action_intent',
          context.action[key] === wanted, 'action field mismatch: ' + key);
      }
    }
    if (expected.dialogue && typeof expected.dialogue === 'object') {
      for (const [key, wanted] of Object.entries(expected.dialogue)) {
        addCheck(dimensions, failures, fixture.id, 'dialogue_continuity',
          context.dialogue[key] === wanted, 'dialogue field mismatch: ' + key);
      }
    }

    const serialized = JSON.stringify(context);
    addCheck(dimensions, failures, fixture.id, 'source_isolation',
      !serialized.includes(fixture.input) && !Object.hasOwn(context, 'source_text'),
      'source wording leaked into linguistic metadata');
    addCheck(dimensions, failures, fixture.id, 'contract_bounds',
      checkBounds(context), 'linguistic metadata exceeded a contract limit');
  }

  const scoredChecks = Object.values(dimensions).reduce((sum, item) => sum + item.total, 0);
  const passedChecks = Object.values(dimensions).reduce((sum, item) => sum + item.passed, 0);
  const normalizedDimensions = Object.fromEntries(Object.entries(dimensions).map(([name, item]) => [
    name,
    { ...item, score: item.total ? Number((item.passed / item.total * 100).toFixed(2)) : null }
  ]));

  return {
    version: MESSINHO_LINGUISTIC_QUALITY_VERSION,
    evaluation_type: 'reviewed_fixture_task_quality',
    fixture_count: fixtureCount,
    scored_checks: scoredChecks,
    passed_checks: passedChecks,
    overall_score: scoredChecks ? Number((passedChecks / scoredChecks * 100).toFixed(2)) : null,
    dimensions: normalizedDimensions,
    failures
  };
}
