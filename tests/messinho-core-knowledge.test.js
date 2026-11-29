import test from 'node:test';
import assert from 'node:assert/strict';
import {MESSINHO_CORE_KNOWLEDGE_VERSION,getMessinhoCoreKnowledgeManifest,getMessinhoCoreKnowledgeContext,getMessinhoCoreKnowledgeEntries,formatMessinhoCoreKnowledgeFallback} from '../backend/messinho-core-knowledge.js';
import {MESSINHO_GENERAL_WORLD_KNOWLEDGE} from '../backend/messinho-general-world-knowledge.js';
import {MESSINHO_MEDICAL_SPORTS_KNOWLEDGE} from '../backend/messinho-medical-sports-knowledge.js';

test('runtime manifest reports exact pack, level and domain counts',()=>{
 const manifest=getMessinhoCoreKnowledgeManifest();
 assert.equal(manifest.entry_count,185);
 assert.equal(manifest.core_entry_count,67);
 assert.equal(manifest.general_world_entry_count,68);
 assert.equal(manifest.medical_sports_entry_count,50);
 assert.deepEqual(manifest.level_counts,{foundational:71,intermediate:68,advanced:46,specialist:0});
 assert.equal(Object.values(manifest.domain_counts).reduce((sum,count)=>sum+count,0),185);
 assert.equal(Object.keys(manifest.domain_counts).length,20);
 assert.equal(manifest.domain_counts.linguistics,19);
 assert.equal(manifest.domain_counts.neuroscience,7);
});

test('core knowledge is loaded and versioned at runtime',()=>{
 const manifest=getMessinhoCoreKnowledgeManifest();
 assert.equal(manifest.loaded,true);
 assert.equal(manifest.version,MESSINHO_CORE_KNOWLEDGE_VERSION);
 assert.ok(manifest.entry_count>=20);
 assert.ok(manifest.domains.includes('medicine'));
 assert.ok(manifest.domains.includes('banking'));
 assert.ok(manifest.domains.includes('chemistry'));
 assert.ok(manifest.entry_count>=38);
});

test('retrieves foundational ACL knowledge without database or external research',()=>{
 const result=getMessinhoCoreKnowledgeContext('Wie lange dauert die Genesung nach einem Kreuzbandriss?');
 assert.equal(result.status,'hit');
 assert.ok(result.items.some(item=>item.key==='medicine.acl'));
 assert.ok(result.items.find(item=>item.key==='medicine.acl').limitations.some(text=>text.includes('pauschale Genesungsdauer')));
});

test('retrieves mathematical, scientific, financial and football foundations',()=>{
 assert.ok(getMessinhoCoreKnowledgeContext('Wie berechne ich Prozent?').items.some(item=>item.key==='math.percentage'));
 assert.ok(getMessinhoCoreKnowledgeContext('Was bedeutet pH-Wert?').items.some(item=>item.key==='chemistry.ph'));
 assert.ok(getMessinhoCoreKnowledgeContext('Wie funktioniert Zinseszins?').items.some(item=>item.key==='finance.compounding'));
 assert.ok(getMessinhoCoreKnowledgeContext('Was bedeutet Liquidität bei einer Bank?').items.some(item=>item.key==='banking.liquidity'));
 assert.ok(getMessinhoCoreKnowledgeContext('Wie bewerte ich einen Fußballspieler?').items.some(item=>item.key==='football.scouting-context'));
 assert.ok(getMessinhoCoreKnowledgeContext('Was ist Neuroplastizität?').items.some(item=>item.key==='medicine.neuroplasticity'));
 assert.ok(getMessinhoCoreKnowledgeContext('Was passiert bei einem Schlaganfall?').items.some(item=>item.key==='medicine.stroke'));
 assert.ok(getMessinhoCoreKnowledgeContext('Wie funktioniert eine Synapse?').items.some(item=>item.key==='medicine.neuron-signalling'));
 assert.ok(getMessinhoCoreKnowledgeContext('Was ist VO2max?').items.some(item=>item.key==='sports.vo2max'));
 assert.ok(getMessinhoCoreKnowledgeContext('Was bedeutet Laktatschwelle?').items.some(item=>item.key==='sports.lactate-threshold'));
 assert.ok(getMessinhoCoreKnowledgeContext('Was ist Periodisierung im Training?').items.some(item=>item.key==='sports.periodization'));
 assert.ok(getMessinhoCoreKnowledgeContext('Wie funktioniert Muskelhypertrophie?').items.some(item=>item.key==='sports.strength-hypertrophy'));
});

test('retrieves psychology, geography, economics and research-method foundations',()=>{
 const cases=[
  ['Was bedeutet Selbstwirksamkeit?','psychology','psychology.motivation'],
  ['Was ist eine Kartenprojektion?','geography','geography.coordinates'],
  ['Wie entsteht Inflation?','economics','economics.inflation'],
  ['Was sind Opportunitätskosten?','economics','economics.opportunity-cost'],
  ['Wie prüft man wissenschaftliche Evidenz?','research_methods','research.evidence']
 ];
 for(const [question,domain,key] of cases){
  const result=getMessinhoCoreKnowledgeContext(question);
  assert.equal(result.detected_domain,domain,question);
  assert.ok(result.items.some(item=>item.key===key),question);
 }
});

test('linguistic knowledge is recognized as its own runtime domain',()=>{
 const phonetics=getMessinhoCoreKnowledgeContext('Erkläre die Phonetik und Artikulation.');
 assert.equal(phonetics.status,'hit');
 assert.equal(phonetics.detected_domain,'linguistics');
 assert.ok(phonetics.items.some(item=>item.key==='linguistics.phonetics'));
 const derja=getMessinhoCoreKnowledgeContext('Was ist der Unterschied zwischen Hocharabisch und tunesischer Derja?');
 assert.equal(derja.status,'hit');
 assert.equal(derja.detected_domain,'linguistics');
 assert.ok(derja.items.some(item=>item.key==='linguistics.arabic-diglossia'));
});

test('does not fabricate a hit for unrelated empty input',()=>{
 assert.deepEqual(getMessinhoCoreKnowledgeContext(''),{status:'miss',version:MESSINHO_CORE_KNOWLEDGE_VERSION,items:[]});
});

test('knowledge is explicitly marked as foundational and not exhaustive expert coverage',()=>{
 const manifest=getMessinhoCoreKnowledgeManifest();
 assert.equal(manifest.source_type,'first_party_curated');
 assert.equal(manifest.external_research_required_for_current_or_specialist_facts,true);
 assert.ok(getMessinhoCoreKnowledgeContext('Kreuzbandriss').items.every(item=>item.level==='foundational'));
});

test('formats a bounded local answer when external evidence is unavailable',()=>{
 const fallback=formatMessinhoCoreKnowledgeFallback('Wie lange dauert die Genesung nach einem Kreuzbandriss?');
 assert.equal(fallback.status,'available');
 assert.match(fallback.reply,/pauschale Genesungsdauer ist fachlich nicht zuverlässig/i);
 assert.match(fallback.reply,/keine vollständige Expertenbewertung/i);
 assert.ok(fallback.items.some(item=>item.key==='medicine.acl'));
});


test('retrieves newly expanded intermediate and advanced knowledge from all runtime packs',()=>{
 const cases=[
  ['Erkläre elektrische Stromkreise und Spannung.','physics.electricity-circuits'],
  ['Was beschreibt die Reaktionskinetik und Aktivierungsenergie?','chemistry.chemical-kinetics'],
  ['Was ist das Hardy-Weinberg-Modell der Populationsgenetik?','biology.population-genetics'],
  ['Wie funktioniert Zeitreihen-Backtesting?','statistics.time-series-backtesting'],
  ['Was ist synaptische Neuroplastizität?','neuroscience.neuroplasticity'],
  ['Wie funktioniert die Meniskusbiomechanik?','medicine.meniscus-biomechanics'],
  ['Was bedeutet Sehnenbiologie und Mechanotransduktion?','medicine.tendon-mechanobiology'],
  ['Was ist psychometrische Messinvarianz?','psychology.psychometric-validity'],
  ['Wie wirken Inflationserwartungen auf Preise?','economics.inflation-expectations'],
  ['Wie misst man Prognosekalibrierung mit dem Brier Score?','research.forecast-calibration'],
  ['Wie funktioniert Transformer Self-Attention?','computer.transformer-attention'],
  ['Was ist der geldpolitische Transmissionsmechanismus?','economics.monetary-transmission'],
  ['Wie funktionieren Ökosysteme und Stoffkreisläufe?','biology.ecology-systems']
 ];
 for(const [question,key] of cases){
  const result=getMessinhoCoreKnowledgeContext(question,{limit:10});
  assert.equal(result.status,'hit',question);
  assert.ok(result.items.some(item=>item.key===key),question+' must retrieve '+key);
 }
});


test('retrieval coverage includes every curated entry across all three runtime packs',()=>{
 const coreEntries=getMessinhoCoreKnowledgeEntries();
 const records=[...coreEntries,...MESSINHO_GENERAL_WORLD_KNOWLEDGE,...MESSINHO_MEDICAL_SPORTS_KNOWLEDGE];
 const manifest=getMessinhoCoreKnowledgeManifest();
 assert.equal(records.length,manifest.entry_count);
 const misses=[];
 for(const item of records){
  const result=getMessinhoCoreKnowledgeContext(item.title,{limit:10});
  if(!result.items.some(found=>found.key===item.key)) misses.push({key:item.key,title:item.title});
 }
 assert.deepEqual(misses,[]);
});

test('retrieves all 19 existing linguistic knowledge concepts and classifies them correctly',()=>{
 const cases=[
  ['Erkläre Phonetik: Artikulation, Akustik und Lautwahrnehmung.','linguistics.phonetics'],
  ['Was beschreibt Phonologie bei Phonemen und Allophonen?','linguistics.phonology'],
  ['Wie funktionieren Wortbildung, Flexion und Morpheme?','linguistics.morphology'],
  ['Wie analysiert man Satzstruktur und grammatische Beziehungen?','linguistics.syntax'],
  ['Was untersucht Semantik bei Wort- und Satzbedeutung?','linguistics.semantics'],
  ['Was bedeutet Pragmatik im Gesprächskontext?','linguistics.pragmatics'],
  ['Was ist Lexikographie und wie wird ein Wörterbuchartikel aufgebaut?','linguistics.lexicography'],
  ['Wie nutzt Korpuslinguistik empirische Sprachbeobachtung?','linguistics.corpus-methods'],
  ['Was ist Zweitspracherwerb und wie übt man wirksam?','linguistics.second-language-acquisition'],
  ['Wie funktioniert Mehrsprachigkeit und Code-Switching?','linguistics.multilingual-code-switching'],
  ['Was ist der Unterschied zwischen Hocharabisch und gesprochenen Varietäten?','linguistics.arabic-diglossia'],
  ['Wie verarbeitet man Arabizi mit mehreren Schriftsystemen?','linguistics.arabizi-normalization'],
  ['Erkläre arabische Wurzelmuster, Klitika und Kongruenz.','linguistics.arabic-morphosyntax'],
  ['Was ist Transfer zwischen verschiedenen Sprachsystemen?','linguistics.cross-language-transfer'],
  ['Wie evaluiert man sprachliche Kompetenz in KI-Systemen?','linguistics.language-competence-evaluation'],
  ['Wie unterscheiden sich Dialekte, Register und soziale Sprachvariation?','linguistics.sociolinguistics-register'],
  ['Was bedeuten Kohäsion und Kohärenz in einer Diskursanalyse?','linguistics.discourse-cohesion'],
  ['Wie prüft man Computerlinguistik und NLP auf Fehler?','linguistics.computational-linguistics-evaluation'],
  ['Wie beeinflusst Prosodie die pragmatische Bedeutung eines Satzes?','linguistics.prosody-pragmatic-meaning']
 ];
 for(const [question,key] of cases){
  const result=getMessinhoCoreKnowledgeContext(question,{limit:10});
  assert.equal(result.status,'hit',question);
  assert.ok(result.items.some(item=>item.key===key),question+' must retrieve '+key);
  assert.equal(result.detected_domain,'linguistics',question);
 }
 const manifest=getMessinhoCoreKnowledgeManifest();
 assert.ok(manifest.domains.includes('linguistics'));
 assert.equal(manifest.entry_count,185);
});

test('retrieves foundational neuroscience and classifies it separately from general medicine',()=>{
 const cases=[
  ['Wie sind Großhirnrinde, Basalganglien, Kleinhirn und Hirnstamm funktionell organisiert?','neuroscience.brain-organization'],
  ['Wie verlaufen sensorische und motorische Bahnen vom Rezeptor zum Gehirn und zurück?','neuroscience.sensory-motor-pathways'],
  ['Wie steuert das autonome Nervensystem Sympathikus und Parasympathikus?','neuroscience.autonomic-regulation']
 ];
 for(const [question,key] of cases){
  const result=getMessinhoCoreKnowledgeContext(question,{limit:10});
  assert.equal(result.status,'hit',question);
  assert.ok(result.items.some(item=>item.key===key),question+' must retrieve '+key);
  assert.equal(result.detected_domain,'neuroscience',question);
 }
});

test('retrieves advanced knowledge in banking, financial markets, risk, ethics and football',()=>{
 const cases=[
  ['Wie bewerten Banken ihre Liquiditätslücken mit LCR und NSFR?','banking.liquidity-risk-framework','banking'],
  ['Wie werden Optionen und Derivate am Finanzmarkt mit Delta-Hedging abgesichert?','financial-markets.derivatives-hedging','financial_markets'],
  ['Wie prüft das Risikomanagement Modellrisiko durch Validierung und Backtesting?','risk-management.model-risk-governance','risk_management'],
  ['Wie führt man eine Ethik-Folgenabschätzung bei einem Wertkonflikt durch?','ethics.impact-assessment','ethics'],
  ['Wie integriert man Spielbeobachtung und Leistungsdaten im Fußballscouting?','football.scouting-evidence-integration','football']
 ];
 for(const [question,key,domain] of cases){
  const result=getMessinhoCoreKnowledgeContext(question,{limit:10});
  assert.equal(result.status,'hit',question);
  assert.ok(result.items.some(item=>item.key===key),question+' must retrieve '+key);
  assert.equal(result.detected_domain,domain,question);
 }
});

test('retrieves the expanded advanced knowledge across all newly deepened domains',()=>{
 const cases=[
  ['Erkläre diskrete Mathematik mit Graphentheorie und Kombinatorik.','math.discrete-mathematics'],
  ['Was bedeutet Partial Pooling in hierarchischen Bayes-Modellen?','statistics.bayesian-hierarchical-models'],
  ['Wie lauten die Maxwell-Gleichungen für elektromagnetische Felder?','physics.maxwell-electromagnetism'],
  ['Wie verknüpft Gibbs-Energie Enthalpie und Entropie in der chemischen Thermodynamik?','chemistry.chemical-thermodynamics'],
  ['Wie beeinflussen DNA-Methylierung und Histonmodifikationen die Genexpression?','biology.epigenetic-regulation'],
  ['Wie funktionieren Raft und Paxos als Konsensverfahren in verteilten Systemen?','computer.distributed-consensus'],
  ['Wie misst eine Bank IRRBB mit EVE und NII?','banking.interest-rate-risk'],
  ['Wie funktioniert Black-Scholes und was messen Delta, Gamma und Vega?','financial-markets.option-pricing'],
  ['Wie steuert man operationelles Risiko über Verlustereignisse und Szenarioanalyse?','risk-management.operational-risk'],
  ['Wie analysiert man einen ethischen Wertkonflikt mit Verhältnismäßigkeit?','ethics.value-conflict-analysis'],
  ['Wie schätzt man Spielerentwicklung mit Unsicherheitsintervallen im Scouting?','football.player-projection-uncertainty'],
  ['Wie kontrolliert Benjamini-Hochberg die False Discovery Rate bei multiplen Tests?','research.multiple-testing'],
  ['Wie wirkt Wechselkurs-Pass-through auf importierte Inflation?','economics.exchange-rate-transmission'],
  ['Wie helfen Basisraten und Erwartungsnutzen bei Entscheidungen unter Unsicherheit?','psychology.decision-under-uncertainty'],
  ['Wie analysiert man regionale Klimarisiken mit SSP-Klimaszenarien?','geography.climate-scenario-analysis'],
  ['Wie erstellt man eine domänenübergreifende Synthese mit Evidenzintegration?','general.cross-domain-synthesis'],
  ['Wie unterscheidet man zentrale und periphere neurologische Läsionen anhand klinischer Muster?','medicine.neurological-localization'],
  ['Wie optimiert man Trainingsperiodisierung mit adaptiver Belastungssteuerung?','sports_science.periodization-optimization'],
  ['Was sind Langzeitpotenzierung und neuronale Schaltkreisplastizität?','neuroscience.neural-circuit-plasticity']
 ];
 for(const [question,key] of cases){
  const result=getMessinhoCoreKnowledgeContext(question,{limit:10});
  assert.equal(result.status,'hit',question);
  assert.ok(result.items.some(item=>item.key===key),question+' must retrieve '+key);
 }
});


test('all 185 curated runtime entries are retrievable by their authored title and keywords',()=>{
 const entries=[
  ...getMessinhoCoreKnowledgeEntries(),
  ...MESSINHO_GENERAL_WORLD_KNOWLEDGE,
  ...MESSINHO_MEDICAL_SPORTS_KNOWLEDGE
 ];
 assert.equal(entries.length,185);
 for(const entry of entries){
  const query=[entry.title,...(entry.keywords||[])].join(' ');
  const result=getMessinhoCoreKnowledgeContext(query,{limit:10});
  assert.equal(result.status,'hit',entry.key);
  assert.ok(result.items.some(item=>item.key===entry.key),'missing retrieval for '+entry.key);
 }
});


test('all 185 knowledge entries satisfy minimum editorial quality metadata',()=>{
 const entries=[
  ...getMessinhoCoreKnowledgeEntries(),
  ...MESSINHO_GENERAL_WORLD_KNOWLEDGE,
  ...MESSINHO_MEDICAL_SPORTS_KNOWLEDGE
 ];
 const allowedLevels=new Set(['foundational','intermediate','advanced','specialist']);
 assert.equal(entries.length,185);
 for(const entry of entries){
  assert.ok(entry.key&&entry.key.trim(),entry.key);
  assert.ok(entry.title&&entry.title.trim(),entry.key);
  assert.ok(entry.domain&&entry.domain.trim(),entry.key);
  assert.ok(allowedLevels.has(entry.level),entry.key);
  assert.ok(Array.isArray(entry.keywords)&&entry.keywords.length>=5,entry.key);
  assert.ok(typeof entry.definition==='string'&&entry.definition.length>=120,entry.key);
  assert.ok(Array.isArray(entry.limitations)&&entry.limitations.length>=1,entry.key);
 }
});
