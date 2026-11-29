/**
 * Read-only prerequisite planner for the MESSINHO knowledge graph.
 *
 * A prerequisite relation is directional: from_concept_id depends on
 * to_concept_id, so the destination must be learned first.
 * Only active, supplied concepts can enter a learning path. Missing or cyclic
 * dependencies block readiness; this module never activates or writes data.
 */
const cleanKey = value => typeof value === 'string' ? value.trim().slice(0, 160) : '';

export function buildMessinhoLearningPath({ targetConceptKey, concepts = [], links = [] } = {}) {
  const target = cleanKey(targetConceptKey);
  if (!target) return { status: 'invalid_target', ready: false, target_concept_key: null, steps: [], missing_prerequisites: [], cycles: [] };

  const rows = (Array.isArray(concepts) ? concepts : [])
    .filter(item => item && item.knowledge_status === 'active' && cleanKey(item.concept_key));
  const byKey = new Map();
  const duplicateKeys = new Set();
  for (const row of rows) {
    const key = cleanKey(row.concept_key);
    if (byKey.has(key)) duplicateKeys.add(key);
    else byKey.set(key, row);
  }
  for (const key of duplicateKeys) byKey.delete(key);
  if (!byKey.has(target)) {
    return { status: duplicateKeys.has(target) ? 'ambiguous_target' : 'target_unavailable', ready: false, target_concept_key: target, steps: [], missing_prerequisites: [], cycles: [] };
  }

  const keyById = new Map([...byKey.values()].filter(row => row.id).map(row => [String(row.id), cleanKey(row.concept_key)]));
  const dependencies = new Map();
  for (const [key, row] of byKey) {
    const values = [
      ...(cleanKey(row.parent_concept_key) ? [cleanKey(row.parent_concept_key)] : []),
      ...(Array.isArray(row.prerequisites) ? row.prerequisites.map(cleanKey).filter(Boolean) : [])
    ];
    dependencies.set(key, new Set(values.filter(value => value !== key)));
  }
  for (const link of Array.isArray(links) ? links : []) {
    if (link?.relation_type !== 'prerequisite') continue;
    const dependent = keyById.get(String(link.from_concept_id ?? ''));
    const prerequisite = keyById.get(String(link.to_concept_id ?? ''));
    if (dependent && prerequisite && dependent !== prerequisite) dependencies.get(dependent)?.add(prerequisite);
  }

  const state = new Map();
  const ordered = [];
  const missing = new Set();
  const cycles = [];
  const stack = [];
  function visit(key) {
    const current = state.get(key);
    if (current === 'done') return;
    if (current === 'visiting') {
      const start = stack.indexOf(key);
      const cycle = [...stack.slice(start), key];
      if (!cycles.some(existing => existing.join('|') === cycle.join('|'))) cycles.push(cycle);
      return;
    }
    const row = byKey.get(key);
    if (!row) {
      missing.add(key);
      return;
    }
    state.set(key, 'visiting');
    stack.push(key);
    for (const prerequisite of [...(dependencies.get(key) || [])].sort()) visit(prerequisite);
    stack.pop();
    state.set(key, 'done');
    ordered.push(row);
  }
  visit(target);

  const steps = ordered.map((row, index) => ({
    order: index + 1,
    concept_key: cleanKey(row.concept_key),
    title: String(row.title || row.concept_key).slice(0, 220),
    knowledge_level: row.knowledge_level || 'unclassified',
    target: cleanKey(row.concept_key) === target
  }));
  const missingPrerequisites = [...missing].sort();
  const status = cycles.length ? 'cycle_detected' : missingPrerequisites.length ? 'blocked' : 'ready';
  return {
    status,
    ready: status === 'ready',
    target_concept_key: target,
    steps,
    missing_prerequisites: missingPrerequisites,
    cycles
  };
}
