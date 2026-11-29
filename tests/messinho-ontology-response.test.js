import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMessinhoOntologyResponseMetadata } from '../backend/messinho-ontology-response.js';
import { MESSINHO_ONTOLOGY_VERSION } from '../backend/messinho-domain-ontology.js';

test('projects safe ontology summary for canonical knowledge API responses', () => {
  const result = buildMessinhoOntologyResponseMetadata([
    { ontology_mapping: { domain: 'sports_science', subdomain: 'exercise_physiology', mapping_status: 'metadata_mapping_only_not_activated', requires_domain_migration: false } },
    { ontology_mapping: { domain: 'football', subdomain: 'technical_analysis', mapping_status: 'metadata_mapping_only_not_activated' } },
    { ontology_mapping: { domain: 'sports_science', subdomain: 'exercise_physiology', mapping_status: 'metadata_mapping_only_not_activated' } }
  ]);
  assert.deepEqual(result, {
    version: MESSINHO_ONTOLOGY_VERSION,
    mapped_entries: 3,
    domains: ['football', 'sports_science'],
    subdomains: ['exercise_physiology', 'technical_analysis'],
    mapping_status: 'metadata_mapping_only_not_activated',
    persistence: 'metadata_only'
  });
  assert.equal(Object.hasOwn(result, 'requires_domain_migration'), false);
  assert.equal(Object.hasOwn(result, 'requires_subdomain_column'), false);
});

test('handles empty, malformed and partially mapped ontology metadata without inventing classifications', () => {
  assert.deepEqual(buildMessinhoOntologyResponseMetadata(), {
    version: MESSINHO_ONTOLOGY_VERSION,
    mapped_entries: 0,
    domains: [],
    subdomains: [],
    mapping_status: 'unmapped',
    persistence: 'metadata_only'
  });
  const result = buildMessinhoOntologyResponseMetadata([
    null,
    {},
    { ontology_mapping: { domain: '', subdomain: 'invented', mapping_status: 'unknown' } },
    { ontology_mapping: { domain: 'general', subdomain: null, mapping_status: 'legacy_fallback' } }
  ]);
  assert.equal(result.mapped_entries, 1);
  assert.deepEqual(result.domains, ['general']);
  assert.deepEqual(result.subdomains, []);
  assert.equal(result.mapping_status, 'legacy_fallback');
});

test('marks mixed mapping states explicitly rather than overstating ontology consistency', () => {
  const result = buildMessinhoOntologyResponseMetadata([
    { ontology_mapping: { domain: 'football', subdomain: 'technical_analysis', mapping_status: 'metadata_mapping_only_not_activated' } },
    { ontology_mapping: { domain: 'general', subdomain: null, mapping_status: 'legacy_fallback' } }
  ]);
  assert.equal(result.mapping_status, 'mixed');
});
