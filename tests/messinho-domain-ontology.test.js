import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MESSINHO_ONTOLOGY_DOMAINS,
  MESSINHO_ONTOLOGY_SUBDOMAINS,
  classifyMessinhoKnowledgeOntology,
  mapMessinhoCapabilityToOntology,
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
    ['Physiologie und Homöostase','physiology']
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
    assert.equal(mapped.mapping_status,'ontology_mapped_not_execution_verified');
  }
});

test('medical and football subdomain vocabularies are explicit and unique',()=>{
  assert.equal(new Set(MESSINHO_ONTOLOGY_SUBDOMAINS.medicine).size,MESSINHO_ONTOLOGY_SUBDOMAINS.medicine.length);
  assert.equal(new Set(MESSINHO_ONTOLOGY_SUBDOMAINS.football).size,MESSINHO_ONTOLOGY_SUBDOMAINS.football.length);
  assert.ok(MESSINHO_ONTOLOGY_SUBDOMAINS.medicine.includes('neurology'));
  assert.ok(MESSINHO_ONTOLOGY_SUBDOMAINS.football.includes('goalkeeper_analysis'));
});
