import test from 'node:test';
import assert from 'node:assert/strict';
import {researchMessinhoGeneralQuestion} from '../backend/messinho-general-research.js';

test('general research forwards runtime foundation context to local scratch synthesis',async()=>{
 const localCalls=[];
 const sources=[
  {title:'Kreuzbandverletzung und Kniegelenk',url:'https://sports-medicine.example.org/acl',content:'Eine Kreuzbandverletzung wird abhängig von Begleitverletzungen und Befund behandelt. Sie betrifft das Kniegelenk und kann die Stabilität beeinträchtigen. Behandlung und Rehabilitation hängen von Begleitverletzungen, klinischer Untersuchung, funktionellem Fortschritt und den sportlichen Anforderungen ab. Die Genesung lässt sich nicht aus einem einzelnen Merkmal ableiten.'},
  {title:'Rehabilitation nach Kreuzbandverletzung',url:'https://orthopaedics.example.net/acl-rehabilitation',content:'Eine Kreuzbandverletzung wird abhängig von Befund und Funktionsstatus behandelt und betrifft das Kniegelenk. Die Behandlung und Rehabilitation verlaufen schrittweise und hängen von Symptomen, Kraft, Bewegungsqualität, neuromuskulärer Kontrolle und Kriterien für die Rückkehr zum Sport ab. Eine individuelle Beurteilung ist wichtig.'}
 ];
 const core=[{key:'medicine.acl',title:'Vorderes Kreuzband und Rehabilitation',level:'foundational',definition:'Das vordere Kreuzband stabilisiert das Knie; Rehabilitation ist individuell.',limitations:['Keine pauschale Genesungsdauer.']}];
 const fetchImpl=async url=>{assert.equal(url,'https://api.tavily.com/search');return {ok:true,json:async()=>({results:sources})};};
 const scratchReplyImpl=async({messages})=>{
  const critic=messages[0].content.includes('unabhängige Qualitätsprüfer');
  localCalls.push({critic,messages});
  const claim='Eine Kreuzbandverletzung betrifft das Kniegelenk.';
  return {status:'completed',content:critic?JSON.stringify({passed:true,score:9,feedback:'Keine Korrektur erforderlich.'}):JSON.stringify({answer:claim,claims:[{text:claim,source_urls:sources.map(source=>source.url)}]})};
 };
 const result=await researchMessinhoGeneralQuestion('Was ist eine Kreuzbandverletzung und wie wird sie behandelt?',{TAVILY_API_KEY:'test',MESSINHO_MODEL_BASE_URL:'https://external.example/v1',MESSINHO_MODEL_API_KEY:'ignored',MESSINHO_MODEL_NAME:'external-model'},fetchImpl,core,scratchReplyImpl);
 assert.equal(result.status,'completed');assert.equal(result.quality_control.passed,true);
 const synthesis=localCalls.find(call=>!call.critic);assert.ok(synthesis);
 const userPayload=JSON.parse(synthesis.messages[1].content);
 assert.deepEqual(userPayload.core_foundation_context,core);
});
