import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  MESSINHO_ONTOLOGY_DOMAINS,
  MESSINHO_ONTOLOGY_SUBDOMAINS,
  classifyMessinhoKnowledgeOntology,
  mapMessinhoCapabilityToOntology,
  mapMessinhoKnowledgeRecordToOntology,
  getMessinhoOntologyCoverage,
  getMessinhoOntologyRuleDiagnostics
} from '../backend/messinho-domain-ontology.js';
import { getMessinhoCoreKnowledgeManifest, getMessinhoCoreKnowledgeEntries } from '../backend/messinho-core-knowledge.js';
import { MESSINHO_KNOWLEDGE_DOMAINS, classifyMessinhoKnowledgeDomain } from '../backend/messinho-domain-knowledge.js';
import { MESSINHO_GENERAL_WORLD_KNOWLEDGE } from '../backend/messinho-general-world-knowledge.js';
import { MESSINHO_MEDICAL_SPORTS_KNOWLEDGE } from '../backend/messinho-medical-sports-knowledge.js';

test('ontology rule registry contains only valid domain and subdomain regex tuples',()=>{
  const diagnostics=getMessinhoOntologyRuleDiagnostics();
  assert.equal(diagnostics.subdomain_rules.is_array,true);
  assert.equal(diagnostics.domain_rules.is_array,true);
  assert.deepEqual(diagnostics.subdomain_rules.invalid_indices,[]);
  assert.deepEqual(diagnostics.domain_rules.invalid_indices,[]);
});

test('forecasting and stress-testing classifiers do not match empty text or unrelated domains',()=>{
  const stress=classifyMessinhoKnowledgeOntology('Szenarioanalyse für ein Extremrisiko und Stresstest');
  assert.equal(stress.domain,'risk_management');
  assert.equal(stress.subdomain,'stress_testing');

  const forecast=classifyMessinhoKnowledgeOntology('Prognosekalibrierung und Forecast Evaluation');
  assert.equal(forecast.domain,'research_methods');
  assert.ok(['forecasting_and_calibration','forecast_evaluation'].includes(forecast.subdomain));

  const medicine=classifyMessinhoKnowledgeOntology('Grundlagen der klinischen Medizin');
  assert.equal(medicine.domain,'medicine');

  const unknown=classifyMessinhoKnowledgeOntology('Freies Thema ohne Klassifikationshinweis');
  assert.equal(unknown.domain,'general');
  assert.equal(unknown.subdomain,null);
});

test('ontology v2 preserves all legacy domain identifiers and includes every existing knowledge domain',()=>{
  for(const domain of MESSINHO_KNOWLEDGE_DOMAINS) assert.ok(MESSINHO_ONTOLOGY_DOMAINS.includes(domain));
  for(const domain of ['geography','psychology','neuroscience','linguistics','economics','research_methods']) assert.ok(MESSINHO_ONTOLOGY_DOMAINS.includes(domain));
  assert.equal(MESSINHO_ONTOLOGY_DOMAINS.length,20);
});

test('medical specialties classify to medicine subdomains without changing legacy storage domain',()=>{
  const cases=[
    ['Neurologie und Parkinson','neurology'],
    ['Orthopädie und vorderes Kreuzband','orthopaedics'],
    ['Innere Medizin und Kardiologie','internal_medicine'],
    ['Chirurgische Versorgung','surgery'],
    ['Pharmakologie und Wechselwirkungen','pharmacology'],
    ['Pathologie und Entzündung','pathology'],
    ['Sportmedizin und Return to Play','sports_medicine'],
    ['Evidenzbasierte Medizin und Leitlinien','evidence_based_medicine'],
    ['Anatomie des Kniegelenks','anatomy'],
    ['Medizinische Physiologie des Herz-Kreislauf-Systems','physiology']
  ];
  for(const [text,subdomain] of cases){
    const result=classifyMessinhoKnowledgeOntology(text);
    assert.equal(result.domain,'medicine',text);
    assert.equal(result.subdomain,subdomain,text);
    assert.equal(result.legacy_domain,'medicine');
    assert.equal(result.requires_subdomain_column,true);
    assert.equal(result.persistable_without_schema_change,false);
  }
});

test('geography, psychology and neuroscience remain explicit migration-gated domains',()=>{
  const cases=[
    ['Klimatologie und Klimawandel','geography','climatology'],
    ['Kognitive Psychologie und Aufmerksamkeit','psychology','cognitive_psychology'],
    ['Neurophysiologie und Synapsen','neuroscience','neurophysiology']
  ];
  for(const [text,domain,subdomain] of cases){
    const result=classifyMessinhoKnowledgeOntology(text);
    assert.equal(result.domain,domain,text);
    assert.equal(result.subdomain,subdomain,text);
    assert.equal(result.legacy_domain,'general');
    assert.equal(result.requires_domain_migration,true);
    assert.equal(result.persistable_without_schema_change,false);
  }
});

test('linguistics is classified by the ontology but remains gated from legacy database persistence',()=>{
  assert.equal(MESSINHO_KNOWLEDGE_DOMAINS.includes('linguistics'),false);
  const detected=classifyMessinhoKnowledgeOntology('Lexikographie und Kollokationen');
  assert.equal(detected.domain,'linguistics');
  assert.equal(detected.subdomain,'lexicography');
  assert.equal(detected.legacy_domain,'general');
  assert.equal(detected.requires_domain_migration,true);
  assert.equal(detected.persistable_without_schema_change,false);
  const mapped=mapMessinhoKnowledgeRecordToOntology({
    concept_key:'linguistics.lexicography',domain:'linguistics',
    title:'Lexikographie und Kollokationen',level:'intermediate',status:'active'
  });
  assert.equal(mapped.domain,'linguistics');
  assert.equal(mapped.legacy_domain,'general');
  assert.equal(mapped.requires_domain_migration,true);
  assert.equal(mapped.requires_subdomain_column,true);
  assert.equal(mapped.persistable_without_schema_change,false);
});

test('economics and research-methods knowledge are explicit and migration-gated',()=>{
  const cases=[
    ['Angebot und Nachfrage bestimmen den Marktpreis','economics','supply_and_demand'],
    ['Inflation und Kaufkraft','economics','inflation_and_price_indices'],
    ['Bruttoinlandsprodukt und Wertschöpfung','economics','gross_domestic_product'],
    ['Geldpolitik der Zentralbank','economics','monetary_policy'],
    ['Opportunitätskosten und Knappheit','economics','scarcity_and_choice'],
    ['Wissenschaftliche Quellenkritik','research_methods','source_criticism'],
    ['Randomisierung und Studiendesign','research_methods','research_design'],
    ['Prognose und Kalibrierung','research_methods','forecasting_and_calibration']
  ];
  for(const [text,domain,subdomain] of cases){
    const result=classifyMessinhoKnowledgeOntology(text);
    assert.equal(result.domain,domain,text);
    assert.equal(result.subdomain,subdomain,text);
    assert.equal(result.legacy_domain,'general');
    assert.equal(result.requires_domain_migration,true);
  }
  const economics=mapMessinhoKnowledgeRecordToOntology({
    concept_key:'economics.inflation',domain:'economics',topic:'Volkswirtschaft',
    title:'Inflation und Kaufkraft',status:'active'
  });
  assert.equal(economics.domain,'economics');
  assert.equal(economics.subdomain,'inflation_and_price_indices');
  assert.equal(economics.legacy_domain,'general');
  assert.equal(economics.requires_domain_migration,true);
  const research=mapMessinhoKnowledgeRecordToOntology({
    concept_key:'research.evidence',domain:'research_methods',topic:'Wissenschaft',
    title:'Wissenschaftliche Evidenz und Quellenkritik',status:'active'
  });
  assert.equal(research.domain,'research_methods');
  assert.equal(research.subdomain,'source_criticism');
  assert.equal(research.requires_domain_migration,true);
});

test('legacy classifier remains backward compatible for existing domain examples',()=>{
  const cases=[
    ['Erkläre eine Gleichung','mathematics'],
    ['Was ist eine chemische Reaktion?','chemistry'],
    ['Was ist Forschungsethik?','ethics'],
    ['Wie funktioniert VO2max?','sports_science'],
    ['Wie funktioniert Scouting im Fußball?','football']
  ];
  for(const [text,domain] of cases) assert.equal(classifyMessinhoKnowledgeDomain(text),domain,text);
});

test('all 100 catalogue capabilities map to football with declared cross-domain dependencies',()=>{
  const coverage=getMessinhoOntologyCoverage();
  assert.equal(coverage.capability_catalogue_count,100);
  assert.equal(coverage.mapped_capability_count,100);
  assert.deepEqual(coverage.unmapped_capability_ids,[]);
  assert.equal(coverage.mapping_is_execution_proof,false);
  for(const id of ['holistic_player_analysis','overall_score','supervised_learning','automated_talent_search']){
    const mapped=mapMessinhoCapabilityToOntology(id);
    assert.equal(mapped.primary_domain,'football');
    assert.ok(mapped.subdomain);
    assert.ok(mapped.cross_domains.length>0);
    assert.ok(MESSINHO_ONTOLOGY_SUBDOMAINS.football.includes(mapped.subdomain),id+' maps to an undeclared subdomain');
    assert.equal(mapped.mapping_status,'ontology_mapped_not_execution_verified');
  }
});

test('medical and football subdomain vocabularies are explicit and unique',()=>{
  assert.equal(new Set(MESSINHO_ONTOLOGY_SUBDOMAINS.medicine).size,MESSINHO_ONTOLOGY_SUBDOMAINS.medicine.length);
  assert.equal(new Set(MESSINHO_ONTOLOGY_SUBDOMAINS.football).size,MESSINHO_ONTOLOGY_SUBDOMAINS.football.length);
  assert.ok(MESSINHO_ONTOLOGY_SUBDOMAINS.medicine.includes('neurology'));
  assert.ok(MESSINHO_ONTOLOGY_SUBDOMAINS.football.includes('goalkeeper_analysis'));
});

test('existing knowledge records are mapped without activating candidates or losing legacy domains',()=>{
  const existing=mapMessinhoKnowledgeRecordToOntology({
    concept_key:'medicine.acl',domain:'medicine',topic:'Orthopädie',
    title:'Vorderes Kreuzband und Rehabilitation',level:'foundational',status:'active'
  });
  assert.equal(existing.domain,'medicine');
  assert.equal(existing.subdomain,'orthopaedics');
  assert.equal(existing.legacy_domain,'medicine');
  assert.equal(existing.persistable_without_schema_change,false);
  assert.equal(existing.knowledge_status,'active');

  const candidate=mapMessinhoKnowledgeRecordToOntology({
    concept_key:'computer_science.ai.machine_learning',domain:'computer_science',
    topic:'Machine Learning',title:'Grundlagen des maschinellen Lernens',
    level:'specialist',status:'candidate'
  });
  assert.equal(candidate.domain,'computer_science');
  assert.equal(candidate.subdomain,'machine_learning');
  assert.equal(candidate.knowledge_status,'candidate');
  assert.equal(candidate.requires_subdomain_column,true);
  assert.equal(candidate.mapping_status,'metadata_mapping_only_not_activated');
});

test('general medicine and linguistics topics do not silently fall into unrelated domains',()=>{
  assert.equal(classifyMessinhoKnowledgeOntology('Grundlagen der klinischen Medizin').domain,'medicine');
  assert.equal(classifyMessinhoKnowledgeOntology('Einführung in die Linguistik').domain,'linguistics');
});

test('maps core, general-world, medical and technical candidate knowledge without activation',async()=>{
  const core=getMessinhoCoreKnowledgeEntries().map(item=>({...item,status:'active'}));
  assert.ok(core.length>=23);
  assert.equal(new Set(core.map(item=>item.key)).size,core.length,'core knowledge keys must be unique');
  const coreManifest=getMessinhoCoreKnowledgeManifest();
  assert.equal(coreManifest.entry_count,core.length+MESSINHO_GENERAL_WORLD_KNOWLEDGE.length+MESSINHO_MEDICAL_SPORTS_KNOWLEDGE.length);
  assert.equal(coreManifest.entry_count,185);
  assert.deepEqual(coreManifest.level_counts,{foundational:71,intermediate:68,advanced:46,specialist:0});
  assert.equal(Object.values(coreManifest.domain_counts).reduce((sum,count)=>sum+count,0),185);
  assert.equal(coreManifest.domain_counts.linguistics,19);
  assert.equal(coreManifest.domain_counts.neuroscience,7);
  const linguisticEntries=MESSINHO_GENERAL_WORLD_KNOWLEDGE.filter(item=>item.domain==='linguistics');
  assert.equal(linguisticEntries.length,19);
  assert.equal(new Set(linguisticEntries.map(item=>item.key)).size,19);
  const mappedLinguistics=linguisticEntries.map(mapMessinhoKnowledgeRecordToOntology);
  assert.ok(mappedLinguistics.every(item=>item.domain==='linguistics'&&item.mapping_status==='metadata_mapping_only_not_activated'));
  assert.deepEqual(coreManifest.levels,['advanced','foundational','intermediate']);
  assert.equal(coreManifest.domains.length,20);
  assert.ok(coreManifest.domains.includes('linguistics'));
  assert.ok(coreManifest.domains.every(domain=>MESSINHO_ONTOLOGY_DOMAINS.includes(domain)));
  const mappedCore=core.map(mapMessinhoKnowledgeRecordToOntology);
  assert.ok(mappedCore.every(item=>item.domain&&item.mapping_status==='metadata_mapping_only_not_activated'));
  assert.ok(mappedCore.some(item=>item.subdomain==='orthopaedics'));
  assert.ok(mappedCore.some(item=>item.subdomain==='evidence_based_medicine'));
  for(const item of mappedCore){
    if(item.subdomain) assert.ok(MESSINHO_ONTOLOGY_SUBDOMAINS[item.domain]?.includes(item.subdomain),item.concept_key+' has an undeclared subdomain '+item.subdomain);
  }
  const coreByKey=new Map(mappedCore.map(item=>[item.concept_key,item]));
  assert.equal(coreByKey.get('math.linear-algebra').subdomain,'linear_algebra');
  assert.equal(coreByKey.get('math.calculus').subdomain,'calculus');
  assert.equal(coreByKey.get('physics.thermodynamics').subdomain,'thermodynamics');
  assert.equal(coreByKey.get('biology.evolution').subdomain,'evolution');
  assert.equal(coreByKey.get('computer.data-structures').subdomain,'data_structures');
  assert.equal(coreByKey.get('banking.credit-risk').subdomain,'credit_and_lending');
  assert.equal(coreByKey.get('banking.capital-adequacy').subdomain,'capital_and_funding');
  assert.equal(coreByKey.get('financial-markets.bond-duration').subdomain,'equities_and_bonds');
  assert.equal(coreByKey.get('financial-markets.diversification').subdomain,'portfolio_theory');
  assert.equal(coreByKey.get('risk-management.var-es').subdomain,'quantitative_risk');
  assert.equal(coreByKey.get('risk-management.stress-testing').subdomain,'stress_testing');
  assert.equal(coreByKey.get('ethics.normative-frameworks').subdomain,'normative_ethics');
  assert.equal(coreByKey.get('ethics.ai-fairness').subdomain,'ai_ethics');
  assert.equal(coreByKey.get('math.numerical-optimization').subdomain,'optimization');
  assert.equal(coreByKey.get('statistics.time-series-backtesting').subdomain,'time_series_and_forecasting');
  assert.equal(coreByKey.get('physics.fluid-mechanics').subdomain,'fluid_mechanics');
  assert.equal(coreByKey.get('chemistry.chemical-equilibrium').subdomain,'chemical_equilibrium');
  assert.equal(coreByKey.get('biology.population-genetics').subdomain,'genetics');
  assert.equal(coreByKey.get('computer.transformer-attention').subdomain,'machine_learning');
  assert.equal(coreByKey.get('economics.monetary-transmission').subdomain,'monetary_policy');
  assert.equal(coreByKey.get('research.preregistration').subdomain,'reproducibility');

  const mappedWorld=MESSINHO_GENERAL_WORLD_KNOWLEDGE.map(item=>mapMessinhoKnowledgeRecordToOntology({...item,status:'active'}));
  const mappedMedical=MESSINHO_MEDICAL_SPORTS_KNOWLEDGE.map(item=>mapMessinhoKnowledgeRecordToOntology({...item,status:'active'}));
  assert.equal(mappedWorld.length,MESSINHO_GENERAL_WORLD_KNOWLEDGE.length);
  assert.equal(mappedMedical.length,MESSINHO_MEDICAL_SPORTS_KNOWLEDGE.length);
  assert.ok(mappedWorld.every(item=>item.domain&&item.mapping_status==='metadata_mapping_only_not_activated'));
  assert.ok(mappedMedical.every(item=>item.domain&&item.mapping_status==='metadata_mapping_only_not_activated'));
  assert.ok(mappedWorld.some(item=>item.domain==='economics'&&item.subdomain==='supply_and_demand'));
  assert.ok(mappedWorld.some(item=>item.domain==='research_methods'&&item.subdomain==='source_criticism'));
  assert.ok(mappedMedical.some(item=>item.domain==='medicine'&&item.subdomain==='neurology'));
  const allMapped=[...mappedWorld,...mappedMedical];
  for(const item of allMapped){
    if(item.subdomain) assert.ok(MESSINHO_ONTOLOGY_SUBDOMAINS[item.domain]?.includes(item.subdomain),item.concept_key+' has an undeclared subdomain '+item.subdomain);
  }
  const byKey=new Map(allMapped.map(item=>[item.concept_key,item]));
  assert.equal(byKey.size,allMapped.length,'world and medical knowledge keys must be unique');
  assert.equal(byKey.get('psychology.working-memory').subdomain,'working_memory');
  assert.equal(byKey.get('economics.elasticity').subdomain,'price_elasticity');
  assert.equal(byKey.get('research.p-values-intervals').subdomain,'statistical_inference');
  assert.equal(byKey.get('physics.electricity-circuits').subdomain,'electricity_and_magnetism');
  assert.equal(byKey.get('physics.waves-optics').subdomain,'waves_and_optics');
  assert.equal(byKey.get('chemistry.acid-base-equilibrium').subdomain,'acid_base_chemistry');
  assert.equal(byKey.get('chemistry.chemical-kinetics').subdomain,'chemical_kinetics');
  assert.equal(byKey.get('biology.physiology-homeostasis').subdomain,'homeostasis');
  assert.equal(byKey.get('biology.ecology-systems').subdomain,'ecology');
  assert.equal(byKey.get('statistics.time-series').subdomain,'time_series_and_forecasting');
  assert.equal(byKey.get('research.causal-inference').subdomain,'causal_inference');
  assert.equal(byKey.get('sports.force-velocity').subdomain,'force_velocity_and_power');
  assert.equal(byKey.get('medicine.seizure-basics').subdomain,'neurology');
  assert.equal(byKey.get('medicine.rotator-cuff').subdomain,'orthopaedics');
  assert.equal(byKey.get('medicine.return-to-sport-criteria').subdomain,'sports_medicine');
  assert.equal(byKey.get('neuroscience.synaptic-transmission').subdomain,'neurophysiology');
  assert.equal(byKey.get('neuroscience.neuroplasticity').subdomain,'neuroplasticity');
  assert.equal(byKey.get('medicine.meniscus-biomechanics').subdomain,'orthopaedics');
  assert.equal(byKey.get('medicine.fracture-healing-phases').subdomain,'orthopaedics');
  assert.equal(byKey.get('psychology.psychometric-validity').subdomain,'cognitive_psychology');
  assert.equal(byKey.get('geography.spatial-autocorrelation').subdomain,'geospatial_analysis');
  assert.equal(byKey.get('economics.inflation-expectations').subdomain,'inflation_and_price_indices');
  assert.equal(byKey.get('research.forecast-calibration').subdomain,'forecasting_and_calibration');
  assert.equal(byKey.get('neuroscience.neural-network-localization').subdomain,'brain_systems');
  assert.equal(byKey.get('neuroscience.brain-organization').subdomain,'brain_systems');
  assert.equal(byKey.get('neuroscience.sensory-motor-pathways').subdomain,'sensory_motor_systems');
  assert.equal(byKey.get('neuroscience.autonomic-regulation').subdomain,'autonomic_nervous_system');
  assert.equal(coreByKey.get('football.scouting-evidence-integration').subdomain,'player_evaluation_and_projection');
  assert.equal(byKey.get('medicine.tendon-mechanobiology').subdomain,'orthopaedics');
  assert.equal(byKey.get('medicine.neurological-red-flag-differentiation').subdomain,'neurology');
  assert.equal(byKey.get('medicine.knee-load-biomechanics').subdomain,'orthopaedics');
  assert.equal(byKey.get('sports_science.fatigue-monitoring').subdomain,'recovery_and_adaptation');
  assert.equal(coreByKey.get('math.discrete-mathematics').subdomain,'discrete_mathematics');
  assert.equal(coreByKey.get('statistics.bayesian-hierarchical-models').subdomain,'bayesian_statistics');
  assert.equal(coreByKey.get('physics.maxwell-electromagnetism').subdomain,'electricity_and_magnetism');
  assert.equal(coreByKey.get('chemistry.chemical-thermodynamics').subdomain,'thermochemistry');
  assert.equal(coreByKey.get('biology.epigenetic-regulation').subdomain,'molecular_biology');
  assert.equal(coreByKey.get('computer.distributed-consensus').subdomain,'distributed_systems');
  assert.equal(coreByKey.get('banking.interest-rate-risk').subdomain,'interest_rate_risk');
  assert.equal(coreByKey.get('financial-markets.option-pricing').subdomain,'derivatives');
  assert.equal(coreByKey.get('risk-management.operational-risk').subdomain,'operational_risk');
  assert.equal(coreByKey.get('ethics.value-conflict-analysis').subdomain,'applied_ethics');
  assert.equal(coreByKey.get('football.player-projection-uncertainty').subdomain,'player_evaluation_and_projection');
  assert.equal(coreByKey.get('research.multiple-testing').subdomain,'multiple_testing');
  assert.equal(byKey.get('economics.exchange-rate-transmission').subdomain,'international_economics');
  assert.equal(byKey.get('psychology.decision-under-uncertainty').subdomain,'cognitive_biases');
  assert.equal(byKey.get('geography.climate-scenario-analysis').subdomain,'climatology');
  assert.equal(byKey.get('general.cross-domain-synthesis').subdomain,'cross_domain_synthesis');
  assert.equal(byKey.get('medicine.neurological-localization').subdomain,'neurology');
  assert.equal(byKey.get('sports_science.periodization-optimization').subdomain,'training_science');
  assert.equal(byKey.get('neuroscience.neural-circuit-plasticity').subdomain,'neuroplasticity');
  assert.equal(byKey.get('linguistics.phonetics').subdomain,'phonetics');
  assert.equal(byKey.get('linguistics.phonology').subdomain,'phonology');
  assert.equal(byKey.get('linguistics.morphology').subdomain,'morphology');
  assert.equal(byKey.get('linguistics.syntax').subdomain,'syntax');
  assert.equal(byKey.get('linguistics.semantics').subdomain,'semantics');
  assert.equal(byKey.get('linguistics.pragmatics').subdomain,'pragmatics');
  assert.equal(byKey.get('linguistics.lexicography').subdomain,'lexicography');
  assert.equal(byKey.get('linguistics.corpus-methods').subdomain,'corpus_linguistics');
  assert.equal(byKey.get('linguistics.second-language-acquisition').subdomain,'language_acquisition');
  assert.equal(byKey.get('linguistics.multilingual-code-switching').subdomain,'multilingualism');
  assert.equal(byKey.get('linguistics.arabic-diglossia').subdomain,'diglossia_and_varieties');
  assert.equal(byKey.get('linguistics.arabizi-normalization').subdomain,'orthography_and_transliteration');
  assert.equal(byKey.get('linguistics.arabic-morphosyntax').subdomain,'arabic_morphosyntax');
  assert.equal(byKey.get('linguistics.cross-language-transfer').subdomain,'comparative_linguistics');
  assert.equal(byKey.get('linguistics.language-competence-evaluation').subdomain,'language_evaluation');
  assert.equal(byKey.get('linguistics.sociolinguistics-register').subdomain,'sociolinguistics');
  assert.equal(byKey.get('linguistics.discourse-cohesion').subdomain,'discourse_analysis');
  assert.equal(byKey.get('linguistics.computational-linguistics-evaluation').subdomain,'computational_linguistics');
  assert.equal(byKey.get('linguistics.prosody-pragmatic-meaning').subdomain,'prosody');
  const allKeys=[...core,...MESSINHO_GENERAL_WORLD_KNOWLEDGE,...MESSINHO_MEDICAL_SPORTS_KNOWLEDGE].map(item=>item.key);
  assert.equal(new Set(allKeys).size,allKeys.length,'all active knowledge packs must use globally unique keys');
  assert.equal(allKeys.length,185);

  const candidatePackage=JSON.parse(await readFile(new URL('../knowledge-candidates/messinho-technical-intelligence-foundations.v2.json',import.meta.url),'utf8'));
  assert.equal(candidatePackage.concepts.length,25);
  const mappedCandidates=candidatePackage.concepts.map(mapMessinhoKnowledgeRecordToOntology);
  assert.ok(mappedCandidates.every(item=>item.domain==='computer_science'));
  assert.ok(mappedCandidates.every(item=>item.knowledge_status==='candidate'));
  assert.ok(mappedCandidates.every(item=>item.mapping_status==='metadata_mapping_only_not_activated'));
});


test('unknown stored domains use text classification without pretending the legacy value is valid',()=>{
  const mapped=mapMessinhoKnowledgeRecordToOntology({
    concept_key:'future.geo.climate',domain:'future_domain',
    topic:'Klimatologie',title:'Klimawandel und Klimasysteme',
    level:'intermediate',status:'candidate'
  });
  assert.equal(mapped.domain,'geography');
  assert.equal(mapped.subdomain,'climatology');
  assert.equal(mapped.legacy_domain,'general');
  assert.equal(mapped.requires_domain_migration,true);
  assert.equal(mapped.requires_subdomain_column,true);
  assert.equal(mapped.persistable_without_schema_change,false);
  assert.equal(mapped.knowledge_status,'candidate');
});

test('unknown domains without classifiable text fall back explicitly to general',()=>{
  const mapped=mapMessinhoKnowledgeRecordToOntology({
    domain:'not_a_real_domain',topic:'Freies Thema',
    title:'Unklassifizierter Eintrag',status:'candidate'
  });
  assert.equal(mapped.domain,'general');
  assert.equal(mapped.legacy_domain,'general');
  assert.equal(mapped.subdomain,null);
  assert.equal(mapped.persistable_without_schema_change,true);
  assert.equal(mapped.mapping_status,'metadata_mapping_only_not_activated');
});

test('explicit legacy domain is preserved when text points to a different domain',()=>{
  const mapped=mapMessinhoKnowledgeRecordToOntology({
    domain:'medicine',topic:'Psychologie und Aufmerksamkeit',
    title:'Kognitive Prozesse',status:'candidate'
  });
  assert.equal(mapped.domain,'medicine');
  assert.equal(mapped.subdomain,null);
  assert.equal(mapped.legacy_domain,'medicine');
  assert.equal(mapped.requires_domain_migration,false);
  assert.equal(mapped.requires_subdomain_column,false);
  assert.equal(mapped.persistable_without_schema_change,true);
});

test('inflation expectations outrank embedded monetary-policy vocabulary',()=>{
  const inflation=classifyMessinhoKnowledgeOntology('Inflationserwartungen und Preis-Lohn-Dynamik im Kontext geldpolitischer Ziele');
  assert.equal(inflation.domain,'economics');
  assert.equal(inflation.subdomain,'inflation_and_price_indices');
  const monetary=classifyMessinhoKnowledgeOntology('Geldpolitischer Transmissionsmechanismus und Zinskanal');
  assert.equal(monetary.domain,'economics');
  assert.equal(monetary.subdomain,'monetary_policy');
});

test('applied ethics and football evidence integration map to their declared subdomains',()=>{
  const ethics=classifyMessinhoKnowledgeOntology('Ethische Folgenabschätzung für einen Wertkonflikt mit menschlicher Aufsicht');
  assert.equal(ethics.domain,'ethics');
  assert.equal(ethics.subdomain,'applied_ethics');
  const football=classifyMessinhoKnowledgeOntology('Wie integriere ich Spielbeobachtung und Leistungsdaten im Fußballscouting?');
  assert.equal(football.domain,'football');
  assert.equal(football.subdomain,'player_evaluation_and_projection');
});

