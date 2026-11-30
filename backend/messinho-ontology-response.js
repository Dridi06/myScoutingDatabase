/**
 * Safe ontology metadata projection for MESSINHO API responses.
 *
 * The projection exposes classification summaries only. It deliberately omits
 * migration flags, candidate internals, source rights payloads and persistence
 * fields so clients cannot mistake metadata mapping for activated knowledge.
 */
import { MESSINHO_ONTOLOGY_VERSION } from './messinho-domain-ontology.js';

export function buildMessinhoOntologyResponseMetadata(items = []) {
  const mappings = (Array.isArray(items) ? items : [])
    .map(item => item?.ontology_mapping)
    .filter(mapping => mapping && typeof mapping.domain === 'string' && mapping.domain.length > 0);
  const unique = values => [...new Set(values.filter(value => typeof value === 'string' && value.length > 0))].sort();
  const statuses = unique(mappings.map(mapping => mapping.mapping_status));
  return {
    version: MESSINHO_ONTOLOGY_VERSION,
    mapped_entries: mappings.length,
    domains: unique(mappings.map(mapping => mapping.domain)),
    subdomains: unique(mappings.map(mapping => mapping.subdomain)),
    mapping_status: statuses.length === 1 ? statuses[0] : statuses.length ? 'mixed' : 'unmapped',
    persistence: 'metadata_only'
  };
}
