/**
 * MESSINHO read-only curriculum adapter for curated runtime knowledge.
 *
 * The static curricula are intentionally separate from the rights-reviewed
 * Supabase knowledge graph. They do not write, approve, or activate DB records.
 */
import { getMessinhoCoreKnowledgeEntries, getMessinhoCoreKnowledgeContext } from './messinho-core-knowledge.js';
import { MESSINHO_GENERAL_WORLD_KNOWLEDGE } from './messinho-general-world-knowledge.js';
import { MESSINHO_MEDICAL_SPORTS_KNOWLEDGE } from './messinho-medical-sports-knowledge.js';
import { buildMessinhoLearningPath } from './messinho-learning-path.js';

export const MESSINHO_RUNTIME_CURRICULUM_VERSION = '1.2.0';

const CURRICULA = Object.freeze({
  mathematics: Object.freeze({
    'math.percentage': [],
    'math.proportion': [],
    'math.algebra-functions': ['math.proportion'],
    'math.linear-algebra': ['math.algebra-functions'],
    'math.calculus': ['math.algebra-functions'],
    'math.integral': ['math.calculus'],
    'math.numerical-optimization': ['math.calculus','math.linear-algebra'],
    'math.discrete-mathematics': ['math.algebra-functions','math.proportion']
  }),
  statistics: Object.freeze({
    'math.statistics': [],
    'statistics.correlation': ['math.statistics'],
    'statistics.probability': [],
    'statistics.regression': ['math.statistics','statistics.probability','statistics.correlation'],
    'statistics.bayes': ['statistics.probability'],
    'statistics.time-series': ['math.statistics','statistics.probability'],
    'statistics.time-series-backtesting': ['statistics.time-series','statistics.regression','statistics.probability'],
    'statistics.bayesian-hierarchical-models': ['statistics.probability','statistics.bayes','statistics.regression']
  }),
  physics: Object.freeze({
    'physics.newton': [],
    'physics.energy': ['physics.newton'],
    'physics.momentum': ['physics.newton'],
    'physics.thermodynamics': ['physics.energy'],
    'physics.electricity-circuits': ['physics.energy'],
    'physics.waves-optics': ['physics.energy'],
    'physics.fluid-mechanics': ['physics.newton','physics.energy','physics.thermodynamics'],
    'physics.maxwell-electromagnetism': ['physics.electricity-circuits','physics.waves-optics']
  }),
  chemistry: Object.freeze({
    'chemistry.conservation': [],
    'chemistry.ph': [],
    'chemistry.stoichiometry': ['chemistry.conservation'],
    'chemistry.acid-base-equilibrium': ['chemistry.ph','chemistry.stoichiometry'],
    'chemistry.chemical-kinetics': ['chemistry.conservation','chemistry.stoichiometry'],
    'chemistry.chemical-equilibrium': ['chemistry.stoichiometry','chemistry.chemical-kinetics'],
    'chemistry.chemical-thermodynamics': ['chemistry.chemical-equilibrium','chemistry.chemical-kinetics']
  }),
  biology: Object.freeze({
    'biology.cell': [],
    'biology.homeostasis': ['biology.cell'],
    'biology.genetics': ['biology.cell'],
    'biology.evolution': ['biology.genetics'],
    'biology.population-genetics': ['biology.genetics','biology.evolution'],
    'biology.physiology-homeostasis': ['biology.homeostasis'],
    'biology.ecology-systems': ['biology.cell','biology.evolution'],
    'biology.epigenetic-regulation': ['biology.cell','biology.genetics']
  }),
  medicine: Object.freeze({
    'medicine.acl': [],
    'medicine.evidence': [],
    'medicine.nervous-system': [],
    'medicine.neuron-signalling': ['medicine.nervous-system'],
    'medicine.neuroplasticity': ['medicine.neuron-signalling'],
    'medicine.stroke': ['medicine.nervous-system','medicine.evidence'],
    'medicine.concussion': ['medicine.nervous-system','medicine.evidence'],
    'medicine.meningeal-red-flags': ['medicine.nervous-system','medicine.evidence'],
    'medicine.meniscus': [],
    'medicine.tendon': [],
    'medicine.osteoarthritis': [],
    'medicine.fracture-healing': [],
    'medicine.inflammation': [],
    'medicine.ischaemic-haemorrhagic-stroke': ['medicine.stroke'],
    'medicine.seizure-basics': ['medicine.nervous-system','medicine.neuron-signalling'],
    'medicine.peripheral-nerve-root': ['medicine.nervous-system','medicine.neuron-signalling'],
    'medicine.acl-biomechanics': ['medicine.acl'],
    'medicine.rotator-cuff': ['medicine.tendon'],
    'medicine.articular-cartilage': ['medicine.osteoarthritis'],
    'medicine.tissue-load-tolerance': ['medicine.tendon','medicine.inflammation'],
    'medicine.return-to-sport-criteria': ['medicine.acl-biomechanics','medicine.tissue-load-tolerance'],
    'medicine.meniscus-biomechanics': ['medicine.meniscus'],
    'medicine.fracture-healing-phases': ['medicine.fracture-healing','medicine.inflammation'],
    'medicine.tendon-mechanobiology': ['medicine.tendon','medicine.tissue-load-tolerance'],
    'medicine.neurological-red-flag-differentiation': ['medicine.meningeal-red-flags','medicine.stroke','medicine.seizure-basics'],
    'medicine.knee-load-biomechanics': ['medicine.acl-biomechanics','medicine.meniscus-biomechanics','medicine.articular-cartilage'],
    'medicine.neurological-localization': ['medicine.nervous-system','medicine.peripheral-nerve-root','neuroscience.neural-network-localization']
  }),
  sports_science: Object.freeze({
    'sports.training': [],
    'sports.specificity': [],
    'sports.energy-systems': [],
    'sports.vo2max': ['sports.energy-systems'],
    'sports.lactate-threshold': ['sports.energy-systems'],
    'sports.progressive-overload': ['sports.training'],
    'sports.periodization': ['sports.training','sports.progressive-overload'],
    'sports.strength-hypertrophy': ['sports.training','sports.progressive-overload'],
    'sports.speed-power': ['sports.training','sports.biomechanics'],
    'sports.recovery': ['sports.training'],
    'sports.rpe-load': ['sports.training'],
    'sports.biomechanics': [],
    'sports.motor-learning': ['sports.specificity'],
    'sports.warmup': ['sports.training'],
    'sports.force-velocity': ['sports.speed-power','sports.biomechanics'],
    'sports.endurance-adaptation': ['sports.energy-systems','sports.vo2max','sports.lactate-threshold'],
    'sports.training-intensity-zones': ['sports.vo2max','sports.lactate-threshold'],
    'sports.workload-monitoring': ['sports.training','sports.rpe-load','sports.recovery'],
    'sports_science.fatigue-monitoring': ['sports.workload-monitoring','sports.recovery'],
    'sports_science.periodization-optimization': ['sports.periodization','sports.workload-monitoring','sports_science.fatigue-monitoring']
  }),
  banking: Object.freeze({
    'banking.liquidity': [],
    'banking.credit-risk': ['banking.liquidity'],
    'banking.capital-adequacy': ['banking.credit-risk'],
    'banking.liquidity-risk-framework': ['banking.liquidity','banking.capital-adequacy'],
    'banking.interest-rate-risk': ['banking.liquidity','banking.capital-adequacy','financial-markets.bond-duration']
  }),
  financial_markets: Object.freeze({
    'finance.compounding': [],
    'financial-markets.bond-duration': ['finance.compounding'],
    'financial-markets.diversification': ['finance.compounding'],
    'financial-markets.derivatives-hedging': ['financial-markets.bond-duration','financial-markets.diversification'],
    'financial-markets.option-pricing': ['financial-markets.derivatives-hedging','finance.compounding']
  }),
  risk_management: Object.freeze({
    'finance.risk-return': [],
    'risk-management.var-es': ['finance.risk-return'],
    'risk-management.stress-testing': ['risk-management.var-es'],
    'risk-management.model-risk-governance': ['risk-management.var-es','risk-management.stress-testing'],
    'risk-management.operational-risk': ['risk-management.stress-testing','risk-management.model-risk-governance']
  }),
  ethics: Object.freeze({
    'ethics.autonomy': [],
    'ethics.normative-frameworks': ['ethics.autonomy'],
    'ethics.ai-fairness': ['ethics.normative-frameworks'],
    'ethics.impact-assessment': ['ethics.normative-frameworks','ethics.ai-fairness'],
    'ethics.value-conflict-analysis': ['ethics.normative-frameworks','ethics.impact-assessment']
  }),
  computer_science: Object.freeze({
    'computer.complexity': [],
    'computer.testing': [],
    'computer.data-structures': ['computer.complexity'],
    'computer.database-normalization': ['computer.data-structures'],
    'computer.machine-learning': ['computer.complexity','computer.data-structures'],
    'computer.transformer-attention': ['computer.machine-learning'],
    'computer.distributed-consensus': ['computer.complexity','computer.data-structures','computer.database-normalization']
  }),
  football: Object.freeze({
    'football.scouting-context': [],
    'football.tactical-analysis': ['football.scouting-context'],
    'football.scouting-evidence-integration': ['football.scouting-context','football.tactical-analysis'],
    'football.player-projection-uncertainty': ['football.scouting-evidence-integration','statistics.regression','research.forecast-calibration']
  }),
  general: Object.freeze({
    'general.systems-thinking': [],
    'general.cross-domain-synthesis': ['general.systems-thinking','research.causal-inference','statistics.time-series-backtesting']
  }),
  economics: Object.freeze({
    'economics.supply-demand': ['economics.opportunity-cost'],
    'economics.inflation': [],
    'economics.gdp': [],
    'economics.opportunity-cost': [],
    'economics.monetary-policy': [],
    'economics.elasticity': ['economics.supply-demand'],
    'economics.market-structures': ['economics.supply-demand'],
    'economics.real-nominal': ['economics.inflation','economics.gdp'],
    'economics.fiscal-policy': ['economics.gdp','economics.opportunity-cost'],
    'economics.inflation-expectations': ['economics.inflation','economics.monetary-policy'],
    'economics.monetary-transmission': ['economics.monetary-policy','economics.inflation-expectations'],
    'economics.exchange-rate-transmission': ['economics.monetary-transmission','economics.gdp']
  }),
  research_methods: Object.freeze({
    'research.evidence': [],
    'research.causality': [],
    'research.forecasting': [],
    'research.p-values-intervals': ['research.evidence'],
    'research.forecast-scoring': ['research.forecasting','statistics.probability'],
    'research.causal-inference': ['research.causality','statistics.regression'],
    'research.preregistration': ['research.causality','research.evidence','research.p-values-intervals'],
    'research.forecast-calibration': ['research.forecast-scoring','research.forecasting','statistics.probability'],
    'research.multiple-testing': ['research.p-values-intervals','research.preregistration','statistics.probability']
  }),
  psychology: Object.freeze({
    'psychology.learning': [],
    'psychology.cognition': [],
    'psychology.motivation': [],
    'psychology.stress': [],
    'psychology.working-memory': ['psychology.cognition'],
    'psychology.operant-learning': ['psychology.learning'],
    'psychology.cognitive-biases': ['psychology.cognition'],
    'psychology.emotion-regulation': ['psychology.stress','psychology.cognition'],
    'psychology.psychometric-validity': ['psychology.cognition','math.statistics'],
    'psychology.decision-under-uncertainty': ['psychology.cognitive-biases','statistics.probability']
  }),
  geography: Object.freeze({
    'geography.earth-systems': [],
    'geography.coordinates': [],
    'geography.population': [],
    'geography.human': ['geography.population'],
    'geography.climate-feedback': ['geography.earth-systems'],
    'geography.hydrological-cycle': ['geography.earth-systems'],
    'geography.gis': ['geography.coordinates','geography.earth-systems'],
    'geography.spatial-autocorrelation': ['geography.gis','geography.population'],
    'geography.climate-scenario-analysis': ['geography.climate-feedback','geography.gis']
  }),
  neuroscience: Object.freeze({
    'neuroscience.brain-organization': [],
    'neuroscience.sensory-motor-pathways': ['neuroscience.brain-organization'],
    'neuroscience.autonomic-regulation': ['neuroscience.brain-organization'],
    'neuroscience.synaptic-transmission': ['neuroscience.sensory-motor-pathways'],
    'neuroscience.neuroplasticity': ['neuroscience.synaptic-transmission'],
    'neuroscience.neural-network-localization': ['neuroscience.brain-organization','neuroscience.sensory-motor-pathways','neuroscience.neuroplasticity'],
    'neuroscience.neural-circuit-plasticity': ['neuroscience.neuroplasticity','neuroscience.brain-organization','neuroscience.synaptic-transmission']
  }),
  linguistics: Object.freeze({
    'linguistics.phonetics': [],
    'linguistics.phonology': ['linguistics.phonetics'],
    'linguistics.morphology': [],
    'linguistics.syntax': ['linguistics.morphology'],
    'linguistics.semantics': [],
    'linguistics.pragmatics': ['linguistics.semantics','linguistics.syntax'],
    'linguistics.lexicography': ['linguistics.morphology','linguistics.semantics'],
    'linguistics.corpus-methods': ['linguistics.semantics'],
    'linguistics.second-language-acquisition': ['linguistics.phonetics','linguistics.morphology','linguistics.semantics'],
    'linguistics.arabic-diglossia': ['linguistics.phonology','linguistics.morphology'],
    'linguistics.multilingual-code-switching': ['linguistics.pragmatics','linguistics.arabic-diglossia'],
    'linguistics.arabizi-normalization': ['linguistics.arabic-diglossia','linguistics.phonetics','linguistics.morphology'],
    'linguistics.sociolinguistics-register': ['linguistics.pragmatics','linguistics.multilingual-code-switching'],
    'linguistics.discourse-cohesion': ['linguistics.syntax','linguistics.semantics','linguistics.pragmatics'],
    'linguistics.arabic-morphosyntax': ['linguistics.arabic-diglossia','linguistics.morphology','linguistics.syntax'],
    'linguistics.cross-language-transfer': ['linguistics.second-language-acquisition','linguistics.multilingual-code-switching','linguistics.syntax','linguistics.semantics'],
    'linguistics.computational-linguistics-evaluation': ['linguistics.corpus-methods','linguistics.syntax','linguistics.semantics'],
    'linguistics.language-competence-evaluation': ['linguistics.corpus-methods','linguistics.discourse-cohesion','linguistics.computational-linguistics-evaluation'],
    'linguistics.prosody-pragmatic-meaning': ['linguistics.phonetics','linguistics.phonology','linguistics.pragmatics']
  })
});

const RUNTIME_ENTRIES = Object.freeze([
  ...getMessinhoCoreKnowledgeEntries(),
  ...MESSINHO_GENERAL_WORLD_KNOWLEDGE,
  ...MESSINHO_MEDICAL_SPORTS_KNOWLEDGE
]);
const BY_KEY = new Map(RUNTIME_ENTRIES.map(item => [item.key,item]));
const PREREQUISITES_BY_KEY = new Map(
  Object.values(CURRICULA).flatMap(map => Object.entries(map))
);

function normalizeLearningText(value) {
  return String(value ?? '').normalize('NFKC').toLocaleLowerCase()
    .normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/gu, ' ');
}

function cleanLearningTarget(value) {
  return String(value ?? '').replace(/[.!؟?]+$/u, '').trim()
    .replace(/^(?:(?:für|zu|über|for|on|about|pour|sur|para|sobre|la|le|les|l'|el|los|las|the|a|an|eine|einen|einem|der|die|das|auf|im|in|على|في|حول)\s+)/iu, '')
    .replace(/\s+(?:bitte|please|por favor|s'il vous plaît)$/iu, '')
    .trim().slice(0, 120);
}

const LEARNING_PATH_REQUEST_PATTERNS = Object.freeze([
  /^(?:bitte\s+)?(?:erstelle|zeige|plane|baue)\s+(?:mir\s+)?(?:einen?\s+)?(?:lern(?:pfad|plan))\s+(?:für|zu|über)\s+(.+?)[.!؟?]*$/iu,
  /^(?:please\s+)?(?:create|show|build|plan)\s+(?:me\s+)?(?:a\s+)?(?:learning path|learning plan)\s+(?:for|on|about)\s+(.+?)[.!؟?]*$/iu,
  /^(?:crée|montre|prépare)\s+(?:moi\s+)?(?:un\s+)?(?:parcours d['’]apprentissage|plan d['’]apprentissage)\s+(?:pour|sur)\s+(.+?)[.!؟?]*$/iu,
  /^(?:crea|muestra|prepara)\s+(?:una\s+)?(?:ruta de aprendizaje|plan de aprendizaje)\s+(?:para|sobre)\s+(.+?)[.!؟?]*$/iu,
  /^(?:أريد|اريد)\s+(?:أن\s+أتعلم|تعلم|مسار تعلم|خطة تعلم)\s*(?:ل|عن)?\s*(.+?)[.!؟?]*$/iu,
  /^(?:علمني|علّمْني|علّمني)\s+(.+?)[.!؟?]*$/iu,
  /^(?:ich möchte|ich will)\s+(.+?)\s+lernen[.!؟?]*$/iu,
  /^(?:i want to learn|i would like to learn)\s+(.+?)[.!؟?]*$/iu,
  /^(?:je veux apprendre|j'aimerais apprendre)\s+(.+?)[.!؟?]*$/iu,
  /^(?:quiero aprender|me gustaría aprender)\s+(.+?)[.!؟?]*$/iu,
  /^(?:lern(?:pfad|plan)|learning path|learning plan)\s*[:：-]\s*(.+?)[.!؟?]*$/iu
]);

export function parseMessinhoRuntimeLearningPathRequest(message) {
  const text = String(message ?? '').trim().slice(0, 1200);
  if (!text) return null;
  for (const pattern of LEARNING_PATH_REQUEST_PATTERNS) {
    const match = text.match(pattern);
    const query = cleanLearningTarget(match?.[1]);
    if (query.length >= 3) return {query};
  }
  return null;
}

function toLearningTarget(entry) {
  return {key:entry.key,title:entry.title,domain:entry.domain,level:entry.level};
}

export function resolveMessinhoRuntimeLearningTarget(query) {
  const targetQuery = cleanLearningTarget(query);
  if (targetQuery.length < 3) return {status:'invalid_query',query:targetQuery,candidates:[]};
  const normalized = normalizeLearningText(targetQuery);
  const broadDomains = Object.freeze({
    'mathematik':'mathematics','mathematics':'mathematics','math':'mathematics',
    'statistik':'statistics','statistics':'statistics',
    'physik':'physics','physics':'physics',
    'chemie':'chemistry','chemistry':'chemistry',
    'biologie':'biology','biology':'biology',
    'geographie':'geography','geography':'geography',
    'psychologie':'psychology','psychology':'psychology',
    'neurowissenschaft':'neuroscience','neurowissenschaften':'neuroscience','neuroscience':'neuroscience',
    'medizin':'medicine','medicine':'medicine',
    'sportwissenschaft':'sports_science','sportwissenschaften':'sports_science','sports science':'sports_science',
    'bankwesen':'banking','banking':'banking',
    'finanzmärkte':'financial_markets','finanzmarkt':'financial_markets','financial markets':'financial_markets',
    'risikomanagement':'risk_management','risk management':'risk_management',
    'ethik':'ethics','ethics':'ethics',
    'informatik':'computer_science','computer science':'computer_science',
    'fußball':'football','fussball':'football','football':'football',
    'wirtschaft':'economics','ökonomie':'economics','economics':'economics',
    'forschungsmethoden':'research_methods','research methods':'research_methods',
    'linguistik':'linguistics','sprachwissenschaft':'linguistics','linguistics':'linguistics'
  });
  const broadDomain = broadDomains[normalized];
  if (broadDomain) {
    const domainCandidates = RUNTIME_ENTRIES.filter(entry => entry.domain === broadDomain).slice(0,5);
    return domainCandidates.length
      ? {status:'needs_clarification',query:targetQuery,candidates:domainCandidates.map(toLearningTarget)}
      : {status:'not_found',query:targetQuery,candidates:[]};
  }
  const containsPhrase = (text, phrase) => text === phrase || (' ' + text + ' ').includes(' ' + phrase + ' ');
  const exactMatches = RUNTIME_ENTRIES.filter(entry => {
    const title = normalizeLearningText(entry.title);
    if (containsPhrase(normalized, title)) return true;
    return (entry.keywords || []).some(keyword => {
      const value = normalizeLearningText(keyword);
      return value.length >= 4 && containsPhrase(normalized, value);
    });
  });
  const candidates = exactMatches.length
    ? exactMatches.slice(0, 6)
    : (getMessinhoCoreKnowledgeContext(targetQuery, {limit:6}).items || [])
      .filter(item => BY_KEY.has(item.key));
  if (!candidates.length) return {status:'not_found',query:targetQuery,candidates:[]};
  if (candidates.length > 1) {
    const first = exactMatches.length ? 1 : Number(candidates[0].relevance || 0);
    const second = exactMatches.length ? 1 : Number(candidates[1].relevance || 0);
    if (exactMatches.length || first - second < 0.08) {
      return {status:'needs_clarification',query:targetQuery,candidates:candidates.slice(0,5).map(toLearningTarget)};
    }
  }
  return {status:'ready',query:targetQuery,target:toLearningTarget(candidates[0]),candidates:[]};
}

export function getMessinhoRuntimeCurriculumSummary() {
  const keys = Object.values(CURRICULA).flatMap(map => Object.keys(map));
  const uniqueKeys = new Set(keys);
  const mappedKeys = keys.filter(key => BY_KEY.has(key));
  const mappedRuntimeKeys = new Set(mappedKeys);
  return Object.freeze({
    version: MESSINHO_RUNTIME_CURRICULUM_VERSION,
    curriculum_count: Object.keys(CURRICULA).length,
    curricula: Object.keys(CURRICULA),
    runtime_entry_count: RUNTIME_ENTRIES.length,
    curriculum_concept_count: keys.length,
    unique_curriculum_concept_count: uniqueKeys.size,
    mapped_concept_count: mappedKeys.length,
    mapped_concepts: mappedKeys,
    unmapped_concepts: keys.filter(key => !BY_KEY.has(key)),
    runtime_entries_without_curriculum: RUNTIME_ENTRIES.filter(item => !mappedRuntimeKeys.has(item.key)).map(item => item.key)
  });
}

export function buildMessinhoRuntimeLearningPath(targetConceptKey) {
  const target = typeof targetConceptKey === 'string' ? targetConceptKey.trim().slice(0,160) : '';
  if (!target) return {status:'invalid_target',ready:false,target_concept_key:null,steps:[],missing_prerequisites:[],cycles:[]};
  const curriculum = Object.entries(CURRICULA).find(([,map]) => Object.hasOwn(map,target));
  if (!curriculum) {
    return {status:'curriculum_not_defined',ready:false,target_concept_key:target,steps:[],missing_prerequisites:[],cycles:[],curriculum_version:MESSINHO_RUNTIME_CURRICULUM_VERSION};
  }
  const [curriculumId,prerequisiteMap] = curriculum;
  // Include all active runtime concepts so cross-domain prerequisites
  // (e.g. statistics -> research methods) resolve instead of appearing missing.
  const concepts = RUNTIME_ENTRIES.map(entry => ({
    concept_key:entry.key,
    title:entry.title,
    knowledge_level:entry.level,
    knowledge_status:'active',
    prerequisites:PREREQUISITES_BY_KEY.get(entry.key)||[]
  }));
  const result = buildMessinhoLearningPath({targetConceptKey:target,concepts});
  const steps = (result.steps || []).map(step => {
    const entry = BY_KEY.get(step.concept_key);
    return {
      ...step,
      definition:entry?.definition || null,
      formula:entry?.formula || null,
      limitations:Array.isArray(entry?.limitations) ? entry.limitations : []
    };
  });
  return {
    ...result,
    steps,
    curriculum_id:curriculumId,
    curriculum_version:MESSINHO_RUNTIME_CURRICULUM_VERSION,
    source_type:'first_party_curated_runtime',
    persistence:'read_only_no_database_writes',
    model_weights_changed:false
  };
}
