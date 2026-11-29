import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMessinhoProjectKnowledgeContext,
  MESSINHO_PROJECT_KNOWLEDGE_CONTEXT_VERSION
} from '../backend/messinho-project-knowledge-context.js';

const verifiedRights = { status: 'verified_permitted', ai_tdm: true };

test('project context retrieves relevant first-party core knowledge without external research', () => {
  const result = buildMessinhoProjectKnowledgeContext('Wie berechne ich Prozent?');
  assert.equal(result.version, MESSINHO_PROJECT_KNOWLEDGE_CONTEXT_VERSION);
  assert.equal(result.source_policy, 'project_first_party_and_rights_cleared_only');
  assert.equal(result.status, 'hit');
  assert.ok(result.core_knowledge.some(item => item.key === 'math.percentage'));
  assert.ok(result.core_knowledge.every(item => item.source_type === 'first_party_curated'));
  assert.equal(result.knowledge_graph.length, 0);
  assert.equal(result.domain_knowledge.length, 0);
});

test('project context admits only active knowledge graph records with verified AI/TDM rights', () => {
  const result = buildMessinhoProjectKnowledgeContext('Wie funktioniert Matrixmultiplikation?', {
    knowledge_graph: [
      {
        concept_key: 'mathematics.linear_algebra.matrix_multiplication',
        domain: 'mathematics',
        topic: 'Lineare Algebra',
        title: 'Matrixmultiplikation',
        definition: 'Ein Produkt A·B ist definiert, wenn die inneren Dimensionen übereinstimmen.',
        knowledge_level: 'foundational',
        knowledge_type: 'formula',
        formula: '(AB)ij = Sum(Aik * Bkj)',
        limitations: ['A·B ist nicht automatisch B·A.'],
        claims: [{ text: 'Die inneren Dimensionen müssen übereinstimmen.' }],
        sources: [{ source_id: 'source-a', title: 'Open mathematics text', url: 'https://example.org/matrix' }],
        rights: verifiedRights,
        knowledge_status: 'active',
        confidence: 0.94,
        version: 2
      },
      {
        concept_key: 'mathematics.unapproved',
        domain: 'mathematics',
        title: 'Ungeprüfter Eintrag',
        definition: 'Darf nicht in den Modellkontext gelangen.',
        rights: { status: 'pending', ai_tdm: false },
        knowledge_status: 'active'
      },
      {
        concept_key: 'mathematics.inactive',
        domain: 'mathematics',
        title: 'Inaktiver Eintrag',
        definition: 'Darf ebenfalls nicht in den Modellkontext gelangen.',
        rights: verifiedRights,
        knowledge_status: 'candidate'
      }
    ]
  });
  assert.equal(result.knowledge_graph.length, 1);
  assert.equal(result.knowledge_graph[0].concept_key, 'mathematics.linear_algebra.matrix_multiplication');
  assert.equal(result.knowledge_graph[0].rights_status, 'verified_permitted');
  assert.equal(result.knowledge_graph[0].sources[0].title, 'Open mathematics text');
});

test('project context admits only active domain knowledge with verified rights', () => {
  const result = buildMessinhoProjectKnowledgeContext('Wie funktioniert Trainingsperiodisierung?', {
    domain_knowledge: [
      {
        domain: 'sports_science',
        question: 'Was ist Trainingsperiodisierung?',
        content: 'Trainingsperiodisierung ordnet Belastung und Erholung über definierte Zeiträume.',
        claims: ['Belastung und Erholung werden geplant.'],
        sources: [{ source_id: 'source-b', title: 'Sports science review', url: 'https://example.org/periodization' }],
        rights: verifiedRights,
        knowledge_status: 'active',
        verified_at: '2026-11-29T00:00:00.000Z',
        confidence: 0.9
      },
      {
        domain: 'sports_science',
        question: 'Nicht freigegeben',
        content: 'Dieser Eintrag darf nicht in den Modellkontext gelangen.',
        rights: { status: 'pending', ai_tdm: false },
        knowledge_status: 'active'
      }
    ]
  });
  assert.equal(result.domain_knowledge.length, 1);
  assert.equal(result.domain_knowledge[0].question, 'Was ist Trainingsperiodisierung?');
  assert.equal(result.domain_knowledge[0].rights_status, 'verified_permitted');
});

test('project context keeps every source class bounded', () => {
  const graph = Array.from({ length: 8 }, (_, index) => ({
    concept_key: 'general.concept.' + index,
    domain: 'general',
    title: 'Concept ' + index,
    definition: 'D'.repeat(1200),
    knowledge_level: 'foundational',
    knowledge_type: 'concept',
    rights: verifiedRights,
    knowledge_status: 'active'
  }));
  const domain = Array.from({ length: 8 }, (_, index) => ({
    domain: 'general',
    question: 'Question ' + index,
    content: 'C'.repeat(1200),
    rights: verifiedRights,
    knowledge_status: 'active'
  }));
  const result = buildMessinhoProjectKnowledgeContext('general knowledge', {
    knowledge_graph: graph,
    domain_knowledge: domain
  });
  assert.ok(result.core_knowledge.length <= 4);
  assert.equal(result.knowledge_graph.length, 3);
  assert.equal(result.domain_knowledge.length, 2);
  assert.ok(result.knowledge_graph.every(item => item.definition.length <= 520));
  assert.ok(result.domain_knowledge.every(item => item.content.length <= 520));
});

test('missing project knowledge is explicit and never fabricated', () => {
  const result = buildMessinhoProjectKnowledgeContext('qzxv unrelated unknown term');
  assert.equal(result.status, 'miss');
  assert.deepEqual(result.core_knowledge, []);
  assert.equal(result.missing_knowledge_policy, 'identify_gap_do_not_fill_from_unverified_model_memory');
});
