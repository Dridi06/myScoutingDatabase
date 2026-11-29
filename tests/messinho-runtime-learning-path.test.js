import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMessinhoRuntimeLearningPath,
  getMessinhoRuntimeCurriculumSummary
} from '../backend/messinho-runtime-learning-path.js';

test('runtime curricula cover every curated knowledge entry exactly once',()=>{
 const summary=getMessinhoRuntimeCurriculumSummary();
 assert.equal(summary.curriculum_count,20);
 assert.equal(summary.runtime_entry_count,166);
 assert.equal(summary.curriculum_concept_count,166);
 assert.equal(summary.unique_curriculum_concept_count,166);
 assert.equal(summary.mapped_concept_count,166);
 assert.deepEqual(summary.unmapped_concepts,[]);
 assert.deepEqual(summary.runtime_entries_without_curriculum,[]);
});

test('all 166 runtime knowledge concepts have ready prerequisite-first paths',()=>{
 const summary=getMessinhoRuntimeCurriculumSummary();
 for(const domain of summary.curricula){
  const moduleKeys=Object.keys(({
   mathematics:['math.percentage','math.proportion','math.algebra-functions','math.linear-algebra','math.calculus','math.integral','math.numerical-optimization'],
   statistics:['math.statistics','statistics.correlation','statistics.probability','statistics.regression','statistics.bayes','statistics.time-series','statistics.time-series-backtesting'],
   physics:['physics.newton','physics.energy','physics.momentum','physics.thermodynamics','physics.electricity-circuits','physics.waves-optics','physics.fluid-mechanics'],
   chemistry:['chemistry.conservation','chemistry.ph','chemistry.stoichiometry','chemistry.acid-base-equilibrium','chemistry.chemical-kinetics','chemistry.chemical-equilibrium'],
   biology:['biology.cell','biology.homeostasis','biology.genetics','biology.evolution','biology.population-genetics','biology.physiology-homeostasis','biology.ecology-systems'],
   medicine:['medicine.acl','medicine.evidence','medicine.nervous-system','medicine.neuron-signalling','medicine.neuroplasticity','medicine.stroke','medicine.concussion','medicine.meningeal-red-flags','medicine.meniscus','medicine.tendon','medicine.osteoarthritis','medicine.fracture-healing','medicine.inflammation','medicine.ischaemic-haemorrhagic-stroke','medicine.seizure-basics','medicine.peripheral-nerve-root','medicine.acl-biomechanics','medicine.rotator-cuff','medicine.articular-cartilage','medicine.tissue-load-tolerance','medicine.return-to-sport-criteria','medicine.meniscus-biomechanics','medicine.fracture-healing-phases','medicine.tendon-mechanobiology','medicine.neurological-red-flag-differentiation','medicine.knee-load-biomechanics'],
   sports_science:['sports.training','sports.specificity','sports.energy-systems','sports.vo2max','sports.lactate-threshold','sports.progressive-overload','sports.periodization','sports.strength-hypertrophy','sports.speed-power','sports.recovery','sports.rpe-load','sports.biomechanics','sports.motor-learning','sports.warmup','sports.force-velocity','sports.endurance-adaptation','sports.training-intensity-zones','sports.workload-monitoring','sports_science.fatigue-monitoring'],
   banking:['banking.liquidity','banking.credit-risk','banking.capital-adequacy','banking.liquidity-risk-framework'],
   financial_markets:['finance.compounding','financial-markets.bond-duration','financial-markets.diversification','financial-markets.derivatives-hedging'],
   risk_management:['finance.risk-return','risk-management.var-es','risk-management.stress-testing','risk-management.model-risk-governance'],
   ethics:['ethics.autonomy','ethics.normative-frameworks','ethics.ai-fairness','ethics.impact-assessment'],
   computer_science:['computer.complexity','computer.testing','computer.data-structures','computer.database-normalization','computer.machine-learning','computer.transformer-attention'],
   football:['football.scouting-context','football.tactical-analysis','football.scouting-evidence-integration'],
   general:['general.systems-thinking'],
   economics:['economics.supply-demand','economics.inflation','economics.gdp','economics.opportunity-cost','economics.monetary-policy','economics.elasticity','economics.market-structures','economics.real-nominal','economics.fiscal-policy','economics.inflation-expectations','economics.monetary-transmission'],
   research_methods:['research.evidence','research.causality','research.forecasting','research.p-values-intervals','research.forecast-scoring','research.causal-inference','research.preregistration','research.forecast-calibration'],
   psychology:['psychology.learning','psychology.cognition','psychology.motivation','psychology.stress','psychology.working-memory','psychology.operant-learning','psychology.cognitive-biases','psychology.emotion-regulation','psychology.psychometric-validity'],
   geography:['geography.earth-systems','geography.coordinates','geography.population','geography.human','geography.climate-feedback','geography.hydrological-cycle','geography.gis','geography.spatial-autocorrelation'],
   neuroscience:['neuroscience.brain-organization','neuroscience.sensory-motor-pathways','neuroscience.autonomic-regulation','neuroscience.synaptic-transmission','neuroscience.neuroplasticity','neuroscience.neural-network-localization'],
   linguistics:['linguistics.phonetics','linguistics.phonology','linguistics.morphology','linguistics.syntax','linguistics.semantics','linguistics.pragmatics','linguistics.lexicography','linguistics.corpus-methods','linguistics.second-language-acquisition','linguistics.arabic-diglossia','linguistics.multilingual-code-switching','linguistics.arabizi-normalization','linguistics.sociolinguistics-register','linguistics.discourse-cohesion','linguistics.arabic-morphosyntax','linguistics.cross-language-transfer','linguistics.computational-linguistics-evaluation','linguistics.language-competence-evaluation','linguistics.prosody-pragmatic-meaning']
  })[domain]||[]);
  for(const key of moduleKeys){
   const result=buildMessinhoRuntimeLearningPath(key);
   assert.equal(result.status,'ready',key);
   assert.equal(result.ready,true,key);
   assert.deepEqual(result.missing_prerequisites,[],key);
   assert.deepEqual(result.cycles,[],key);
   assert.equal(result.steps.at(-1).concept_key,key,key);
   assert.ok(result.steps.length>=1,key);
  }
 }
});

test('advanced linguistic paths include their intermediate and foundational prerequisites',()=>{
 const result=buildMessinhoRuntimeLearningPath('linguistics.arabic-morphosyntax');
 const keys=result.steps.map(step=>step.concept_key);
 assert.ok(keys.indexOf('linguistics.morphology')<keys.indexOf('linguistics.arabic-morphosyntax'));
 assert.ok(keys.indexOf('linguistics.syntax')<keys.indexOf('linguistics.arabic-morphosyntax'));
 assert.ok(keys.indexOf('linguistics.arabic-diglossia')<keys.indexOf('linguistics.arabic-morphosyntax'));
 assert.equal(result.curriculum_id,'linguistics');
 assert.equal(result.persistence,'read_only_no_database_writes');
});

test('runtime curriculum does not invent a learning path for unknown targets',()=>{
 const result=buildMessinhoRuntimeLearningPath('not.a.real.concept');
 assert.equal(result.status,'curriculum_not_defined');
 assert.equal(result.ready,false);
 assert.deepEqual(result.steps,[]);
});

test('invalid targets fail closed',()=>{
 assert.equal(buildMessinhoRuntimeLearningPath('').status,'invalid_target');
 assert.equal(buildMessinhoRuntimeLearningPath(null).status,'invalid_target');
});
