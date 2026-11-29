import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  MESSINHO_ONTOLOGY_DOMAINS,
  MESSINHO_ONTOLOGY_SUBDOMAINS,
  classifyMessinhoKnowledgeOntology,
  mapMessinhoCapabilityToOntology,
  mapMessinhoKnowledgeRecordToOntology,
  getMessinhoOntologyCoverage
} from '../backend/messinho-domain-ontology.js';
import { MESSINHO_KNOWLEDGE_DOMAINS, classifyMessinhoKnowledgeDomain } from '../backend/messinho-domain-knowledge.js';

test('ontology v2 preserves all legacy domain identifiers and adds four proposed domains',()=>{
  for(const domain of MESSINHO_KNOWLEDGE_DOMAINS) assert.ok(MESSINHO_ONTOLOGY_DOMAINS.includes(domain));
  for(const domain of ['geography','psychology','neuroscience','linguistics']) assert.ok(MESSINHO_ONTOLOGY_DOMAINS.includes(domain));
  assert.equal(MESSINHO_ONTOLOGY_DOMAINS.length,18);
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

test('geography, psychology, neuroscience and linguistics remain explicit migration-gated domains',()=>{
  const cases=[
    ['Klimatologie und Klimawandel','geography','climatology'],
    ['Kognitive Psychologie und Aufmerksamkeit','psychology','cognitive_psychology'],
    ['Neurophysiologie und Synapsen','neuroscience','neurophysiology'],
    ['Lexikographie und Kollokationen','linguistics','lexicography']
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

test('maps all 23 active core concepts and all 25 technical candidates without activation',async()=>{
  const coreSource=await readFile(new URL('../backend/messinho-core-knowledge.js',import.meta.url),'utf8');
  const core=[...coreSource.matchAll(/\{key:'([^']+)',domain:'([^']+)',level:'([^']+)',title:'([^']+)'/g)]
    .map(match=>({key:match[1],domain:match[2],level:match[3],title:match[4],status:'active'}));
  assert.equal(core.length,23);
  const mappedCore=core.map(mapMessinhoKnowledgeRecordToOntology);
  assert.ok(mappedCore.every(item=>item.domain&&item.mapping_status==='metadata_mapping_only_not_activated'));
  assert.ok(mappedCore.some(item=>item.subdomain==='orthopaedics'));
  assert.ok(mappedCore.some(item=>item.subdomain==='evidence_based_medicine'));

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
