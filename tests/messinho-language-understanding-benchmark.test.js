import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeMessinhoLanguage, buildMessinhoLinguisticContext } from '../backend/messinho-linguistic-intelligence.js';
import { buildMessinhoScratchLinguisticContext } from '../backend/messinho-scratch-context-adapter.js';

// Deterministic language-understanding benchmark for the existing linguistic layer.
// This measures bounded signals and routing metadata, not free-form model intelligence.
const cases = [
  {id:'de-cause',language:'de',cue:'causal_cues',text:'Der Spieler ist stark, weil er regelmäßig trainiert.'},
  {id:'de-condition',language:'de',cue:'conditional_cues',text:'Wenn der Spieler trainiert, kann er sich verbessern.'},
  {id:'de-comparison',language:'de',cue:'comparative_cues',text:'Der Spieler ist besser als sein Teamkollege.'},
  {id:'de-time',language:'de',cue:'temporal_cues',text:'Danach ist der Spieler wieder verfügbar.'},
  {id:'en-cause',language:'en',cue:'causal_cues',text:'The player is strong because he trains every day.'},
  {id:'en-condition',language:'en',cue:'conditional_cues',text:'If the player trains, he can improve.'},
  {id:'en-comparison',language:'en',cue:'comparative_cues',text:'The player is better than his teammate.'},
  {id:'en-time',language:'en',cue:'temporal_cues',text:'After the match, the player is available again.'},
  {id:'fr-cause',language:'fr',cue:'causal_cues',text:'Le joueur est fort parce que le joueur s’entraîne régulièrement.'},
  {id:'fr-condition',language:'fr',cue:'conditional_cues',text:'Si le joueur s’entraîne, il peut progresser.'},
  {id:'fr-comparison',language:'fr',cue:'comparative_cues',text:'Le joueur est meilleur que son coéquipier.'},
  {id:'fr-time',language:'fr',cue:'temporal_cues',text:'Après le match, le joueur est disponible.'},
  {id:'es-cause',language:'es',cue:'causal_cues',text:'El jugador es fuerte porque entrena cada día.'},
  {id:'es-condition',language:'es',cue:'conditional_cues',text:'Si el jugador entrena, puede mejorar.'},
  {id:'es-comparison',language:'es',cue:'comparative_cues',text:'El jugador es mejor que su compañero.'},
  {id:'es-time',language:'es',cue:'temporal_cues',text:'Después del partido, el jugador está disponible.'},
  {id:'ar-cause',language:'ar',cue:'causal_cues',text:'هذا اللاعب قوي لأن اللاعب يتدرب كل يوم.'},
  {id:'ar-condition',language:'ar',cue:'conditional_cues',text:'إذا تدرب اللاعب بانتظام يمكنه أن يتحسن.'},
  {id:'ar-comparison',language:'ar',cue:'comparative_cues',text:'هذا اللاعب أفضل من زميله.'},
  {id:'ar-time',language:'ar',cue:'temporal_cues',text:'بعد المباراة أصبح اللاعب متاحاً.'},
  {id:'ar-tn-cause',language:'ar-tn',cue:'causal_cues',text:'El joueur behi 5ater yetrena barcha.'},
  {id:'ar-tn-condition',language:'ar-tn',cue:'conditional_cues',text:'Ken el joueur yetrena barcha, ynajem yet7assen.'},
  {id:'ar-tn-comparison',language:'ar-tn',cue:'comparative_cues',text:'El joueur akther rapide men el lekher barcha.'},
  {id:'ar-tn-time',language:'ar-tn',cue:'temporal_cues',text:'Ba3d el match, el joueur yarja3 disponible barcha.'}
];

test('language-understanding benchmark is balanced across all six language profiles',()=>{
  assert.equal(cases.length,24);
  for(const language of ['de','en','fr','es','ar','ar-tn']){
    assert.equal(cases.filter(item=>item.language===language).length,4,language);
  }
  assert.equal(new Set(cases.map(item=>item.id)).size,cases.length);
});

test('all benchmark prompts receive the expected language and discourse relation cue',()=>{
  const failures=[];
  for(const item of cases){
    const detected=analyzeMessinhoLanguage(item.text);
    const context=buildMessinhoScratchLinguisticContext(item.text);
    if(detected.primary_language!==item.language && context.language.response_language!==item.language){
      failures.push({id:item.id,expected_language:item.language,actual_language:detected.primary_language,confidence:detected.confidence});
    }
    if(!context.semantic_cues[item.cue]?.includes(item.cue.replace('_cues','').replace('causal','causal').replace('conditional','conditional').replace('comparative','comparative').replace('temporal','temporal'))){
      failures.push({id:item.id,missing_cue:item.cue,actual:context.semantic_cues[item.cue]});
    }
  }
  assert.deepEqual(failures,[]);
});

test('benchmark verifies the semantic relation contract reaches the local inference adapter',()=>{
  const result=buildMessinhoLinguisticContext('Der Spieler ist besser als zuvor, weil er regelmäßig trainiert.');
  const types=result.semantic_relations.relations.map(item=>item.type);
  assert.ok(types.includes('comparative_candidate'));
  assert.ok(types.includes('causal_candidate'));
  const adapter=buildMessinhoScratchLinguisticContext('Der Spieler ist besser als zuvor, weil er regelmäßig trainiert.');
  assert.ok(adapter.semantic_relation_types.includes('comparative_candidate'));
  assert.ok(adapter.semantic_relation_types.includes('causal_candidate'));
  assert.ok(adapter.semantic_concept_types.includes('performance_quality'));
  assert.equal(adapter.version,'messinho-linguistic-context-v5');
});


const semanticCases = [
  ['de','player_readiness','Der Spieler ist heute fit zum Spielen und einsatzbereit.'],
  ['en','player_readiness','The winger is fit to play and ready for selection.'],
  ['fr','player_readiness','Ce joueur est apte à jouer et prêt pour le match.'],
  ['es','player_readiness','El delantero está listo para jugar y disponible para el partido.'],
  ['ar','player_readiness','هذا اللاعب جاهز للعب ومتاح للمباراة.'],
  ['ar-tn','player_readiness','El joueur mrigel lel match w ynajem يلعب.'],

  ['de','performance_quality','Der Spieler ist überzeugend und stark im Zweikampf.'],
  ['en','performance_quality','The midfielder is impressive and strong in possession.'],
  ['fr','performance_quality','Le milieu est convaincant et fort dans les duels.'],
  ['es','performance_quality','El centrocampista es convincente y fuerte en los duelos.'],
  ['ar','performance_quality','اللاعب ممتاز وقوي في المواجهات.'],
  ['ar-tn','performance_quality','اللاعب باهي برشا وقوي في المواجهات.'],

  ['de','development','Der Spieler macht Fortschritte und entwickelt sich weiter.'],
  ['en','development','The player can improve and is making progress.'],
  ['fr','development',"Le joueur peut progresser et s'améliorer."],
  ['es','development','El jugador puede mejorar y desarrollarse.'],
  ['ar','development','اللاعب يتطور ويتقدم مع التدريب.'],
  ['ar-tn','development','اللاعب موش مريقل توة، أما ينجم يتحسن.'],

  ['de','capability','Der Spieler ist in der Lage, beide Positionen zu spielen.'],
  ['en','capability','The player is able to play both positions.'],
  ['fr','capability','Le joueur est capable de jouer à deux postes.'],
  ['es','capability','El jugador es capaz de jugar en dos posiciones.'],
  ['ar','capability','اللاعب قادر على اللعب في مركزين.'],
  ['ar-tn','capability','اللاعب ينجم يلعب في زوز مراكز توة.'],

  ['de','availability','Der Spieler ist verfügbar und einsatzfähig.'],
  ['en','availability','The player is available and fit for selection.'],
  ['fr','availability','Le joueur est disponible pour le match.'],
  ['es','availability','El jugador está disponible para el partido.'],
  ['ar','availability','اللاعب متاح للمباراة.'],
  ['ar-tn','availability','اللاعب موجود اليوم وموش مصاب.']
];

const neutralCases = [
  ['de','Der Spieler trainiert am Dienstag mit der Mannschaft.'],
  ['en','The player attends the training session on Tuesday.'],
  ['fr','Le joueur participe à la séance mardi.'],
  ['es','El jugador participa en la sesión el martes.'],
  ['ar','اللاعب يتدرب مع الفريق يوم الثلاثاء.'],
  ['ar-tn','اللاعب يتمرن مع الفريق نهار الثلاثاء.']
];

const indirectQuestionCases = [
  ['de','Ich würde gern wissen, ob der Spieler einsatzbereit ist.'],
  ['en','I was wondering whether the player is ready for selection.'],
  ['fr',"J'aimerais savoir si le joueur est prêt à jouer."],
  ['es','Quisiera saber si el jugador está listo para jugar.'],
  ['ar','أود أن أعرف هل اللاعب جاهز للعب.'],
  ['ar-tn','Nheb na3ref ken el joueur bech ykoun ready lel U19.']
];

test('semantic phrase benchmark covers all five concepts in each of the six language profiles',()=>{
  assert.equal(semanticCases.length,30);
  for(const language of ['de','en','fr','es','ar','ar-tn']){
    assert.equal(semanticCases.filter(item=>item[0]===language).length,5,language);
  }
  for(const concept of ['player_readiness','performance_quality','development','capability','availability']){
    assert.equal(semanticCases.filter(item=>item[1]===concept).length,6,concept);
  }
});

test('semantic benchmark preserves language, phrase evidence and bounded v5 concept routing',()=>{
  const failures=[];
  for(const [language,concept,text] of semanticCases){
    const detected=analyzeMessinhoLanguage(text);
    const context=buildMessinhoLinguisticContext(text,[]);
    const frame=context.semantic_frames.find(item=>item.language_id===language);
    const adapter=buildMessinhoScratchLinguisticContext(text);
    const checks={
      language:detected.primary_language===language,
      frame:Boolean(frame),
      concept:Boolean(frame?.concepts.includes(concept)),
      phrase:Boolean(frame?.matched_phrases.some(item=>item.concept===concept)),
      source_preserved:frame?.source_text_preserved===true,
      adapter_version:adapter.version==='messinho-linguistic-context-v5',
      adapter_concept:adapter.semantic_concept_types.includes(concept),
      adapter_bounded:adapter.semantic_concept_types.length<=10,
      no_source_text:!Object.hasOwn(adapter,'source_text')&&!Object.hasOwn(adapter,'text')
    };
    for(const [check,passed] of Object.entries(checks)){
      if(!passed)failures.push({language,concept,text,check,detected_language:detected.primary_language,adapter_concepts:adapter.semantic_concept_types});
    }
  }
  assert.deepEqual(failures,[]);
});

test('neutral sentences across six profiles do not create semantic concept candidates',()=>{
  for(const [language,text] of neutralCases){
    const context=buildMessinhoLinguisticContext(text,[]);
    const adapter=buildMessinhoScratchLinguisticContext(text);
    assert.deepEqual(context.semantic_summary.concepts,[],language+': '+text);
    assert.deepEqual(adapter.semantic_concept_types,[],language+': '+text);
  }
});

test('indirect information requests remain indirect through the local v5 adapter in all six profiles',()=>{
  for(const [language,text] of indirectQuestionCases){
    const detected=analyzeMessinhoLanguage(text);
    const adapter=buildMessinhoScratchLinguisticContext(text);
    assert.equal(detected.primary_language,language,text);
    assert.equal(detected.signals.question_form,'indirect',text);
    assert.equal(adapter.dialogue.question_form,'indirect',text);
  }
});
