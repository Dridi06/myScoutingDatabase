/**
 * MESSINHO project-owned knowledge context for the local conversation models.
 *
 * The static first-party core pack is always available. Optional database
 * records may be supplied by an authorized caller, but only active records
 * with verified reuse rights are admitted. This module is read-only.
 */
import {
  getMessinhoCoreKnowledgeContext,
  MESSINHO_CORE_KNOWLEDGE_VERSION
} from './messinho-core-knowledge.js';

export const MESSINHO_PROJECT_KNOWLEDGE_CONTEXT_VERSION = '1.0.0';

const clean = (value, max = 500) => String(value ?? '')
  .replace(/[\u0000-\u001f\u007f]/gu, ' ')
  .replace(/\s+/gu, ' ')
  .trim()
  .slice(0, max);

const cleanList = (value, maxItems, maxText) => (
  Array.isArray(value) ? value : []
).slice(0, maxItems).map(item => clean(item, maxText)).filter(Boolean);

function safeSources(value) {
  return (Array.isArray(value) ? value : []).slice(0, 2).flatMap(source => {
    const title = clean(source?.title, 140);
    const url = clean(source?.url, 500);
    if (!title || !/^https:\/\//iu.test(url)) return [];
    return [{
      source_id: clean(source?.source_id, 100) || null,
      title,
      url,
      section: clean(source?.section, 100) || null
    }];
  });
}

function hasVerifiedRights(record) {
  return record?.knowledge_status === 'active'
    && record?.rights?.status === 'verified_permitted'
    && record?.rights?.ai_tdm === true;
}

function safeKnowledgeGraph(value) {
  return (Array.isArray(value) ? value : []).filter(hasVerifiedRights).slice(0, 3).map(item => ({
    concept_key: clean(item?.concept_key, 120),
    domain: clean(item?.domain, 60),
    topic: clean(item?.topic, 100),
    title: clean(item?.title, 140),
    definition: clean(item?.definition, 520),
    level: clean(item?.knowledge_level, 24),
    type: clean(item?.knowledge_type, 24),
    formula: clean(item?.formula, 180) || null,
    applicability: clean(item?.applicability, 240) || null,
    limitations: cleanList(item?.limitations, 2, 180),
    claims: cleanList((Array.isArray(item?.claims) ? item.claims : []).map(claim => (
      typeof claim === 'string' ? claim : claim?.text
    )), 3, 220),
    sources: safeSources(item?.sources),
    evidence_grade: clean(item?.evidence_grade, 12) || null,
    confidence: Number.isFinite(item?.confidence)
      ? Math.max(0, Math.min(1, item.confidence)) : null,
    version: Number.isInteger(item?.version) ? item.version : null,
    rights_status: 'verified_permitted'
  })).filter(item => item.title && item.definition);
}

function safeDomainKnowledge(value) {
  return (Array.isArray(value) ? value : []).filter(hasVerifiedRights).slice(0, 2).map(item => ({
    domain: clean(item?.domain, 60),
    question: clean(item?.question, 180),
    content: clean(item?.content, 520),
    claims: cleanList(item?.claims, 3, 220),
    sources: safeSources(item?.sources),
    verified_at: clean(item?.verified_at, 40) || null,
    confidence: Number.isFinite(item?.confidence)
      ? Math.max(0, Math.min(1, item.confidence)) : null,
    rights_status: 'verified_permitted'
  })).filter(item => item.question && item.content);
}

export function buildMessinhoProjectKnowledgeContext(question, provided = null) {
  const core = getMessinhoCoreKnowledgeContext(question, { limit: 4 });
  const coreKnowledge = (Array.isArray(core.items) ? core.items : []).slice(0, 4).map(item => ({
    key: clean(item?.key, 120),
    domain: clean(item?.domain, 60),
    title: clean(item?.title, 140),
    definition: clean(item?.definition, 520),
    level: clean(item?.level, 24),
    formula: clean(item?.formula, 180) || null,
    limitations: cleanList(item?.limitations, 2, 180),
    source_type: 'first_party_curated',
    version: MESSINHO_CORE_KNOWLEDGE_VERSION
  })).filter(item => item.title && item.definition);

  const knowledgeGraph = safeKnowledgeGraph(provided?.knowledge_graph);
  const domainKnowledge = safeDomainKnowledge(provided?.domain_knowledge);
  const matchedCount = coreKnowledge.length + knowledgeGraph.length + domainKnowledge.length;

  return {
    version: MESSINHO_PROJECT_KNOWLEDGE_CONTEXT_VERSION,
    source_policy: 'project_first_party_and_rights_cleared_only',
    status: matchedCount ? 'hit' : 'miss',
    core_knowledge: coreKnowledge,
    knowledge_graph: knowledgeGraph,
    domain_knowledge: domainKnowledge,
    missing_knowledge_policy: 'identify_gap_do_not_fill_from_unverified_model_memory'
  };
}
