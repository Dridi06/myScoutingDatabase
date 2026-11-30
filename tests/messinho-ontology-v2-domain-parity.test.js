import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getMessinhoCoreKnowledgeManifest } from '../backend/messinho-core-knowledge.js';

const proposal = readFileSync(
  new URL('../supabase/migrations/20261129010000_messinho_ontology_v2_fields.sql', import.meta.url),
  'utf8'
);

test('ontology v2 proposal covers every curated runtime knowledge domain in both DB constraints', () => {
  const runtimeDomains = getMessinhoCoreKnowledgeManifest().domains;
  const constraints = [...proposal.matchAll(/check\s*\(domain in\s*\(([\s\S]*?)\)\);/g)]
    .map(match => [...match[1].matchAll(/'([^']+)'/g)].map(value => value[1]).sort());

  assert.equal(runtimeDomains.length, 20);
  assert.equal(constraints.length, 2);
  for (const domains of constraints) {
    assert.equal(domains.length, 20);
    assert.deepEqual(domains, runtimeDomains);
  }
});

test('ontology v2 remains a proposal and is not represented as an applied migration', () => {
  assert.match(proposal, /NOT applied by this commit/i);
  assert.match(proposal, /separately approved staging migration window/i);
});
