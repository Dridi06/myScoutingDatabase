/**
 * MESSINHO Domain Ontology v2 – additive classification and capability mapping.
 *
 * The ontology proposal is intentionally separate from persisted domain values.
 * It can classify proposed domains/subdomains, but it never writes to the DB
 * and never silently coerces a new domain into an existing value.
 */
import { getMessinhoCapabilityCatalog } from './messinho-capabilities.js';
const LEGACY_DOMAINS = Object.freeze([
  'mathematics','physics','chemistry','biology','medicine','ethics','risk_management',
  'banking','financial_markets','statistics','sports_science','football','computer_science','general'
]);

export const MESSINHO_ONTOLOGY_VERSION = '2.0.0-proposal';

export const MESSINHO_ONTOLOGY_DOMAINS = Object.freeze([
  ...LEGACY_DOMAINS.filter(domain => domain !== 'general'),
  'geography','psychology','neuroscience','linguistics','economics','research_methods','general'
]);

export const MESSINHO_ONTOLOGY_SUBDOMAINS = Object.freeze({
  mathematics: Object.freeze(['arithmetic_and_proportions','algebra','geometry','calculus','linear_algebra','optimization','numerical_methods', 'discrete_mathematics']),
  statistics: Object.freeze(['probability','descriptive_statistics','inferential_statistics','regression','causal_inference','time_series_and_forecasting', 'bayesian_statistics']),
  physics: Object.freeze(['classical_mechanics','energy_and_work','thermodynamics','waves_and_optics','electricity_and_magnetism','fluid_mechanics']),
  chemistry: Object.freeze(['general_chemistry','atomic_structure','chemical_bonding','stoichiometry','acid_base_chemistry','chemical_equilibrium','thermochemistry','chemical_kinetics']),
  biology: Object.freeze(['cell_biology','genetics','molecular_biology','physiology','homeostasis','evolution','ecology']),
  geography: Object.freeze(['physical_geography','human_geography','climatology','geospatial_analysis','demographics']),
  psychology: Object.freeze(['cognitive_psychology','working_memory','learning_theory','cognitive_biases','emotion_regulation','developmental_psychology','social_psychology','personality_psychology','educational_psychology','applied_psychology']),
  neuroscience: Object.freeze(['neuroanatomy','neurophysiology','cognition','memory','neuroplasticity','brain_systems','sensory_motor_systems','autonomic_nervous_system']),
  medicine: Object.freeze(['anatomy','physiology','neurology','orthopaedics','internal_medicine','surgery','pathology','pharmacology','sports_medicine','evidence_based_medicine']),
  sports_science: Object.freeze(['exercise_physiology','training_science','biomechanics','motor_control','performance_testing','recovery_and_adaptation','force_velocity_and_power','endurance_physiology','intensity_zones','workload_monitoring']),
  football: Object.freeze([
    'player_identity_and_data_quality','position_and_role_models','technical_analysis','tactical_analysis',
    'physical_profile','cognitive_and_decision_analysis','defensive_analysis','attacking_analysis',
    'goalkeeper_analysis','video_and_event_analysis','match_context_and_opposition',
    'league_and_competition_context','youth_and_age_relative_development','talent_identification',
    'player_projection_and_uncertainty','injury_availability_and_return_to_play',
    'squad_building_and_team_needs','recruitment_and_transfer_strategy','contract_and_market_analysis',
    'scout_calibration_and_quality','player_performance_analysis',
    'player_evaluation_and_projection','scout_calibration_and_controlled_learning',
    'recruitment_and_transfer_research'
  ]),
  computer_science: Object.freeze(['computing_foundations','algorithms_and_complexity','programming_languages','data_structures','databases','software_engineering','cybersecurity','machine_learning','retrieval_and_knowledge_systems','agent_orchestration', 'distributed_systems']),
  linguistics: Object.freeze(['grammar','morphology','syntax','semantics','pragmatics','phonetics','phonology','lexicography','lexical_semantics','corpus_linguistics','language_acquisition','multilingualism','linguistic_typology','semantics_and_pragmatics','diglossia_and_varieties','orthography_and_transliteration','arabic_morphosyntax','comparative_linguistics','language_evaluation','sociolinguistics','discourse_analysis','computational_linguistics','prosody']),
  economics: Object.freeze(['scarcity_and_choice','supply_and_demand','market_equilibrium','macroeconomics','inflation_and_price_indices','gross_domestic_product','monetary_policy','public_finance','international_economics','price_elasticity','market_structures','real_and_nominal_values','fiscal_policy']),
  research_methods: Object.freeze(['research_design','source_criticism','evidence_appraisal','causal_inference','measurement_and_validity','forecasting_and_calibration','reproducibility','statistical_inference','forecast_evaluation', 'multiple_testing']),
  banking: Object.freeze(['banking_fundamentals','credit_and_lending','liquidity_management','capital_and_funding','prudential_regulation', 'interest_rate_risk']),
  financial_markets: Object.freeze(['market_fundamentals','equities_and_bonds','funds_and_etfs','derivatives','market_microstructure','portfolio_theory']),
  risk_management: Object.freeze(['risk_identification','qualitative_assessment','quantitative_risk','stress_testing','model_risk', 'operational_risk']),
  ethics: Object.freeze(['normative_ethics','applied_ethics','research_ethics','medical_ethics','ai_ethics']),
  general: Object.freeze(['critical_thinking','source_literacy','systems_thinking','cross_domain_synthesis'])
});

// Specific subdomains are evaluated before broad domains to avoid losing detail.
const SUBDOMAIN_RULES = [
  ['mathematics','arithmetic_and_proportions',/\b(prozentrechnung|dreisatz|verhältnisrechnung|arithmetic|percentage|ratio|proportion)\b/u],
  ['mathematics','optimization',/\b(numerische optimierung|gradientenverfahren|gradient descent|konvexität|optimierungsproblem)\b/u],
  ['mathematics','linear_algebra',/\b(lineare algebra|linear algebra|vektorraum|vektoren und matrizen|matrixmultiplikation)\b/u],
  ['mathematics','discrete_mathematics',/\b(diskrete mathematik|discrete mathematics|graphentheorie|graph theory|kombinatorik|combinatorics|induktionsbeweis|induction proof)\b/u],
  ['mathematics','algebra',/\b(algebra|gleichung|equation|variable|polynom)\b/u],
  ['mathematics','geometry',/\b(geometrie|geometry|winkel|dreieck|circle geometry)\b/u],
  ['mathematics','calculus',/\b(differentialrechnung|integralrechnung|calculus|derivative|integral|ableitung|änderungsrate)\b/u],
  ['research_methods','multiple_testing',/\b(multiple testing|multiple comparisons|multiples testen|familienfehler|family wise error|false discovery rate|benjamini hochberg|bonferroni)\b/u],
  ['research_methods','statistical_inference',/\b(p[ -]?wert\w*|p-value|p value|konfidenzintervall\w*|confidence interval|statistische signifikanz|statistical significance|signifikanztest|hypothesentest)\b/u],
  ['statistics','time_series_and_forecasting',/\b(zeitreihen\w*|zeitreihe|time series|autokorrelation|saisonalität|trendkomponente|rolling.origin|walk.forward validation|backtesting)\b/u],
  ['statistics','bayesian_statistics',/\b(hierarchisches bayes modell|bayesian hierarchical|partial pooling|teilweises pooling|multilevel model|mehrebenenmodell)\b/u],
  ['statistics','probability',/\b(wahrscheinlichkeit|probability|bayes|zufallsvariable)\b/u],
  ['statistics','descriptive_statistics',/\b(mittelwert|median|varianz|standardabweichung|descriptive statistics)\b/u],
  ['statistics','regression',/\b(regression|lineare regression|logistische regression)\b/u],
  ['statistics','causal_inference',/\b(kausalität|confounder|confounding)\b/u],
  ['biology','ecology',/\b(ökologie\w*|ökosystem\w*|ecosystem\w*|nahrungsnetz\w*|trophische ebene\w*|stoffkreislauf\w*)\b/u],
  ['physics','fluid_mechanics',/\b(strömungsmechanik|fluid mechanics|kontinuitätsgleichung|bernoulli|laminar|turbulent)\b/u],
  ['physics','classical_mechanics',/\b(klassische mechanik|classical mechanics|kraft|newton|beschleunigung|bewegung|impuls|momentum|stoß|kollision)\b/u],
  ['physics','thermodynamics',/\b(thermodynamik|thermodynamics|innere energie|wärmekapazität|entropie)\b/u],
  ['physics','electricity_and_magnetism',/\b(maxwell gleichungen|maxwell equations|elektromagnetische felder|electromagnetic field|elektromagnetismus)\b/u],
  ['physics','electricity_and_magnetism',/\b(elektrische felder|elektrische spannung|stromkreis|elektrischer widerstand|ohmsches gesetz|electric circuit|electromagnetism)\b/u],
  ['physics','waves_and_optics',/\b(wellenoptik|wellenlehre|interferenz|beugung|brechung|optik|wave optics|interference|diffraction|refraction)\b/u],
  ['physics','energy_and_work',/\b(arbeit und energie|mechanische arbeit|kinetische energie|potential energy)\b/u],
  ['chemistry','thermochemistry',/\b(chemische thermodynamik|chemical thermodynamics|thermochemie|thermochemistry|gibbs energieänderung|gibbs energy change)\b/u],
  ['chemistry','chemical_equilibrium',/\b(chemisches gleichgewicht|reaktionsquotient|gleichgewichtskonstante|chemical equilibrium|le chatelier|gibbs energie)\b/u],
  ['chemistry','chemical_kinetics',/\b(reaktionskinetik|reaction kinetics|aktivierungsenergie|activation energy|arrhenius)\b/u],
  ['chemistry','stoichiometry',/\b(stöchiometrie|stoichiometry|molare masse|molar mass)\b/u],
  ['chemistry','acid_base_chemistry',/\b(ph[- ]?wert|säure.base|acid.base|pka|pufferlösung)\b/u],
  ['biology','cell_biology',/\b(zellbiologie|cell biology|zelle|cell membrane)\b/u],
  ['biology','molecular_biology',/\b(epigenetik|epigenetic regulation|dna methylierung|dna methylation|histonmodifikation|histone modification|chromatinorganisation)\b/u],
  ['biology','genetics',/\b(populationsgenetik|populations genetics|genetik|genetics|dna|rna|vererbung|allelfrequenz)\b/u],
  ['biology','evolution',/\b(evolution|evolutionär|natürliche selektion|natural selection|genetische drift)\b/u],
  ['biology','physiology',/\b(biologische physiologie|humanphysiologie|organphysiologie|physiologie des menschen)\b/u],
  ['biology','homeostasis',/\b(homöostase|homeostasis|regelkreis|thermoregulation)\b/u],
  ['sports_science','exercise_physiology',/\b(trainingsphysiologie|exercise physiology|vo\s*2\s*max|maximale sauerstoffaufnahme)\b/u],
  ['sports_science','training_science',/\b(trainingsperiodisierung|periodization optimization|adaptive training load|belastungssteuerung)\b/u],
  ['sports_science','training_science',/\b(trainingslehre|training science|trainingsbelastung|periodisierung|regeneration)\b/u],
  ['computer_science','distributed_systems',/\b(verteilte systeme|distributed systems|konsensalgorithmus|consensus algorithm|raft|paxos|leader election|netzwerkpartition)\b/u],
  ['computer_science','algorithms_and_complexity',/\b(algorithmus|algorithmen|algorithm|komplexität|complexity|big o)\b/u],
  ['computer_science','programming_languages',/\b(python|javascript|typescript|programmiersprache|programming language)\b/u],
  ['computer_science','data_structures',/\b(datenstruktur|datenstrukturen|data structure|data structures|hash.tabelle|hash map|binärbaum)\b/u],
  ['computer_science','databases',/\b(datenbank|database|sql|postgresql|relational model)\b/u],
  ['computer_science','software_engineering',/\b(software engineering|softwarearchitektur|software testing|softwaretests|teststrategie|debugging)\b/u],
  ['computer_science','machine_learning',/\b(machine learning|maschinelles lernen|neuronale netze|neural network|transformer|self.attention|attention mechanism)\b/u],
  ['medicine','neurology',/\b(neurologische lokalisation|clinical neurological localization|zentrale periphere läsion|upper motor neuron|lower motor neuron)\b/u],
  ['medicine','neurology',/\b(neurologie|neurologisch\w*|neurology|neurological|epilepsie|epileptisch\w*|seizure|krampfanfall|neuropathie|radikulopathie|nervenwurzel|peripherer nerv|parkinson|schlaganfall|stroke)\b/u],
  ['medicine','orthopaedics',/\b(orthopädie|orthopädisch\w*|orthopaedics?|orthopedic|ligament|sehne\w*|meniskus|menisken|meniskusverletzung|kniegelenk|frakturheilung|knochenheilung|knochenbruchheilung|kreuzband|acl|mcl|rotatorenmanschette|rotator cuff|gelenkknorpel|knorpel|schulter|kniegelenk|knee joint|biomechanik|biomechanics|fraktur|knochenbruch)\b/u],
  ['medicine','internal_medicine',/\b(innere medizin|internal medicine|kardiologie|cardiology|pneumologie|endokrinologie|nephrologie|gastroenterologie)\b/u],
  ['medicine','surgery',/\b(chirurgie|chirurg\w*|surgery|surgical|operation|perioperativ)\b/u],
  ['medicine','pharmacology',/\b(pharmakologie|pharmakologisch\w*|pharmacology|pharmacological|arzneimittel|wirkstoff|drug interaction)\b/u],
  ['medicine','pathology',/\b(pathologie|pathologisch\w*|pathology|pathological|entzündung|inflammation|histopathologie)\b/u],
  ['medicine','sports_medicine',/\b(sportmedizin|sports medicine|return[- ]to[- ]sport|return[- ]to[- ]play|rückkehr zum sport|rehabilitation|rehab|sportverletzung|belastbarkeit|gewebekapazität)\b/u],
  ['medicine','evidence_based_medicine',/\b(evidenzbasierte medizin|medizinische evidenz|medical evidence|evidence based medicine|clinical guideline|klinische leitlinie|diagnostische güte)\b/u],
  ['medicine','anatomy',/\b(anatomie|anatomisch\w*|anatomy|anatomical)\b/u],
  ['medicine','physiology',/\b(physiologie|physiologisch\w*|physiology|physiological|homöostase|homeostasis)\b/u],
  ['neuroscience','autonomic_nervous_system',/\b(autonomes nervensystem|autonomic nervous system|sympathikus|parasympathikus|vegetatives nervensystem|autonome regulation)\b/u],
  ['neuroscience','brain_systems',/\b(gehirnorganisation|funktionelle grundorganisation des gehirns|hirnrinde|basalganglien|kleinhirn|hirnstamm|neurologische lokalisation|neuroanatomische lokalisation)\b/u],
  ['neuroscience','sensory_motor_systems',/\b(sensorische und motorische signalwege|sensory and motor pathways|sensory.motor pathways|reflexbogen|reflex arc|afferent|efferent|kortikospinaltrakt)\b/u],
  ['neuroscience','neuroanatomy',/\b(neuroanatomie|neuroanatomy)\b/u],
  ['neuroscience','neurophysiology',/\b(neurophysiologie|neurophysiology|aktionspotential|action potential|synapse|neurotransmitter)\b/u],
  ['neuroscience','neuroplasticity',/\b(neuronale schaltkreise|neural circuit plasticity|langzeitpotenzierung|long term potentiation|long term depression|synaptic plasticity)\b/u],
  ['neuroscience','neuroplasticity',/\b(neuroplastizität|neuroplasticity|synaptische plastizität)\b/u],
  ['psychology','working_memory',/\b(arbeitsgedächtnis|working memory|kognitive belastung|cognitive load)\b/u],
  ['psychology','learning_theory',/\b(operante konditionierung|operant conditioning|verstärkung|reinforcement|bestrafung)\b/u],
  ['psychology','cognitive_biases',/\b(basisrate|base rate|erwartungsnutzen|expected utility|entscheidung unter unsicherheit|decision under uncertainty)\b/u],
  ['psychology','cognitive_biases',/\b(kognitive verzerrung|cognitive bias|bestätigungsfehler|confirmation bias|ankerheuristik|availability heuristic)\b/u],
  ['psychology','emotion_regulation',/\b(emotionsregulation|emotion regulation|kognitive neubewertung|cognitive reappraisal)\b/u],
  ['neuroscience','memory',/\b(gedächtnis|memory consolidation|working memory|arbeitsgedächtnis)\b/u],
  ['neuroscience','cognition',/\b(neurowissenschaft\w*|neuroscience|kognition|cognition|gehirn|brain|neuronal)\b/u],
  ['psychology','cognitive_psychology',/\b(kognitive psychologie|kognitionspsychologie|cognitive psychology|psychometrie|reliabilität|validität|messinvarianz|aufmerksamkeit|attention|wahrnehmung|perception)\b/u],
  ['psychology','developmental_psychology',/\b(entwicklungspsychologie|developmental psychology)\b/u],
  ['psychology','social_psychology',/\b(sozialpsychologie|social psychology|gruppenverhalten|group behaviour|group behavior)\b/u],
  ['psychology','personality_psychology',/\b(persönlichkeitspsychologie|personality psychology|persönlichkeitstheorie)\b/u],
  ['psychology','educational_psychology',/\b(pädagogische psychologie|educational psychology|lernpsychologie)\b/u],
  ['psychology','applied_psychology',/\b(psychologie|psychologisch\w*|psychology|psychological|motivation|emotion|verhalten|behaviour|behavior)\b/u],
  ['geography','geospatial_analysis',/\b(geoinformatik|gis|geospatial|geospatial analysis|geodaten|kartenanalyse|räumliche autokorrelation|spatial autocorrelation|morans i|geostatistik)\b/u],
  ['geography','climatology',/\b(klimaszenar\w*|climate scenario\w*|\bssp\b|shared socioeconomic pathways|emissionspfad|regional climate risk)\b/u],
  ['geography','climatology',/\b(klimatologie|climatology|klimawandel|climate change)\b/u],
  ['geography','demographics',/\b(demografie|demographics|bevölkerungsstruktur|population distribution)\b/u],
  ['geography','human_geography',/\b(sozialgeographie|humangeographie|human geography|wirtschaftsgeographie|urban geography|stadtgeographie)\b/u],
  ['geography','physical_geography',/\b(physische geographie|physical geography|geomorphologie|hydrologie|ozeanographie|geographie|geografie|geography)\b/u],
  ['linguistics','lexicography',/\b(lexikographie|lexikografie|lexicography|wörterbuch|dictionary|lemma|headword|kollokation|collocation)\b/u],
  ['linguistics','diglossia_and_varieties',/\b(diglossie|hocharabisch|moderne standardarabisch|tunesische derja|arabische dialekte|arabic varieties)\b/u],
  ['linguistics','sociolinguistics',/\b(soziolinguistik|sprachvariation|sprachregister|registervariation|register variation|soziolekt|dialekt|sprachgemeinschaft|sociolinguistics|style shifting)\b/u],
  ['linguistics','discourse_analysis',/\b(diskursanalyse|kohäsion|kohärenz|anapher|konnektor|diskursmarker|discourse analysis|discourse coherence)\b/u],
  ['linguistics','orthography_and_transliteration',/\b(arabizi|arabizi normalization|arabische chat.schrift|arabizi transliteration|mehrschriftigkeit|transliteration)\b/u],
  ['linguistics','computational_linguistics',/\b(computerlinguistik|computational linguistics|natural language processing|nlp|sprachverarbeitung|morphologische analyse|syntaktisches parsing)\b/u],
  ['linguistics','prosody',/\b(prosodie|prosodisch\w*|intonation|intonationskontur|satzakzent|sprechmelodie|prosody|intonation contour)\b/u],
  ['linguistics','comparative_linguistics',/\b(sprachvergleich|sprachtransfer|interferenz|cross linguistic transfer|typologie|kontrastive linguistik)\b/u],
  ['linguistics','language_evaluation',/\b(evaluation sprachlicher kompetenz|evaluation von sprachkompetenz|sprachkompetenz evaluation|language competence evaluation|linguistic benchmark|grammatiktest|pragmatiktest|mehrsprachige evaluation|sprachmodell bewertung)\b/u],
  ['linguistics','semantics_and_pragmatics',/\b(semantik und pragmatik|semantics and pragmatics|wörtliche bedeutung und gemeinte|konventionelle bedeutung und kontext)\b/u],
  ['linguistics','linguistic_typology',/\b(sprachtypologie|sprachtypologisch|typologie|morphologischer typ|wortstellungstyp|isolierend|agglutinierend|fusionierend)\b/u],
  ['linguistics','arabic_morphosyntax',/\b(arabische morphosyntax|wurzelmuster|root and pattern|klitika|enklitika|arabic morphology)\b/u],
  ['linguistics','multilingualism',/\b(mehrsprachigkeit|bilingualismus|multilingualism|code.switching|sprachwechsel|translanguaging)\b/u],
  ['linguistics','language_acquisition',/\b(zweitspracherwerb|second language acquisition|sprachinput|sprachoutput|abrufübung)\b/u],
  ['linguistics','corpus_linguistics',/\b(korpuslinguistik|sprachkorpus|corpus linguistics|konkordanz|kookkurrenz)\b/u],
  ['linguistics','phonology',/\b(phonologie|phonem|allophon|minimalpaar|phonotaktik)\b/u],
  ['linguistics','phonetics',/\b(phonetik|phonetisch\w*|phonetics|phonetic|ipa transcription)\b/u],
  ['linguistics','morphology',/\b(morphologie|morphology|flexion|konjugation|deklination|wortbildung)\b/u],
  ['linguistics','pragmatics',/\b(pragmatik|pragmatisch\w*|pragmatics|sprechakt|speech act|konversationsimplikatur)\b/u],
  ['linguistics','semantics',/\b(semantik|semantisch\w*|semantics|lexical semantics|bedeutungslehre)\b/u],
  ['linguistics','syntax',/\b(syntax|syntaktisch\w*|satzbau|word order|clause structure)\b/u],
  ['linguistics','grammar',/\b(grammatik|grammatikalisch\w*|grammar|grammatical)\b/u],
  ['economics','inflation_and_price_indices',/\b(inflationserwartung\w*|inflation expectations|preis.lohn.dynamik|wage.price dynamics)\b/u],
  ['economics','international_economics',/\b(wechselkursmechanismus|exchange rate transmission|wechselkurs pass through|exchange rate pass through|importierte inflation|kapitalfluss)\b/u],
  ['economics','monetary_policy',/\b(geldpolitik\w*|geldpolitisch\w*|monetary transmission|zentralbank|central bank|leitzins|policy rate|zinskanal|kreditkanal)\b/u],
  ['economics','supply_and_demand',/\b(angebot\s+und\s+nachfrage|nachfrage\s+und\s+angebot|supply\s+and\s+demand|demand\s+and\s+supply|nachfrage.{0,60}angebot|supply.{0,40}demand|demand.{0,40}supply|marktgleichgewicht|market equilibrium|preisbildung)\b/u],
  ['economics','inflation_and_price_indices',/\b(inflation\w*|teuerung|verbraucherpreisindex|consumer price index|kaufkraft)\b/u],
  ['economics','gross_domestic_product',/\b(bruttoinlandsprodukt|\bbip\b|gross domestic product|\bgdp\b|wertschöpfung)\b/u],
  ['economics','scarcity_and_choice',/\b(opportunitätskosten|opportunity cost|knappheit|scarcity|alternativkosten)\b/u],
  ['economics','macroeconomics',/\b(volkswirtschaft|makroökonomie|makroökonomisch|macroeconomics|economic growth|wirtschaftswachstum)\b/u],
  ['research_methods','source_criticism',/\b(quellenkritik|source criticism|source evaluation|quellenbewertung)\b/u],
  ['research_methods','causal_inference',/\b(kausale inferenz|kausalität|causal inference|confounding|störvariable)\b/u],
  ['research_methods','research_design',/\b(studiendesign|research design|randomisierung|randomization|kontrollgruppe|control group)\b/u],
  ['risk_management','operational_risk',/\b(operationelles risiko|operational risk|loss event|geschäftsunterbrechung|betrugsrisiko|prozessausfall)\b/u],
  ['risk_management','stress_testing',/\b(stresstest\w*|stress testing|szenarioanalyse|scenario analysis|extremszenario)\b/u],
  ['research_methods','forecasting_and_calibration',/\b(prognose\w*|prognostiz\w*|forecast\w*|kalibrierung\w*|calibration\w*)\b/u],
  ['research_methods','evidence_appraisal',/\b(evidenzbewertung|evidence appraisal|evidenzbasierte|peer review|systematic review|metaanalyse|meta analysis)\b/u],
  ['economics','price_elasticity',/\b(preiselastizität|price elasticity|elasticity of demand|nachfrageelastizität)\b/u],
  ['economics','market_structures',/\b(marktformen|marktstruktur|monopol|oligopol|marktmacht|market structure)\b/u],
  ['economics','real_and_nominal_values',/\b(nominale größen|reale größen|reallohn|realeinkommen|real versus nominal|price adjusted)\b/u],
  ['economics','fiscal_policy',/\b(fiskalpolitik|fiscal policy|automatische stabilisatoren|staatsausgaben|steuerpolitik)\b/u],
  ['research_methods','forecast_evaluation',/\b(brier score|prognosegüte|forecast evaluation|wahrscheinlichkeitsprognose|kalibrierung)\b/u],
  ['research_methods','reproducibility',/\b(präregistrierung|preregistration|analyseplan|reproduzierbarkeit|reproducibility|harking)\b/u],
  ['sports_science','force_velocity_and_power',/\b(kraft.geschwindigkeits.beziehung|force.velocity|mechanische leistung|explosivkraft)\b/u],
  ['sports_science','endurance_physiology',/\b(ausdaueranpassung|mitochondrien|kapillarisierung|oxidative kapazität)\b/u],
  ['sports_science','intensity_zones',/\b(trainingsintensitätszonen|intensitätszonen|herzfrequenzzonen|ventilatorische schwelle)\b/u],
  ['sports_science','workload_monitoring',/\b(belastungsmonitoring|workload monitoring|session.rpe|interne belastung|externe belastung)\b/u],
  ['sports_science','recovery_and_adaptation',/\b(ermüdungsmonitoring|fatigue monitoring|readiness|neuromuskuläre ermüdung|recovery markers)\b/u],
  ['banking','credit_and_lending',/\b(kreditrisiko|kreditvergabe|credit risk|lending|ausfallwahrscheinlichkeit|loss given default)\b/u],
  ['banking','interest_rate_risk',/\b(zinsänderungsrisiko bankbuch|interest rate risk in the banking book|irrbb|economic value of equity|eve|net interest income|nii|repricing gap)\b/u],
  ['banking','capital_and_funding',/\b(eigenkapitalquote|kapitaladäquanz|capital adequacy|capital requirement|regulatorisches eigenkapital)\b/u],
  ['banking','liquidity_management',/\b(liquiditätsmanagement|liquidity management|liquiditätsquote|liquidity coverage ratio|lcr)\b/u],
  ['financial_markets','equities_and_bonds',/\b(anleihe|anleihen|bond yield|duration|kupon|aktienmarkt|equity market)\b/u],
  ['financial_markets','portfolio_theory',/\b(portfoliodiversifikation|diversifikation|portfolio theory|korrelation von anlagen|asset allocation)\b/u],
  ['financial_markets','derivatives',/\b(optionsbewertung|option pricing|black.scholes|optionsgriechen|option greeks|delta hedging)\b/u],
  ['financial_markets','derivatives',/\b(option|optionsschein|futures|forward|swap|derivat|derivatives)\b/u],
  ['risk_management','quantitative_risk',/\b(value at risk|var|expected shortfall|risikokennzahl|verlustverteilung)\b/u],
  ['risk_management','stress_testing',/\b(stresstest|stress testing|szenarioanalyse|scenario analysis|extremszenario)\b/u],
  ['risk_management','model_risk',/\b(modellrisiko|model risk|modellvalidierung|model validation|backtesting)\b/u],
  ['ethics','normative_ethics',/\b(deontologie|pflichtethik|utilitarismus|konsequentialismus|tugendethik|normative ethik)\b/u],
  ['ethics','ai_ethics',/\b(ki.ethik|ai ethics|algorithmische fairness|algorithmic fairness|verantwortliche ki|responsible ai)\b/u],
  ['ethics','applied_ethics',/\b(ethische folgenabschätzung|ethics impact assessment|wertkonflikt|stakeholder analyse|verhältnismäßigkeit|menschliche aufsicht)\b/u],
  ['football','player_evaluation_and_projection',/\b(spielerprojektion|player projection|projection uncertainty|entwicklungspotenzial prognose|leistungsprognose)\b/u],
  ['football','player_evaluation_and_projection',/\b(spielerbewertung|spielerprofil|scoutingprofil|leistungsdaten|videoanalyse|rollenprofil|positionsprofil|scouting evidence|per 90)\b/u],
  ['general','cross_domain_synthesis',/\b(domänenübergreifende synthese|cross domain synthesis|interdisziplinäre analyse|evidenzintegration|unsicherheitsbudget)\b/u],
];

const DOMAIN_RULES = [
  ['mathematics',/\b(mathematik|algebra|geometrie|analysis|integral|ableitung|prozentrechnung|mathematics|equation|calculus)\b/u],
  ['statistics',/\b(statistik|statistical|regression|korrelation|wahrscheinlichkeit|probability|bayesian|kausalität|causal inference)\b/u],
  ['physics',/\b(physik|physikal\w*|physics|force|kraft|energie|energy|beschleunigung|acceleration|mechanics)\b/u],
  ['chemistry',/\b(chemie|chemisch\w*|chemistry|chemical|molekül|molecule|reaktion|reaction|stoichiometrie|pH)\b/u],
  ['biology',/\b(biologie|biologisch\w*|biology|biological|zelle|cell biology|genetik|genetics|photosynthese)\b/u],
  ['medicine',/\b(medizin|medizinisch\w*|medicine|medical|klinisch\w*|clinical|diagnostik|diagnosis)\b/u],
  ['ethics',/\b(ethik|ethisch\w*|ethics|ethical|deontologie|utilitarismus|virtue ethics|forschungsethik)\b/u],
  ['risk_management',/\b(risikomanagement|risikoanalyse|risk management|value at risk|expected shortfall|stresstest)\b/u],
  ['banking',/\b(bank|banken|banking|kredit|einlage|liquidität|eigenkapital|central bank)\b/u],
  ['financial_markets',/\b(finanzmarkt|financial market|börse|aktie|aktien|anleihe|etf|derivat|orderbuch)\b/u],
  ['sports_science',/\b(sportwissenschaft|sport science|biomechanik|trainingslehre|training load|regeneration|vo\s*2\s*max)\b/u],
  ['football',/\b(fußball|fussball|football|spieler|player scouting|scouting|transfer|mannschaft|club squad)\b/u],
  ['computer_science',/\b(informatik|computer science|programmier\w*|programming|software|algorithm|datenbank|database|machine learning|neural network|ki-architektur)\b/u],
  ['linguistics',/\b(sprachwissenschaft|linguistik|linguistics|language science|lexikographie|lexicography|grammatik|grammar|morphologie|morphology)\b/u],
  ['economics',/\b(wirtschaft|ökonomie|economics|economy|volkswirtschaft|angebot|nachfrage|inflation|bruttoinlandsprodukt|geldpolitik)\b/u],
  ['research_methods',/\b(wissenschaft|forschung|evidenz|quellenkritik|studiendesign|research methods|research design|evidence appraisal|kausalität|prognose|p[ -]?wert\w*|p-value|confidence interval|konfidenzintervall\w*|statistische signifikanz|statistical significance|signifikanztest|hypothesentest)\b/u],
  ['psychology',/\b(psychologie|psychologisch|psychology|psychological|motivation|gedächtnis|kognition|aufmerksamkeit|verhalten|behavior)\b/u],
  ['geography',/\b(geographie|geografie|geography|klimatologie|demographie|geodaten|bevölkerung)\b/u],
  ['neuroscience',/\b(neurowissenschaft|neuroscience|neuroanatomie|neurophysiologie|neuroplastizität|synapse|neuron)\b/u]
];

export function getMessinhoOntologyRuleDiagnostics() {
  const inspect=(rules,tupleSize,patternIndex)=>{
    const invalid_indices=[];
    if(!Array.isArray(rules)) return Object.freeze({is_array:false,count:0,invalid_indices:Object.freeze(['not_array'])});
    rules.forEach((rule,index)=>{
      if(!Array.isArray(rule)||rule.length!==tupleSize||!(rule[patternIndex] instanceof RegExp)) invalid_indices.push(index);
    });
    return Object.freeze({is_array:true,count:rules.length,invalid_indices:Object.freeze(invalid_indices)});
  };
  return Object.freeze({
    subdomain_rules:inspect(SUBDOMAIN_RULES,3,2),
    domain_rules:inspect(DOMAIN_RULES,2,1)
  });
}

export function classifyMessinhoKnowledgeOntology(text='') {
  const value=String(text??'').normalize('NFKC').toLocaleLowerCase('de-DE').slice(0,6000);
  if (/\\b(p[ -]?wert\\w*|p-value|p value|konfidenzintervall\\w*|confidence interval|statistische signifikanz|statistical significance|signifikanztest|hypothesentest)\\b/u.test(value)) {
    return buildResult('research_methods','statistical_inference','statistical_inference_rule');
  }
  if (/\b(populationsgenetik|population genetics|hardy.weinberg)\b/u.test(value)) {
    return buildResult('biology','genetics','population_genetics_rule');
  }
  if (/\\b(kraft[- ]geschwindigkeits[- ]beziehung|force[- ]velocity|explosivkraft|mechanische leistung)\\b/u.test(value)) {
    return buildResult('sports_science','force_velocity_and_power','force_velocity_rule');
  }
  if (!Array.isArray(SUBDOMAIN_RULES)) throw new TypeError('MESSINHO_SUBDOMAIN_RULES_NOT_ARRAY');
  for (let index=0; index<SUBDOMAIN_RULES.length; index+=1) {
    const rule=SUBDOMAIN_RULES[index];
    if (!Array.isArray(rule) || rule.length!==3 || !(rule[2] instanceof RegExp)) {
      throw new TypeError(`MESSINHO_SUBDOMAIN_RULE_INVALID:${index}`);
    }
    const [domain,subdomain,pattern]=rule;
    if (pattern.test(value)) return buildResult(domain,subdomain,'subdomain_rule');
  }
  if (!Array.isArray(DOMAIN_RULES)) throw new TypeError('MESSINHO_DOMAIN_RULES_NOT_ARRAY');
  for (let index=0; index<DOMAIN_RULES.length; index+=1) {
    const rule=DOMAIN_RULES[index];
    if (!Array.isArray(rule) || rule.length!==2 || !(rule[1] instanceof RegExp)) {
      throw new TypeError(`MESSINHO_DOMAIN_RULE_INVALID:${index}`);
    }
    const [domain,pattern]=rule;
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

const CAPABILITY_GROUP_SUBDOMAINS = Object.freeze({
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
  return CAPABILITY_GROUP_SUBDOMAINS[group] || 'player_performance_analysis';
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

function classifyMessinhoSubdomainForDomain(text='',domain='general') {
  const value=String(text??'').normalize('NFKC').toLocaleLowerCase('de-DE').slice(0,6000);
  if(domain==='linguistics'){
    if(/\b(arabizi|arabische chat-schrift|arabizi transliteration|mehrschriftigkeit|transliteration)\b/u.test(value)) return 'orthography_and_transliteration';
    if(/\b(lexikographie|lexikografie|wörterbuch|dictionary|lemma|headword|kollokation|collocation)\b/u.test(value)) return 'lexicography';
    if(/\b(diglossie|hocharabisch|moderne standardarabisch|tunesische derja|arabische dialekte|arabic varieties)\b/u.test(value)) return 'diglossia_and_varieties';
    if((value.includes('sprachkompetenz')||value.includes('sprachlicher kompetenz'))&&value.includes('evaluation')) return 'language_evaluation';
    const hasSemantics=value.includes('semantik')||value.includes('semantics');
    const hasPragmatics=value.includes('pragmatik')||value.includes('pragmatics');
    if(hasSemantics&&hasPragmatics) return 'semantics_and_pragmatics';
    if(hasSemantics) return 'semantics';
    if(hasPragmatics) return 'pragmatics';
  }
  if(domain==='neuroscience'&&/\b(sensorische und motorische signalwege|afferent|efferent|reflexbogen|sensorimotor pathways|sensory pathways)\b/u.test(value)){
    return 'sensory_motor_systems';
  }
  for(const [candidateDomain,subdomain,pattern] of SUBDOMAIN_RULES){
    if(candidateDomain===domain&&pattern&&typeof pattern.test==='function'&&pattern.test(value)) return subdomain;
  }
  return null;
}

export function mapMessinhoKnowledgeRecordToOntology(record={}) {
  const originalDomain=String(record.domain||'').trim();
  const text=[record.topic,record.title,record.definition].filter(Boolean).join(' ');
  const detected=classifyMessinhoKnowledgeOntology(text);
  const domain=MESSINHO_ONTOLOGY_DOMAINS.includes(originalDomain)?originalDomain:detected.domain;
  const subdomain=classifyMessinhoSubdomainForDomain(text,domain);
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
