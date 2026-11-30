import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MESSINHO_LINGUISTIC_INTELLIGENCE_VERSION,
  MESSINHO_LANGUAGE_PROFILES,
  analyzeMessinhoLanguage,
  buildMessinhoLinguisticContext,
  buildMessinhoLinguisticResponseMetadata,
  getMessinhoLanguageProfile,
  normalizeMessinhoArabizi,
  normalizeMessinhoArabicForAnalysis
} from '../backend/messinho-linguistic-intelligence.js';

test('registers six separate language profiles including Tunisian Derja',()=>{
  assert.equal(MESSINHO_LINGUISTIC_INTELLIGENCE_VERSION,'1.5.0');
  assert.deepEqual(MESSINHO_LANGUAGE_PROFILES.map(item=>item.id),['de','en','fr','ar','ar-tn','es']);
  assert.equal(getMessinhoLanguageProfile('ar-tn').name,'تونسي / Derja');
  assert.equal(getMessinhoLanguageProfile('ar').name,'العربية الفصحى');
});

test('detects German and preserves nuance signals',()=>{
  const result=analyzeMessinhoLanguage('Der Spieler ist eigentlich nicht schlecht, aber für diese Liga reicht es noch nicht.');
  assert.equal(result.primary_language,'de');
  assert.equal(result.signals.negation,true);
  assert.equal(result.signals.uncertainty,true);
  assert.equal(result.signals.contrast,true);
  assert.equal(result.policy.source_text_preserved,true);
});

test('detects English',()=>assert.equal(analyzeMessinhoLanguage('The player is not ready for this league yet.').primary_language,'en'));
test('detects French',()=>assert.equal(analyzeMessinhoLanguage('Bonjour, je voudrais analyser ce joueur et comprendre ses points forts.').primary_language,'fr'));
test('detects Spanish',()=>assert.equal(analyzeMessinhoLanguage('Hola, quiero analizar este jugador y entender sus puntos fuertes.').primary_language,'es'));

test('distinguishes Modern Standard Arabic from Tunisian Arabic script',()=>{
  const msa=analyzeMessinhoLanguage('كيف يمكن تقييم أداء هذا اللاعب في الفريق؟');
  const derja=analyzeMessinhoLanguage('شنوة رايك في اللاعب هذا؟');
  assert.equal(msa.primary_language,'ar');
  assert.equal(derja.primary_language,'ar-tn');
});

test('detects Tunisian Derja written in Latin Arabizi',()=>{
  const result=analyzeMessinhoLanguage('Chnowa rayek fel joueur hedha? Labes barcha.');
  assert.equal(result.primary_language,'ar-tn');
  assert.ok(result.notes.some(note=>note.includes('Tunisian Derja')));
});

test('recognizes Arabic and Latin scripts in code-switched Tunisian messages',()=>{
  const result=analyzeMessinhoLanguage('اللاعب هذا barcha behi');
  assert.ok(result.scripts.includes('Arabic'));
  assert.ok(result.scripts.includes('Latin'));
  assert.ok(result.languages.some(item=>item.id==='ar-tn'));
});

test('returns ambiguous rather than inventing a language for short text',()=>{
  const result=analyzeMessinhoLanguage('OK');
  assert.equal(result.primary_language,null);
  assert.equal(result.status,'ambiguous');
});

test('empty input is handled safely',()=>assert.equal(analyzeMessinhoLanguage(' ').status,'empty'));

test('language profile getter returns a defensive copy',()=>{
  const profile=getMessinhoLanguageProfile('de');
  profile.capabilities.push('tampered');
  assert.equal(getMessinhoLanguageProfile('de').capabilities.includes('tampered'),false);
});

test('conversation context retains a recent language hint without overriding current language',()=>{
  const result=buildMessinhoLinguisticContext('Hola, quiero analizar este jugador.',[
    {role:'user',text:'Guten Tag, kannst du mir helfen?'},
    {role:'user',text:'Bitte erkläre mir das genauer.'}
  ]);
  assert.equal(result.primary_language,'es');
  assert.equal(result.conversation_language_hint,'es');
  assert.ok(result.conversation_policy.some(item=>item.includes('latest user message')));
});


test('detects short everyday greetings in all six language profiles',()=>{
  assert.equal(analyzeMessinhoLanguage('Hallo, wie geht es dir?').primary_language,'de');
  assert.equal(analyzeMessinhoLanguage('Hello, how are you?').primary_language,'en');
  assert.equal(analyzeMessinhoLanguage('Bonjour, comment ça va?').primary_language,'fr');
  assert.equal(analyzeMessinhoLanguage('السلام عليكم، كيف حالك؟').primary_language,'ar');
  assert.equal(analyzeMessinhoLanguage('Aslema, labes?').primary_language,'ar-tn');
  assert.equal(analyzeMessinhoLanguage('Hola, ¿cómo estás?').primary_language,'es');
});

test('does not claim translation or dictionary coverage',()=>{
  const result=analyzeMessinhoLanguage('Bonjour, comment vas-tu?');
  assert.equal(result.policy.translated,false);
  assert.equal(result.policy.dictionary_corpus_included,false);
  assert.equal(result.policy.claims_fluency,false);
});


test('segments multilingual messages and preserves each original segment',()=>{
  const result=buildMessinhoLinguisticContext('Hello! Bonjour. السلام عليكم؟',[]);
  assert.equal(result.segments.length,3);
  assert.equal(result.segments[0].text,'Hello!');
  assert.ok(result.segments.some(segment=>segment.scripts.includes('Arabic')));
});
test('detects translation and explicit target languages',()=>{
  const german=buildMessinhoLinguisticContext('Bitte übersetze das auf Englisch.',[]);
  const french=buildMessinhoLinguisticContext('Translate this into French.',[]);
  assert.equal(german.action.mode,'translate');
  assert.equal(german.action.target_language,'en');
  assert.equal(french.action.target_language,'fr');
});
test('detects correction, explanation and rephrasing actions',()=>{
  assert.equal(buildMessinhoLinguisticContext('Please correct this sentence.',[]).action.mode,'correct');
  assert.equal(buildMessinhoLinguisticContext('Explique cette expression.',[]).action.mode,'explain');
  assert.equal(buildMessinhoLinguisticContext('Rephrase this for me.',[]).action.mode,'rephrase');
});
test('recognizes Tunisian Arabizi translation target and normalizes common digit letters separately',()=>{
  const result=buildMessinhoLinguisticContext('Tarjemli hedha bil anglais, 3lech?',[]);
  assert.equal(result.action.mode,'translate');
  assert.equal(result.action.target_language,'en');
  assert.equal(result.action.requires_clarification,false);
  assert.equal(normalizeMessinhoArabizi('3lech 5ater 7atta 9addech'),'عlech خater حatta قaddech');
});
test('normal conversation defaults to answer mode',()=>{
  const result=buildMessinhoLinguisticContext('Hola, quiero analizar este jugador.',[]);
  assert.equal(result.action.mode,'answer');
  assert.equal(result.action.explicit,false);
  assert.equal(result.action.preserve_original,true);
});


test('analyzes each segment independently in a multilingual message',()=>{
  const result=buildMessinhoLinguisticContext('Hello, how are you? Bonjour, comment ça va? السلام عليكم، كيف حالك؟',[]);
  assert.equal(result.segments.length,3);
  assert.equal(result.segments[0].language_analysis.primary_language,'en');
  assert.equal(result.segments[1].language_analysis.primary_language,'fr');
  assert.equal(result.segments[2].language_analysis.primary_language,'ar');
  assert.deepEqual(result.segments.map(item=>item.text),[
    'Hello, how are you?','Bonjour, comment ça va?','السلام عليكم، كيف حالك؟'
  ]);
});

test('preserves standalone numbers while normalizing Arabizi letters inside words',()=>{
  assert.equal(normalizeMessinhoArabizi('3lech 5ater 7atta 9addech — 2026, 7 Tore, 2:1'),'عlech خater حatta قaddech — 2026, 7 Tore, 2:1');
});

test('asks for target clarification instead of guessing on incomplete translation requests',()=>{
  const result=buildMessinhoLinguisticContext('Tarjemli hedha, please.',[]);
  assert.equal(result.action.mode,'translate');
  assert.equal(result.action.target_language,null);
  assert.equal(result.action.requires_clarification,true);
  assert.equal(result.action.source_text,'Tarjemli hedha, please.');
});

test('recognizes French, Spanish and Tunisian target-language instructions',()=>{
  assert.equal(buildMessinhoLinguisticContext('Translate this en français.',[]).action.target_language,'fr');
  assert.equal(buildMessinhoLinguisticContext('Traduce esto al alemán.',[]).action.target_language,'de');
  assert.equal(buildMessinhoLinguisticContext('Tarjemli hedha bil tounsi.',[]).action.target_language,'ar-tn');
});


test('recognizes Arabic and Derja negation, contrast, uncertainty and politeness without ASCII word boundaries',()=>{
  const result=analyzeMessinhoLanguage('هذا اللاعب موش جاهز لكن ربما يتحسن، من فضلك اشرح السبب؟');
  assert.equal(result.signals.questions,true);
  assert.equal(result.signals.negation,true);
  assert.equal(result.signals.contrast,true);
  assert.equal(result.signals.uncertainty,true);
  assert.equal(result.signals.politeness,true);
});


test('Arabizi normalization preserves football age groups and mixed identifiers',()=>{
  assert.equal(normalizeMessinhoArabizi('U19 U17 4-3-3 2026 Messi9 wa9tech 3lech'),
    'U19 U17 4-3-3 2026 Messi9 waقtech عlech');
});

test('does not treat ordinary standalone statistics as Arabizi digits',()=>{
  assert.equal(normalizeMessinhoArabizi('7 2026 2:1 3 goals'),'7 2026 2:1 3 goals');
});


test('splits Latin-script code-switching inside one sentence without losing the original wording',()=>{
  const result=buildMessinhoLinguisticContext('Le joueur is strong but needs more time.',[]);
  assert.equal(result.segments.length,2);
  assert.equal(result.segments[0].language_analysis.primary_language,'fr');
  assert.equal(result.segments[1].language_analysis.primary_language,'en');
  assert.equal(result.segments.map(segment=>segment.text).join(' '),'Le joueur is strong but needs more time.');
});

test('splits Arabic and English code-switching inside one sentence',()=>{
  const result=buildMessinhoLinguisticContext('اللاعب قوي but needs more time.',[]);
  assert.equal(result.segments.length,2);
  assert.equal(result.segments[0].language_analysis.primary_language,'ar');
  assert.equal(result.segments[1].language_analysis.primary_language,'en');
  assert.equal(result.segments.map(segment=>segment.text).join(' '),'اللاعب قوي but needs more time.');
});


test('recognizes additional Tunisian Derja spellings in Arabic and Latin scripts',()=>{
 const arabic=analyzeMessinhoLanguage('شنيا رايك في اللاعب هذا؟ برشا باهي');
 const arabizi=analyzeMessinhoLanguage('A3lech el joueur ma l3abch tawa?');
 assert.equal(arabic.primary_language,'ar-tn');
 assert.equal(arabizi.primary_language,'ar-tn');
 assert.ok(arabic.scripts.includes('Arabic'));
 assert.ok(arabizi.scripts.includes('Latin'));
});

test('recognizes Tunisian Arabic and Arabizi action requests with attached pronouns',()=>{
 assert.equal(buildMessinhoLinguisticContext('Fasserli el mawdhou3.',[]).action.mode,'explain');
 assert.equal(buildMessinhoLinguisticContext('Salla7li el phrase hedhi.',[]).action.mode,'correct');
 assert.equal(buildMessinhoLinguisticContext('اشرحلي المعنى من فضلك',[]).action.mode,'explain');
 assert.equal(buildMessinhoLinguisticContext('صححلي الجملة',[]).action.mode,'correct');
 assert.equal(buildMessinhoLinguisticContext('ترجملي هذا',[]).action.mode,'translate');
});

test('recognizes colloquial Tunisian rephrasing requests without changing the source text',()=>{
 const result=buildMessinhoLinguisticContext('3awed siyagha el message.',[]);
 assert.equal(result.action.mode,'rephrase');
 assert.equal(result.action.source_text,'3awed siyagha el message.');
 assert.equal(result.action.preserve_original,true);
});

test('Arabic MSA explain verb is not mistaken for the standalone Derja particle',()=>{
 const result=analyzeMessinhoLanguage('اشرح الجذور والأوزان وتصريف الأفعال في اللغة العربية الفصحى.');
 assert.equal(result.primary_language,'ar');
});


test('recognizes MSA words with attached Arabic conjunctions without rewriting the source',()=>{
  const message='اشرح الجذور والأوزان وتصريف الأفعال في اللغة العربية الفصحى.';
  const result=analyzeMessinhoLanguage(message);
  assert.equal(result.primary_language,'ar');
  assert.ok(result.languages.find(item=>item.id==='ar').evidence_score>=3);
  assert.equal(buildMessinhoLinguisticContext(message,[]).action.source_text,message);
});

test('scores one attached Arabic conjunction only when the remainder is a known MSA token',()=>{
  const known=analyzeMessinhoLanguage('والأوزان وتصريف الأفعال في اللغة العربية الفصحى');
  const dialect=analyzeMessinhoLanguage('واللاعب هذا موش جاهز');
  assert.equal(known.primary_language,'ar');
  assert.equal(dialect.primary_language,'ar-tn');
});

test('balanced language regression corpus preserves negation, uncertainty and football identifiers',()=>{
  const samples=[
    ['de','Der Spieler ist nicht sicher für U19, vielleicht braucht er mehr Zeit.'],
    ['en','The winger is not ready for U19; perhaps he needs more time.'],
    ['fr','Ce joueur n’est pas prêt pour les U19, peut-être faut-il plus de temps.'],
    ['ar','هذا اللاعب ليس جاهزا لفريق U19، ربما يحتاج إلى وقت أكثر.'],
    ['ar-tn','اللاعب هذا موش جاهز لفريق U19، يمكن يحتاج وقت أكثر.'],
    ['es','El jugador no está listo para U19; quizá necesita más tiempo.']
  ];
  for(const [language,message] of samples){
    const result=analyzeMessinhoLanguage(message);
    assert.equal(result.primary_language,language, message);
    assert.equal(result.signals.negation,true, message);
    assert.equal(result.signals.uncertainty,true, message);
    assert.match(message,/U19/u);
  }
});


test('recognizes uncertainty expressed as a French phrase or Spanish variant',()=>{
  assert.equal(analyzeMessinhoLanguage('Ce joueur n’est pas prêt, peut-être demain.').signals.uncertainty,true);
  assert.equal(analyzeMessinhoLanguage('Quizá el jugador necesita más tiempo.').signals.uncertainty,true);
});


test('recognizes colloquial translation targets across all six language profiles',()=>{
  const cases=[
    ['Bitte übersetze das ins Französische.','fr'],
    ['Translate this into Spanish.','es'],
    ['Traduis ceci en anglais.','en'],
    ['Traduce esto al árabe estándar.','ar'],
    ['ترجم هذا إلى الألمانية.','de'],
    ['Tarjemli hedha bil anglais.','en']
  ];
  for(const [message,target] of cases){
    const action=buildMessinhoLinguisticContext(message,[]).action;
    assert.equal(action.mode,'translate',message);
    assert.equal(action.target_language,target,message);
    assert.equal(action.requires_clarification,false,message);
  }
});


test('normalizes Arabic diacritics and orthographic variants for analysis only',()=>{
  assert.equal(normalizeMessinhoArabicForAnalysis('إِنَّ اللّٰهَ سَمِيعٌ عَلِيمٌ'),'ان الله سميع عليم');
  assert.equal(normalizeMessinhoArabicForAnalysis('آدَاءُ اللَّاعِبِ'),'اداء اللاعب');
  assert.equal(normalizeMessinhoArabicForAnalysis('على الهدى'),'علي الهدي');
});

test('detects fully vocalized MSA without changing the original message',()=>{
  const message='السَّلَامُ عَلَيْكُمْ، كَيْفَ حَالُكُمْ؟';
  const result=buildMessinhoLinguisticContext(message,[]);
  assert.equal(result.primary_language,'ar');
  assert.equal(result.action.source_text,message);
  assert.equal(result.segments[0].text,message);
});

test('detects vocalized Tunisian Derja as dialect rather than MSA',()=>{
  const message='شْنُوَّة رَأْيَكْ فِي اللَّاعِبْ هَاذَا؟ بَرْشَا بَاهِي';
  const result=analyzeMessinhoLanguage(message);
  assert.equal(result.primary_language,'ar-tn');
  assert.ok(result.scripts.includes('Arabic'));
});

test('Arabic normalization is not applied to the displayed or stored source text',()=>{
  const message='إِنَّ اللَّاعِبَ مُوشْ جَاهِزٌ';
  const result=buildMessinhoLinguisticContext(message,[]);
  assert.equal(result.action.source_text,message);
  assert.equal(result.policy.source_text_preserved,true);
});


test('uses the latest confidently detected language segment for mixed-language replies',()=>{
  const message='The player is not ready for this league, mais le joueur est pas prêt pour cette ligue.';
  const result=buildMessinhoLinguisticContext(message,[]);
  assert.ok(result.segments.length>=2);
  assert.equal(result.segments.at(-1).language_analysis.primary_language,'fr');
  assert.equal(result.latest_segment_language,'fr');
  assert.equal(result.response_language,'fr');
  assert.equal(result.conversation_language_hint,'fr');
  assert.equal(result.action.source_language,'fr');
  assert.equal(result.segments.map(segment=>segment.text).join(' '),message);
});

test('does not let a mixed-language aggregate score override the last clear user language',()=>{
  const message='Bonjour, comment ça va? Hello, how are you?';
  const result=buildMessinhoLinguisticContext(message,[]);
  assert.equal(result.response_language,'en');
  assert.equal(result.latest_segment_language,'en');
});


test('publishes the selected response language in stable chat metadata',()=>{
  const context=buildMessinhoLinguisticContext('The player is not ready, mais le joueur est prêt.',[]);
  const metadata=buildMessinhoLinguisticResponseMetadata(context);
  assert.equal(metadata.version,'1.5.0');
  assert.equal(metadata.primary_language,context.primary_language);
  assert.equal(metadata.response_language,'fr');
  assert.equal(metadata.latest_segment_language,'fr');
  assert.equal(metadata.conversation_language_hint,'fr');
  assert.equal(metadata.segments.length,context.segments.length);
  assert.equal(metadata.segments.map(segment=>segment.text).join(' '),'The player is not ready, mais le joueur est prêt.');
});

test('response metadata safely handles an unavailable linguistic context',()=>{
  assert.equal(buildMessinhoLinguisticResponseMetadata(null),null);
});


test('explicit output languages apply to explain, correct and rephrase actions',()=>{
  const cases=[
    ['Erkläre mir das auf Tunesisch.','explain','ar-tn'],
    ['Korrigiere diesen Satz auf Französisch.','correct','fr'],
    ['Formuliere das auf Englisch um.','rephrase','en'],
    ['Explain this in German.','explain','de']
  ];
  for(const [message,mode,target] of cases){
    const action=buildMessinhoLinguisticContext(message,[]).action;
    assert.equal(action.mode,mode,message);
    assert.equal(action.target_language,target,message);
    assert.equal(action.requires_clarification,false,message);
    assert.equal(action.preserve_original,true,message);
  }
});

test('non-translation target language applies only to the requested task',()=>{
  const action=buildMessinhoLinguisticContext('Erkläre mir das auf Französisch.',[]).action;
  assert.equal(action.mode,'explain');
  assert.equal(action.target_language,'fr');
  assert.equal(action.explicit,true);
  assert.match(action.instruction,/requested target language/);
});


test('captures qualified negation and evaluation cues across all six language profiles',()=>{
  const cases=[
    ['de','Der Spieler ist noch nicht bereit, aber vielleicht morgen.',['not_yet'],['uncertainty'],['contrast']],
    ['en','The player is not necessarily ready; he is not bad, but not enough for this league.',['not_necessarily','not_bad','not_enough'],[],['contrast']],
    ['fr','Le joueur n’est pas encore prêt, peut-être demain, mais il peut progresser.',['not_yet'],['uncertainty'],['contrast']],
    ['es','El jugador todavía no está listo; no es malo, pero no necesariamente mejora, quizá necesita más tiempo.',['not_yet','not_necessarily','not_bad'],['uncertainty'],['contrast']],
    ['ar','هذا اللاعب ليس بالضرورة سيئا، ولم يصبح جاهزا بعد، لكن ربما يتحسن.',['not_necessarily','not_yet'],['uncertainty'],['contrast']],
    ['ar-tn','اللاعب هذا موش بالضرورة خايب، موش كافي توة، أما يمكن يتحسن.',['not_necessarily','not_enough'],['uncertainty'],['contrast']]
  ];
  for(const [language,message,negation,uncertainty,contrast] of cases){
    const result=analyzeMessinhoLanguage(message);
    assert.equal(result.primary_language,language,message);
    for(const cue of negation)assert.ok(result.signals.negation_scope_cues.includes(cue),language+' missing '+cue);
    for(const cue of uncertainty)assert.ok(result.signals.uncertainty_cues.includes(cue),language+' missing uncertainty');
    for(const cue of contrast)assert.ok(result.signals.contrast_cues.includes(cue),language+' missing contrast');
  }
});

test('qualified evaluation cues never replace or rewrite the original source text',()=>{
  const message='Der Spieler ist nicht schlecht, aber noch nicht bereit.';
  const result=buildMessinhoLinguisticContext(message,[]);
  assert.ok(result.signals.qualified_evaluation_cues.includes('not_bad'));
  assert.ok(result.signals.negation_scope_cues.includes('not_yet'));
  assert.equal(result.action.source_text,message);
  assert.equal(result.segments[0].text,message);
  assert.equal(result.policy.source_text_preserved,true);
});


test('preserves qualified evaluation, uncertainty and contrast across all six language profiles',()=>{
  const cases=[
    ['de','Der Spieler ist nicht schlecht, aber vielleicht noch nicht bereit.'],
    ['en','The player is not bad, but perhaps not ready yet.'],
    ['fr','Ce joueur n’est pas mal, mais peut-être pas encore prêt.'],
    ['es','El jugador no está mal, pero quizá no esté listo todavía.'],
    ['ar','هذا اللاعب ليس سيئا، لكن ربما يحتاج وقتا.'],
    ['ar-tn','اللاعب هذا موش خايب، أما يمكن موش جاهز توة.']
  ];
  for(const [language,message] of cases){
    const signals=analyzeMessinhoLanguage(message).signals;
    assert.equal(signals.negation,true,language);
    assert.ok(signals.negation_scope_cues.includes('not_bad'),language);
    assert.ok(signals.qualified_evaluation_cues.includes('not_bad'),language);
    assert.equal(signals.uncertainty,true,language);
    assert.ok(signals.uncertainty_cues.includes('uncertainty'),language);
    assert.equal(signals.contrast,true,language);
    assert.ok(signals.contrast_cues.includes('contrast'),language);
  }
});

test('detects not-necessarily qualifications across all six language profiles',()=>{
  const cases=[
    ['de','Der Spieler ist nicht unbedingt bereit.'],
    ['en','The player is not necessarily ready.'],
    ['fr','Le joueur n’est pas forcément prêt.'],
    ['es','No necesariamente está listo.'],
    ['ar','هذا اللاعب ليس بالضرورة جاهزا.'],
    ['ar-tn','اللاعب هذا موش بالضرورة جاهز.']
  ];
  for(const [language,message] of cases){
    const signals=analyzeMessinhoLanguage(message).signals;
    assert.ok(signals.negation_scope_cues.includes('not_necessarily'),language);
    assert.ok(signals.qualified_evaluation_cues.includes('not_necessarily'),language);
  }
});

test('recognizes Tunisian Arabizi qualification, uncertainty and contrast',()=>{
  const signals=analyzeMessinhoLanguage('Mouch khayeb, ama yemken mazel ma jé.').signals;
  assert.equal(signals.negation,true);
  assert.ok(signals.negation_scope_cues.includes('not_bad'));
  assert.equal(signals.uncertainty,true);
  assert.ok(signals.uncertainty_cues.includes('uncertainty'));
  assert.equal(signals.contrast,true);
  assert.ok(signals.contrast_cues.includes('contrast'));
});

test('does not invent a qualified evaluation for plain direct negation',()=>{
  const signals=analyzeMessinhoLanguage('The player is not ready.').signals;
  assert.equal(signals.negation,true);
  assert.deepEqual(signals.negation_scope_cues,[]);
  assert.deepEqual(signals.qualified_evaluation_cues,[]);
});


test('publishes semantic nuance cues in stable chat metadata',()=>{
  const context=buildMessinhoLinguisticContext('The player is not bad, but perhaps not ready yet.',[]);
  const metadata=buildMessinhoLinguisticResponseMetadata(context);
  assert.deepEqual([...metadata.signals.negation_scope_cues].sort(),['not_bad','not_yet']);
  assert.deepEqual(metadata.signals.qualified_evaluation_cues,['not_bad']);
  assert.deepEqual(metadata.signals.uncertainty_cues,['uncertainty']);
  assert.deepEqual(metadata.signals.contrast_cues,['contrast']);
});


test('builds a shared readiness concept across all six language profiles without rewriting source text',()=>{
  const cases=[
    ['de','Der Spieler ist noch nicht bereit.'],
    ['en','The player is not ready yet.'],
    ['fr','Le joueur n’est pas encore prêt.'],
    ['es','El jugador todavía no está listo.'],
    ['ar','هذا اللاعب ليس جاهزا بعد.'],
    ['ar-tn','اللاعب هذا موش جاهز توة.']
  ];
  for(const [language,message] of cases){
    const context=buildMessinhoLinguisticContext(message,[]);
    assert.ok(context.semantic_frames.some(frame=>frame.concepts.includes('player_readiness')),language);
    assert.ok(context.semantic_frames.some(frame=>frame.language_id===language),language);
    assert.equal(context.action.source_text,message);
    assert.equal(context.semantic_summary.source_text_preserved,true);
  }
});

test('keeps evaluation, readiness, uncertainty and contrast as separate semantic evidence',()=>{
  const message='The player is not bad, but perhaps not ready yet.';
  const context=buildMessinhoLinguisticContext(message,[]);
  const frame=context.semantic_frames[0];
  assert.ok(frame.concepts.includes('performance_quality'));
  assert.ok(frame.concepts.includes('player_readiness'));
  assert.ok(frame.cues.negation_scope_cues.includes('not_bad'));
  assert.ok(frame.cues.negation_scope_cues.includes('not_yet'));
  assert.ok(frame.cues.uncertainty_cues.includes('uncertainty'));
  assert.ok(frame.cues.contrast_cues.includes('contrast'));
  assert.equal(frame.interpretation.certainty,'qualified_or_uncertain');
  assert.equal(frame.interpretation.relation,'contrast_marker_detected');
  assert.equal(frame.scope,'segment_level_not_full_semantic_parse');
  assert.equal(context.action.source_text,message);
});

test('connects meaning evidence across code-switched clauses while retaining language boundaries',()=>{
  const message='The player is not ready yet, mais le joueur peut progresser.';
  const context=buildMessinhoLinguisticContext(message,[]);
  assert.ok(context.semantic_summary.cross_language);
  assert.ok(context.semantic_summary.language_ids.includes('en'));
  assert.ok(context.semantic_summary.language_ids.includes('fr'));
  assert.ok(context.semantic_summary.concepts.includes('player_readiness'));
  assert.ok(context.semantic_summary.concepts.includes('development'));
  assert.equal(context.segments.map(segment=>segment.text).join(' '),message);
  assert.equal(context.semantic_summary.source_text_preserved,true);
});

test('publishes semantic frames and summary in stable chat metadata',()=>{
  const context=buildMessinhoLinguisticContext('Der Spieler ist nicht schlecht, aber vielleicht noch nicht bereit.',[]);
  const metadata=buildMessinhoLinguisticResponseMetadata(context);
  assert.deepEqual(metadata.semantic_frames,context.semantic_frames);
  assert.deepEqual(metadata.semantic_summary,context.semantic_summary);
  assert.ok(metadata.semantic_summary.concepts.includes('performance_quality'));
  assert.ok(metadata.semantic_summary.concepts.includes('player_readiness'));
});

test('does not invent semantic frames for neutral or empty content',()=>{
  const neutral=buildMessinhoLinguisticContext('OK',[]);
  assert.deepEqual(neutral.semantic_frames,[]);
  assert.equal(neutral.semantic_summary.cross_language,false);
  assert.equal(buildMessinhoLinguisticResponseMetadata(null),null);
});

test('builds explicit bounded semantic relation candidates in the conversation context',()=>{
  const context=buildMessinhoLinguisticContext('The player is not bad, but perhaps not ready yet.',[]);
  assert.equal(context.semantic_relations.status,'candidate_relations_found');
  assert.ok(context.semantic_relations.relations.some(item=>item.type==='qualification_candidate'));
  assert.equal(context.semantic_relations.source_text_preserved,true);
  assert.ok(context.semantic_relations.limitations.some(item=>item.includes('scope remain unresolved')));
});

test('publishes semantic relation analysis in stable chat response metadata',()=>{
  const context=buildMessinhoLinguisticContext('Der Spieler ist nicht schlecht, aber vielleicht noch nicht bereit.',[]);
  const metadata=buildMessinhoLinguisticResponseMetadata(context);
  assert.deepEqual(metadata.semantic_relations,context.semantic_relations);
  assert.ok(metadata.semantic_relations.relation_count>=1);
});

test('keeps semantic relation output empty and explicit for neutral messages',()=>{
  const context=buildMessinhoLinguisticContext('Hallo zusammen.',[]);
  assert.equal(context.semantic_relations.status,'no_supported_relations');
  assert.equal(context.semantic_relations.relation_count,0);
});


test('recognizes indirect information requests without requiring a question mark in all six language profiles',()=>{
  const cases=[
    ['de','Ich würde gern wissen, ob der Spieler für U19 bereit ist.'],
    ['en','I was wondering whether the player is ready for U19.'],
    ['fr',"J'aimerais savoir si le joueur est prêt pour les U19."],
    ['es','Quisiera saber si el jugador está listo para U19.'],
    ['ar','أود أن أعرف هل اللاعب جاهز لفريق تحت 19 سنة.'],
    ['ar-tn','Nheb na3ref ken el joueur bech ykoun ready lel U19.']
  ];
  for(const [language,message] of cases){
    const result=analyzeMessinhoLanguage(message);
    assert.equal(result.primary_language,language,message);
    assert.equal(result.signals.questions,true,message);
    assert.equal(result.signals.question_form,'indirect',message);
    assert.equal(result.signals.question_evidence,'indirect_request_pattern',message);
  }
});

test('does not classify a normal preference or intention as an indirect question',()=>{
  const cases=[
    'Ich möchte den Spieler weiterentwickeln.',
    'I would like to improve the player.',
    'Je voudrais améliorer le joueur.',
    'Quisiera mejorar el rendimiento del jugador.',
    'أريد تطوير اللاعب.',
    'Nheb n7assen el joueur.'
  ];
  for(const message of cases){
    const result=analyzeMessinhoLanguage(message);
    assert.equal(result.signals.questions,false,message);
    assert.equal(result.signals.question_form,'none',message);
  }
});


test('matches paraphrased player-readiness phrases across all six language profiles',()=>{
  const samples=[
    ['de','Der Spieler ist fit zum Spielen.','player_readiness'],
    ['en','The winger is cleared to play.','player_readiness'],
    ['fr','Ce joueur est apte à jouer.','player_readiness'],
    ['es','El delantero está listo para jugar.','player_readiness'],
    ['ar','هذا اللاعب جاهز للعب.','player_readiness'],
    ['ar-tn','El joueur mrigel lel match.','player_readiness']
  ];
  for(const [language,message,concept] of samples){
    const result=buildMessinhoLinguisticContext(message,[]);
    const frame=result.semantic_frames.find(item=>item.language_id===language);
    assert.ok(frame,'expected a ' + language + ' semantic frame');
    assert.ok(frame.concepts.includes(concept),language + ': ' + message);
    assert.ok(frame.matched_phrases.some(item=>item.concept===concept));
    assert.equal(frame.lexicon_version,'0.2.0');
  }
});

test('maps meaning variants to performance, development, capability and availability concepts',()=>{
  const cases=[
    ['de','Der Spieler steht zur Verfügung.','availability'],
    ['en','He has the ability to improve.','capability'],
    ['fr','Il a une marge de progression.','development'],
    ['es','Su rendimiento está por debajo de la media.','performance_quality'],
    ['ar','اللاعب قادر على التطور.','capability'],
    ['ar-tn','El joueur behi barcha.','performance_quality']
  ];
  for(const [language,message,concept] of cases){
    const result=buildMessinhoLinguisticContext(message,[]);
    const frame=result.semantic_frames.find(item=>item.language_id===language);
    assert.ok(frame,'expected a ' + language + ' semantic frame');
    assert.ok(frame.concepts.includes(concept),language + ': ' + message);
  }
});

test('uses token boundaries so a substring such as already does not imply readiness',()=>{
  const result=buildMessinhoLinguisticContext('The player already scored twice.',[]);
  assert.equal(result.semantic_frames.some(frame=>frame.concepts.includes('player_readiness')),false);
});

test('keeps phrase matches as candidates and preserves the original message',()=>{
  const message='Der Spieler ist vielleicht noch nicht einsatzbereit.';
  const result=buildMessinhoLinguisticContext(message,[]);
  const frame=result.semantic_frames.find(item=>item.language_id==='de');
  assert.ok(frame.concepts.includes('player_readiness'));
  assert.ok(frame.cues.negation_scope_cues.includes('not_yet'));
  assert.equal(frame.source_text_preserved,true);
  assert.match(result.semantic_summary.limitation,/candidates, not verified meaning/i);
});


test('preserves qualified not-bad performance meaning across all six language profiles',()=>{
  const cases=[
    ['de','Der Spieler ist nicht schlecht.'],
    ['en','The player is not bad.'],
    ['fr','Le joueur n’est pas mal.'],
    ['es','El jugador no está mal.'],
    ['ar','اللاعب ليس سيئا.'],
    ['ar-tn','اللاعب موش خايب.']
  ];
  for(const [language,message] of cases){
    const context=buildMessinhoLinguisticContext(message,[]);
    const frame=context.semantic_frames.find(item=>item.language_id===language);
    assert.ok(frame,'expected a '+language+' semantic frame');
    assert.ok(frame.concepts.includes('performance_quality'),language+': '+message);
    assert.ok(frame.cues.negation_scope_cues.includes('not_bad'),language+': '+message);
    assert.ok(frame.cues.qualified_evaluation_cues.includes('not_bad'),language+': '+message);
    assert.equal(frame.source_text_preserved,true,language);
    assert.equal(context.action.source_text,message);
  }
});

test('preserves not-yet and uncertainty cues with readiness evidence across all six profiles',()=>{
  const cases=[
    ['de','Der Spieler ist vielleicht noch nicht spielbereit.'],
    ['en','The player is perhaps not ready yet.'],
    ['fr','Ce joueur n’est peut-être pas encore prêt à jouer.'],
    ['es','El jugador quizá todavía no está listo para jugar.'],
    ['ar','ربما اللاعب ليس جاهزا بعد.'],
    ['ar-tn','اللاعب موش جاهز للماتش، يمكن.']
  ];
  for(const [language,message] of cases){
    const context=buildMessinhoLinguisticContext(message,[]);
    const frame=context.semantic_frames.find(item=>item.language_id===language);
    assert.ok(frame,'expected a '+language+' semantic frame');
    assert.ok(frame.concepts.includes('player_readiness'),language+': '+message);
    assert.ok(frame.cues.negation_scope_cues.includes('not_yet'),language+': '+message);
    assert.ok(frame.cues.uncertainty_cues.includes('uncertainty'),language+': '+message);
    assert.equal(frame.source_text_preserved,true,language);
  }
});


test('integrates bounded discourse reference candidates into context and stable chat metadata',()=>{
  const context=buildMessinhoLinguisticContext('The striker scored twice. He was decisive.',[]);
  assert.equal(context.discourse_references.status,'reference_candidates_found');
  assert.equal(context.discourse_references.links[0].status,'single_antecedent_candidate');
  assert.equal(context.discourse_references.links[0].identity_resolved,false);
  const metadata=buildMessinhoLinguisticResponseMetadata(context);
  assert.deepEqual(metadata.discourse_references,context.discourse_references);
});

test('keeps unresolved pronouns explicit when no supported player mention exists',()=>{
  const context=buildMessinhoLinguisticContext('He was excellent today.',[]);
  assert.equal(context.discourse_references.links[0].status,'unresolved_no_supported_antecedent');
  assert.equal(context.discourse_references.links[0].identity_resolved,false);
});


test('carries a supported player mention from a prior user turn without resolving identity as fact',()=>{
  const context=buildMessinhoLinguisticContext('He was decisive in the second half.',[
    {role:'user',text:'The striker scored twice yesterday.'}
  ]);
  assert.equal(context.discourse_references.status,'reference_candidates_found');
  const currentReference=context.discourse_references.links.find(item=>item.reference.segment_index===1);
  assert.ok(currentReference);
  assert.equal(currentReference.status,'single_antecedent_candidate');
  assert.equal(currentReference.antecedent_candidates[0].phrase,'striker');
  assert.equal(currentReference.identity_resolved,false);
});

test('does not use assistant-authored text as a player antecedent for user pronouns',()=>{
  const context=buildMessinhoLinguisticContext('He was decisive.',[
    {role:'assistant',text:'The striker scored twice yesterday.'}
  ]);
  assert.equal(context.discourse_references.links[0].status,'unresolved_no_supported_antecedent');
});


test('continues a discourse candidate chain across prior user turns only', () => {
  const context = buildMessinhoLinguisticContext('He changed the match.', [
    { role: 'user', text: 'The striker scored twice.' },
    { role: 'user', text: 'He was decisive.' }
  ]);
  const currentReference = context.discourse_references.links.find(
    item => item.reference.segment_index === 2
  );
  assert.ok(currentReference);
  assert.equal(currentReference.status, 'single_antecedent_candidate');
  assert.equal(currentReference.antecedent_candidates[0].phrase, 'striker');
  assert.equal(currentReference.antecedent_candidates[0].via_reference, true);
  assert.equal(currentReference.identity_resolved, false);
});

test('integrates an elliptical follow-up without treating it as a resolved identity', () => {
  const context = buildMessinhoLinguisticContext('What about the second half?', [
    { role: 'user', text: 'The striker scored twice.' }
  ]);
  const currentReference = context.discourse_references.links.find(
    item => item.reference.segment_index === 1
  );
  assert.ok(currentReference);
  assert.equal(currentReference.reference.kind, 'ellipsis_reference_candidate');
  assert.equal(currentReference.status, 'single_antecedent_candidate');
  assert.equal(currentReference.identity_resolved, false);
});
