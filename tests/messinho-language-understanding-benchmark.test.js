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
