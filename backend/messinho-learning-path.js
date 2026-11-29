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
  const processedKeys = new Set();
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


/**
 * Resolve prerequisites recursively with strict work bounds.
 *
 * The loaders are deliberately injected: this keeps graph traversal pure and
 * lets the database adapter enforce its read-only query contract. The caller
 * must supply a server-side, authenticated/authorized data source. The current
 * knowledge-concept tables contain shared, rights-reviewed reference content
 * (no owner_id/tenant column); tenant-private records must never be loaded here.
 */
export async function resolveMessinhoLearningPath({
  targetConceptKey,
  concepts = [],
  links = [],
  loadConceptsByKeys,
  loadConceptsByIds,
  loadPrerequisiteLinks,
  maxNodes = 40,
  maxDepth = 6,
  now = new Date()
} = {}) {
  const target = cleanKey(targetConceptKey);
  const nodeLimit = Number.isSafeInteger(maxNodes) ? Math.max(1, Math.min(40, maxNodes)) : 40;
  const depthLimit = Number.isSafeInteger(maxDepth) ? Math.max(0, Math.min(6, maxDepth)) : 6;
  const empty = { status: 'invalid_target', ready: false, target_concept_key: null, steps: [], missing_prerequisites: [], unresolved_prerequisites: [], cycles: [], limits: { max_nodes: nodeLimit, max_depth: depthLimit, nodes_loaded: 0 } };
  if (!target) return empty;

  const activeByKey = new Map();
  const allByKey = new Map();
  const idToKey = new Map();
  const duplicateKeys = new Set();
  const state = new Map();
  const ordered = [];
  const unresolved = new Map();
  const cycles = [];
  const stack = [];
  const linkCache = new Map();
  const loadedIds = new Set();
  const loadedKeys = new Set();
  const fetchedNodeIds = new Set();
  const initialLinks = Array.isArray(links) ? links.filter(link => link?.relation_type === 'prerequisite') : [];
  const nowMs = new Date(now).getTime();
  let nodesLoaded = 0;
  let nodeLimitHit = false;
  let depthLimitHit = false;
  let queryFailure = null;

  const classifyRow = row => {
    if (!row || typeof row !== 'object') return 'missing';
    if (row.knowledge_status !== 'active') return 'inactive';
    if (row.valid_from) {
      const validFrom = Date.parse(row.valid_from);
      if (!Number.isFinite(validFrom)) return 'invalid_validity_window';
      if (validFrom > nowMs) return 'not_yet_valid';
    }
    if (row.valid_until) {
      const validUntil = Date.parse(row.valid_until);
      if (!Number.isFinite(validUntil)) return 'invalid_validity_window';
      if (validUntil <= nowMs) return 'expired';
    }
    return 'active';
  };
  const rememberRows = rows => {
    for (const row of Array.isArray(rows) ? rows : []) {
      const key = cleanKey(row?.concept_key);
      if (!key) continue;
      fetchedNodeIds.add(String(row.id || key));
      if (allByKey.has(key) && String(allByKey.get(key).id) !== String(row.id)) duplicateKeys.add(key);
      else allByKey.set(key, row);
      if (row.id) idToKey.set(String(row.id), key);
      if (classifyRow(row) === 'active') {
        if (activeByKey.has(key) && String(activeByKey.get(key).id) !== String(row.id)) duplicateKeys.add(key);
        else activeByKey.set(key, row);
      }
    }
  };
  rememberRows(concepts);

  async function loadKeys(keys) {
    const wanted = [...new Set(keys.map(cleanKey).filter(key => key && !allByKey.has(key) && !loadedKeys.has(key)))].sort();
    if (!wanted.length || typeof loadConceptsByKeys !== 'function') return;
    const fresh = await loadConceptsByKeys(wanted);
    rememberRows(fresh);
    for (const key of wanted) loadedKeys.add(key);
  }
  async function loadIds(ids) {
    const candidates = [...new Set(ids.map(value => String(value ?? '')).filter(Boolean).filter(id => !idToKey.has(id) && !loadedIds.has(id)))].sort();
    if (!candidates.length || typeof loadConceptsByIds !== 'function') return;
    const remaining = Math.max(0, nodeLimit - fetchedNodeIds.size);
    const wanted = candidates.slice(0, remaining);
    if (candidates.length > wanted.length) {
      nodeLimitHit = true;
      for (const id of candidates.slice(wanted.length)) { loadedIds.add(id); markUnresolved(id, 'node_limit_exceeded'); }
    }
    if (!wanted.length) return;
    const fresh = await loadConceptsByIds(wanted);
    rememberRows(fresh);
    for (const id of wanted) loadedIds.add(id);
  }
  async function getLinks(row) {
    const id = String(row?.id ?? '');
    if (!id) return [];
    if (!linkCache.has(id)) {
      const initial = initialLinks.filter(link => String(link.from_concept_id) === id);
      if (typeof loadPrerequisiteLinks !== 'function') {
        linkCache.set(id, initial);
      } else {
        const fetched = await loadPrerequisiteLinks([id]);
        linkCache.set(id, [...initial, ...(Array.isArray(fetched) ? fetched : [])]
          .filter(link => link?.relation_type === 'prerequisite'));
      }
    }
    return linkCache.get(id);
  }
  function markUnresolved(key, reason) {
    const normalized = cleanKey(key);
    if (!normalized) return;
    if (!unresolved.has(normalized)) unresolved.set(normalized, reason);
  }

  async function visit(key, depth) {
    const normalized = cleanKey(key);
    if (!normalized) return;
    if (depth > depthLimit) {
      depthLimitHit = true;
      markUnresolved(normalized, 'depth_limit_exceeded');
      return;
    }
    const currentState = state.get(normalized);
    if (currentState === 'done') return;
    if (currentState === 'visiting') {
      const start = stack.indexOf(normalized);
      const cycle = [...stack.slice(start), normalized];
      if (!cycles.some(existing => existing.join('|') === cycle.join('|'))) cycles.push(cycle);
      return;
    }
    if (processedKeys.has(normalized)) return;
    if (processedKeys.size >= nodeLimit) {
      nodeLimitHit = true;
      markUnresolved(normalized, 'node_limit_exceeded');
      return;
    }
    processedKeys.add(normalized);

    try {
      if (!allByKey.has(normalized)) {
        if (fetchedNodeIds.size >= nodeLimit) {
          nodeLimitHit = true;
          markUnresolved(normalized, 'node_limit_exceeded');
          return;
        }
        await loadKeys([normalized]);
      }
    } catch (error) {
      queryFailure = { code: String(error?.code || 'query_failed').slice(0, 80), concept_key: normalized };
      markUnresolved(normalized, 'query_error');
      return;
    }

    if (duplicateKeys.has(normalized)) {
      markUnresolved(normalized, 'ambiguous_concept');
      return;
    }
    const row = activeByKey.get(normalized);
    if (!row) {
      const known = allByKey.get(normalized);
      markUnresolved(normalized, known ? classifyRow(known) : 'not_found_or_not_visible');
      return;
    }
    if (nodesLoaded >= nodeLimit && !state.has(normalized)) {
      nodeLimitHit = true;
      markUnresolved(normalized, 'node_limit_exceeded');
      return;
    }

    state.set(normalized, 'visiting');
    stack.push(normalized);
    nodesLoaded += 1;

    let prerequisiteKeys = new Set([
      ...(cleanKey(row.parent_concept_key) ? [cleanKey(row.parent_concept_key)] : []),
      ...(Array.isArray(row.prerequisites) ? row.prerequisites.map(cleanKey).filter(Boolean) : [])
    ].filter(item => item !== normalized));

    let rowLinks = [];
    try {
      rowLinks = await getLinks(row);
      const linkedIds = rowLinks.map(link => link.to_concept_id).filter(Boolean);
      await loadIds(linkedIds);
    } catch (error) {
      queryFailure = { code: String(error?.code || 'query_failed').slice(0, 80), concept_key: normalized };
      markUnresolved(normalized, 'query_error');
    }

    for (const link of rowLinks) {
      if (link?.relation_type !== 'prerequisite') continue;
      const linkedKey = idToKey.get(String(link.to_concept_id ?? ''));
      if (linkedKey) prerequisiteKeys.add(linkedKey);
      else markUnresolved(String(link.to_concept_id ?? ''), 'not_found_or_not_visible');
    }

    for (const prerequisite of [...prerequisiteKeys].sort()) await visit(prerequisite, depth + 1);
    stack.pop();
    state.set(normalized, 'done');
    ordered.push(row);
  }

  await visit(target, 0);
  const steps = ordered.map((row, index) => ({
    order: index + 1,
    concept_key: cleanKey(row.concept_key),
    title: String(row.title || row.concept_key).slice(0, 220),
    knowledge_level: row.knowledge_level || 'unclassified',
    target: cleanKey(row.concept_key) === target
  }));
  const missing = [...unresolved.keys()].sort();
  const unresolvedDetails = missing.map(concept_key => ({ concept_key, reason: unresolved.get(concept_key) }));
  let status = 'ready';
  if (queryFailure) status = 'query_error';
  else if (nodeLimitHit) status = 'node_limit_exceeded';
  else if (depthLimitHit) status = 'depth_limit_exceeded';
  else if (cycles.length) status = 'cycle_detected';
  else if (missing.length) status = 'blocked';

  return {
    status,
    ready: status === 'ready',
    target_concept_key: target,
    steps,
    missing_prerequisites: missing,
    unresolved_prerequisites: unresolvedDetails,
    cycles,
    query_error: queryFailure,
    visibility_note: missing.some(key => unresolved.get(key) === 'not_found_or_not_visible') ? 'No row was visible to the authenticated read. The prerequisite may be absent or hidden by RLS; it was not skipped.' : null,
    limits: { max_nodes: nodeLimit, max_depth: depthLimit, nodes_loaded: nodesLoaded, nodes_considered: processedKeys.size, node_limit_reached: nodeLimitHit, depth_limit_reached: depthLimitHit }
  };
}
