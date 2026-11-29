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
  ['medicine','neurology',/\b(neurologie|neurologisch|neurology|neurological|epilepsie|parkinson|schlaganfall|stroke)\b/u],
  ['medicine','orthopaedics',/\b(orthopädie|orthopädisch|orthopaedics?|orthopedic|ligament|sehne|meniskus|kreuzband|acl|mcl)\b/u],
  ['medicine','internal_medicine',/\b(innere medizin|internal medicine|kardiologie|cardiology|pneumologie|endokrinologie|nephrologie|gastroenterologie)\b/u],
  ['medicine','surgery',/\b(chirurgie|chirurgisch|surgery|surgical|operation|perioperativ)\b/u],
  ['medicine','pharmacology',/\b(pharmakologie|pharmakologisch|pharmacology|pharmacological|arzneimittel|wirkstoff|drug interaction)\b/u],
  ['medicine','pathology',/\b(pathologie|pathologisch|pathology|pathological|entzündung|inflammation|histopathologie)\b/u],
  ['medicine','sports_medicine',/\b(sportmedizin|sports medicine|return to sport|return to play|rehabilitation|rehab|sportverletzung)\b/u],
  ['medicine','evidence_based_medicine',/\b(evidenzbasierte medizin|evidence based medicine|clinical guideline|klinische leitlinie|diagnostische güte)\b/u],
  ['medicine','anatomy',/\b(anatomie|anatomisch|anatomy|anatomical)\b/u],
  ['medicine','physiology',/\b(physiologie|physiologisch|physiology|physiological|homöostase|homeostasis)\b/u],
  ['neuroscience','neuroanatomy',/\b(neuroanatomie|neuroanatomy)\b/u],
  ['neuroscience','neurophysiology',/\b(neurophysiologie|neurophysiology|aktionspotential|action potential|synapse|neurotransmitter)\b/u],
  ['neuroscience','neuroplasticity',/\b(neuroplastizität|neuroplasticity|synaptische plastizität)\b/u],
  ['neuroscience','memory',/\b(gedächtnis|memory consolidation|working memory|arbeitsgedächtnis)\b/u],
  ['neuroscience','cognition',/\b(neurowissenschaft|neuroscience|kognition|cognition|gehirn|brain|neuronal)\b/u],
  ['psychology','cognitive_psychology',/\b(kognitive psychologie|kognitionspsychologie|cognitive psychology|aufmerksamkeit|attention|wahrnehmung|perception)\b/u],
  ['psychology','developmental_psychology',/\b(entwicklungspsychologie|developmental psychology)\b/u],
  ['psychology','social_psychology',/\b(sozialpsychologie|social psychology|gruppenverhalten|group behaviour|group behavior)\b/u],
  ['psychology','personality_psychology',/\b(persönlichkeitspsychologie|personality psychology|persönlichkeitstheorie)\b/u],
  ['psychology','educational_psychology',/\b(pädagogische psychologie|educational psychology|lernpsychologie)\b/u],
  ['psychology','applied_psychology',/\b(psychologie|psychologisch|psychology|psychological|motivation|emotion|verhalten|behaviour|behavior)\b/u],
  ['geography','geospatial_analysis',/\b(geoinformatik|gis|geospatial|geospatial analysis|geodaten|kartenanalyse)\b/u],
  ['geography','climatology',/\b(klimatologie|climatology|klimawandel|climate change|wetterklima)\b/u],
  ['geography','demographics',/\b(demografie|demographics|bevölkerungsstruktur|population distribution)\b/u],
  ['geography','human_geography',/\b(sozialgeographie|humangeographie|human geography|wirtschaftsgeographie|urban geography|stadtgeographie)\b/u],
  ['geography','physical_geography',/\b(physische geographie|physical geography|geomorphologie|hydrologie|ozeanographie|geographie|geografie|geography)\b/u],
  ['linguistics','lexicography',/\b(lexikographie|lexikografie|lexicography|wörterbuch|dictionary|lemma|headword|kollokation|collocation)\b/u],
  ['linguistics','phonetics',/\b(phonetik|phonetisch|phonetics|phonetic|phonologie|phonology|ipa transcription)\b/u],
  ['linguistics','morphology',/\b(morphologie|morphology|flexion|konjugation|deklination|wortbildung)\b/u],
  ['linguistics','syntax',/\b(syntax|syntaktisch|satzbau|word order|clause structure)\b/u],
  ['linguistics','semantics',/\b(semantik|semantisch|semantics|lexical semantics|bedeutungslehre)\b/u],
  ['linguistics','pragmatics',/\b(pragmatik|pragmatisch|pragmatics|sprechakt|speech act|konversationsimplikatur)\b/u],
  ['linguistics','grammar',/\b(grammatik|grammatikalisch|grammar|grammatical)\b/u]
];

const ROOT_RULES = [
  ['mathematics',/\b(mathematik|algebra|geometrie|analysis|integral|ableitung|prozentrechnung|mathematics|equation|calculus)\b/u],
  ['statistics',/\b(statistik|statistical|regression|korrelation|wahrscheinlichkeit|probability|bayesian|kausalität|causal inference)\b/u],
  ['physics',/\b(physik|physikal|physics|force|kraft|energie|energy|beschleunigung|acceleration|mechanics)\b/u],
  ['chemistry',/\b(chemie|chemisch|chemistry|chemical|molekül|molecule|reaktion|reaction|stoichiometrie|pH)\b/u],
  ['biology',/\b(biologie|biologisch|biology|biological|zelle|cell biology|genetik|genetics|photosynthese)\b/u],
  ['ethics',/\b(ethik|ethisch|ethics|ethical|deontologie|utilitarismus|virtue ethics|forschungsethik)\b/u],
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

export function mapMessinhoCapabilityToOntology(capabilityId) {
  for (const group of getMessinhoCapabilityCatalog()) {
    const item=group.functions.find(fn=>fn.id===capabilityId);
    if (!item) continue;
    const subdomain=CAPABILITY_SUBDOMAINS[group.id];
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

export function getMessinhoOntologyCoverage() {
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
}
