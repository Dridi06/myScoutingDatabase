/**
 * MESSINHO Domain Ontology v2 – additive classification and capability mapping.
 *
 * This module is deliberately separate from the persisted domain contract.
 * It may classify proposed domains/subdomains, but it does not write them to
 * the database or silently coerce new domains into legacy values.
 */
import { getMessinhoCapabilityCatalog } from './messinho-capabilities.js';
import { MESSINHO_KNOWLEDGE_DOMAINS as LEGACY_DOMAINS } from './messinho-domain-knowledge.js';

export const MESSINHO_ONTOLOGY_VERSION = '2.0.0-proposal';

export const MESSINHO_ONTOLOGY_DOMAINS = Object.freeze([
  ...LEGACY_DOMAINS.filter(domain => domain !== 'general'),
  'geography','psychology','neuroscience','linguistics','general'
]);

export const MESSINHO_ONTOLOGY_SUBDOMAINS = Object.freeze({
  geography: Object.freeze(['physical_geography','human_geography','climatology','geospatial_analysis','demographics']),
  psychology: Object.freeze(['cognitive_psychology','developmental_psychology','social_psychology','personality_psychology','educational_psychology','applied_psychology']),
  neuroscience: Object.freeze(['neuroanatomy','neurophysiology','cognition','memory','neuroplasticity','brain_systems']),
  linguistics: Object.freeze(['grammar','morphology','syntax','semantics','pragmatics','phonetics','lexicography','lexical_semantics']),
  medicine: Object.freeze(['anatomy','physiology','neurology','orthopaedics','internal_medicine','surgery','pathology','pharmacology','sports_medicine','evidence_based_medicine']),
  football: Object.freeze([
    'player_identity_and_data_quality','position_and_role_models','technical_analysis','tactical_analysis',
    'physical_profile','cognitive_and_decision_analysis','defensive_analysis','attacking_analysis',
    'goalkeeper_analysis','video_and_event_analysis','match_context_and_opposition',
    'league_and_competition_context','youth_and_age_relative_development','talent_identification',
    'player_projection_and_uncertainty','injury_availability_and_return_to_play',
    'squad_building_and_team_needs','recruitment_and_transfer_strategy','contract_and_market_analysis',
    'scout_calibration_and_quality'
  ])
});

const RULES = [
  ['medicine',/\b(medizin|medizinisch|medicine|medical|klinisch\w*|clinical|diagnostik|diagnosis)\b/u],\n  ['ethics',/\b(ethik|ethisch|ethics|ethical|deontologie|utilitarismus|virtue ethics|forschungsethik)\b/u],
  ['risk_management',/\b(risikomanagement|risikoanalyse|risk management|value at risk|expected shortfall|stresstest)\b/u],
  ['banking',/\b(bank|banken|banking|kredit|einlage|liquidität|eigenkapital|central bank)\b/u],
  ['financial_markets',/\b(finanzmarkt|financial market|börse|aktie|aktien|anleihe|etf|derivat|orderbuch)\b/u],
  ['sports_science',/\b(sportwissenschaft|sport science|biomechanik|trainingslehre|training load|regeneration|vo\s*2\s*max)\b/u],
  ['football',/\b(fußball|fussball|football|spieler|player scouting|scouting|transfer|mannschaft|club squad)\b/u],
  ['computer_science',/\b(informatik|computer science|programmier|programming|software|algorithm|datenbank|database|machine learning|neural network|ki-architektur)\b/u]
];

export function classifyMessinhoKnowledgeOntology(text='') {
  const value=String(text??'').normalize('NFKC').toLocaleLowerCase('de-DE').slice(0,6000);
  for (const [domain,subdomain,pattern] of RULES) {
    if (pattern.test(value)) return buildResult(domain,subdomain,'specialist_rule');
  }
  for (const [domain,pattern] of ROOT_RULES) {
    if (pattern.test(value)) return buildResult(domain,null,'domain_rule');
  }
  return buildResult('general',null,'fallback');
}

function buildResult(domain,subdomain,match_type) {
  const legacyDomainAvailable=LEGACY_DOMAINS.includes(domain);
  return Object.freeze({
    ontology_version:MESSINHO_ONTOLOGY_VERSION,
    domain,
    subdomain,
    match_type,
    legacy_domain:legacyDomainAvailable?domain:'general',
    requires_domain_migration:!legacyDomainAvailable,
    requires_subdomain_column:Boolean(subdomain),
    persistable_without_schema_change:legacyDomainAvailable&&!subdomain
  });
}

const CAPABILITY_SUBDOMAINS = Object.freeze({
  analysis:'player_performance_analysis',
  evaluation:'player_evaluation_and_projection',
  learning:'scout_calibration_and_controlled_learning',
  research:'recruitment_and_transfer_research'
});

function capabilitySubdomain(id,group) {
  if (/goalkeeper/.test(id)) return 'goalkeeper_analysis';
  if (/video/.test(id)) return 'video_and_event_analysis';
  if (/identity|birth_year|data_quality|source_trust/.test(id)) return 'player_identity_and_data_quality';
  if (/position/.test(id)) return 'position_and_role_models';
  if (/technical/.test(id)) return 'technical_analysis';
  if (/tactical|game_phase|duel|defensive|attacking/.test(id)) return 'tactical_analysis';
  if (/running|speed|athletic|availability|injury/.test(id)) return 'physical_profile';
  if (/decision|mental|game_intelligence|creativity/.test(id)) return 'cognitive_and_decision_analysis';
  if (/age_group|age_relative|youth|talent_pathway|breakthrough|potential|development/.test(id)) return 'youth_and_age_relative_development';
  if (/contract|market_value|value_for_money|market_monitoring|transfer/.test(id)) return 'contract_and_market_analysis';
  if (/club|squad|club_need|coach_fit|club_fit|system_fit/.test(id)) return 'squad_building_and_team_needs';
  if (/league|competition|international|cross_league/.test(id)) return 'league_and_competition_context';
  if (/scout|calibration|feedback|accuracy/.test(id)) return 'scout_calibration_and_quality';
  if (/automated_talent|hidden_gem|underdog|new_talent/.test(id)) return 'talent_identification';
  if (/projection|probability|risk|anomaly/.test(id)) return 'player_projection_and_uncertainty';
  if (/statistics|prediction|model|dataset|learning|weight|regression|false_positive|error_pattern/.test(id)) return 'scout_calibration_and_quality';
  return CAPABILITY_SUBDOMAINS[group] || 'player_performance_analysis';
}

export function mapMessinhoCapabilityToOntology(capabilityId) {
  for (const group of getMessinhoCapabilityCatalog()) {
    const item=group.functions.find(fn=>fn.id===capabilityId);
    if (!item) continue;
    const subdomain=capabilitySubdomain(capabilityId,group.id);
    const crossDomains=group.id==='analysis'
      ? ['sports_science','statistics','psychology','medicine']
      : group.id==='evaluation'
        ? ['statistics','risk_management','sports_science']
        : group.id==='learning'
          ? ['computer_science','statistics','football']
          : ['computer_science','statistics','football'];
    return Object.freeze({
      capability_id:capabilityId,
      capability_group:group.id,
      primary_domain:'football',
      subdomain,
      cross_domains:crossDomains,
      knowledge_prerequisites:['football.player_identity_and_data_quality','football.position_and_role_models'],
      implementation_status:item.status,
      mapping_status:'ontology_mapped_not_execution_verified'
    });
  }
  return null;
}


export function mapMessinhoKnowledgeRecordToOntology(record={}) {
  const originalDomain=String(record.domain||'').trim();
  const text=[record.topic,record.title,record.definition].filter(Boolean).join(' ');
  const detected=classifyMessinhoKnowledgeOntology(text);
  const domain=MESSINHO_ONTOLOGY_DOMAINS.includes(originalDomain)?originalDomain:detected.domain;
  const subdomain=detected.domain===domain?detected.subdomain:null;
  const legacyDomainAvailable=LEGACY_DOMAINS.includes(domain);
  return Object.freeze({
    concept_key:record.concept_key||record.key||null,
    title:record.title||record.topic||null,
    domain,
    subdomain,
    legacy_domain:legacyDomainAvailable?domain:'general',
    knowledge_status:record.knowledge_status||record.status||'unknown',
    knowledge_level:record.knowledge_level||record.level||'unknown',
    requires_domain_migration:!legacyDomainAvailable,
    requires_subdomain_column:Boolean(subdomain),
    persistable_without_schema_change:legacyDomainAvailable&&!subdomain,
    mapping_status:'metadata_mapping_only_not_activated'
  });
}
\nexport function getMessinhoOntologyCoverage() {
  const capabilities=getMessinhoCapabilityCatalog().flatMap(group=>group.functions);
  const mapped=capabilities.map(item=>mapMessinhoCapabilityToOntology(item.id)).filter(Boolean);
  return Object.freeze({
    ontology_version:MESSINHO_ONTOLOGY_VERSION,
    domains:MESSINHO_ONTOLOGY_DOMAINS.length,
    legacy_domains:LEGACY_DOMAINS.length,
    proposed_new_domains:MESSINHO_ONTOLOGY_DOMAINS.filter(domain=>!LEGACY_DOMAINS.includes(domain)),
    capability_catalogue_count:capabilities.length,
    mapped_capability_count:mapped.length,
    unmapped_capability_ids:capabilities.filter(item=>!mapMessinhoCapabilityToOntology(item.id)).map(item=>item.id),
    mapping_is_execution_proof:false
  });
},\n  ['linguistics',/\\b(sprachwissenschaft|linguistik|linguistics|language science|lexikographie|lexicography|grammatik|grammar|morphologie|morphology)\\b/u],
  ['linguistics',/\b(sprachwissenschaft|linguistik|linguistics|language science|lexikographie|lexicography|grammatik|grammar|morphologie|morphology)\b/u]
