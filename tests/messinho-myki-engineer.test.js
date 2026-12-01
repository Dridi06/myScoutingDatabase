import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {generateMessinhoEngineeringProposal,isMessinhoEngineeringRequest,validateMessinhoEngineeringPatchAgainstSources} from '../backend/messinho-myki-engineer.js';

const sha='a'.repeat(40);
const patch='diff --git a/backend/messinho-input-correction.js b/backend/messinho-input-correction.js\nindex 1111111..2222222 100644\n--- a/backend/messinho-input-correction.js\n+++ b/backend/messinho-input-correction.js\n@@ -1 +1 @@\n-const value = 1;\n+const value = 2;\n';
const response=payload=>({ok:true,json:async()=>payload});
const candidate={title:'Verbesserte Eingabe-Normalisierung',rationale:'Ein konkreter Grenzfall in der Normalisierung wird nicht konsistent behandelt und kann sicher vereinheitlicht werden.',patch,test_plan:['Grenzfall und Normalfall prüfen','Regression für bestehende Korrekturen prüfen'],rollback_plan:'Vorherigen Commit wiederherstellen und beide Regressionstests erneut ausführen.'};
const sourceFor=url=>url.endsWith('/backend/messinho-input-correction.js')?'const value = 1;\n':'export const safe = true;\n';
const scratch=payload=>async({messages})=>{assert.equal(messages.length,2);return {status:'completed',content:JSON.stringify(payload)};};
const githubOnlyFetch=async url=>{
 if(url.includes('/commits/'))return response({sha});
 if(url.includes('raw.githubusercontent.com'))return {ok:true,text:async()=>sourceFor(url)};
 throw new Error('unexpected_url');
};

test('renders chat timestamps without a stray JSX brace after the time element',async()=>{
 const source=await readFile(new URL('../src/asi/MyKiChat.jsx',import.meta.url),'utf8');
 assert.equal(source.includes('</time>}</div>'),false);
 assert.match(source,/<time className="myki-chat-timestamp" dateTime=\{item\.timestamp\|\|undefined\}>\{formatTimestamp\(item\.timestamp\)\}<\/time><\/div>/);
});
test('recognizes explicit Admin self-review requests',()=>{
 assert.equal(isMessinhoEngineeringRequest('MESSINHO, entwickle eine Verbesserung für dich selbst'),true);
 assert.equal(isMessinhoEngineeringRequest('Bitte prüfe das System und optimiere es'),true);
 assert.equal(isMessinhoEngineeringRequest('MESSINHO soll Programmieren lernen'),true);
 assert.equal(isMessinhoEngineeringRequest('Suche einen U19 Stürmer'),false);
});
test('generates a validated proposal from a pinned source revision through local scratch inference only',async()=>{
 const calls=[];const fetchImpl=async url=>{calls.push(url);return githubOnlyFetch(url);};
 const result=await generateMessinhoEngineeringProposal({goal:'Prüfe MESSINHO auf konkrete sichere Verbesserungen',fetchImpl,scratchReplyImpl:scratch({proposal:candidate})});
 assert.equal(result.ok,true);assert.equal(result.proposal.benchmark_id,'feature/messinho-conversation-engine@'+sha);
 assert.equal(result.tests_executed,false);assert.equal(result.execution_mode,'proposal_only');
 assert.equal(calls.length,18);assert.ok(calls.some(url=>url.endsWith('/src/asi/MyKiChat.jsx')));
 assert.ok(calls[0].includes('feature%2Fmessinho-conversation-engine'));
 assert.ok(calls.every(url=>url.includes('api.github.com')||url.includes('raw.githubusercontent.com')));
});
test('returns no proposal when the local reviewer cannot prove an improvement',async()=>{
 const result=await generateMessinhoEngineeringProposal({goal:'Bitte prüfe das System auf Verbesserungen',fetchImpl:githubOnlyFetch,scratchReplyImpl:scratch({proposal:null})});
 assert.equal(result.ok,true);assert.equal(result.proposal,null);assert.equal(result.reason,'no_reliable_improvement');
});
test('fails closed without own local model artifacts and ignores hosted model configuration',async()=>{
 let networkCalls=0;
 const result=await generateMessinhoEngineeringProposal({goal:'System verbessern',env:{MESSINHO_MODEL_BASE_URL:'https://external.example/v1',MESSINHO_MODEL_NAME:'external-model',OPENAI_API_KEY:'legacy-secret'},fetchImpl:async()=>{networkCalls++;throw new Error('must not fetch sources without local model');}});
 assert.equal(result.ok,false);assert.equal(result.code,'MYKI_ENGINEERING_LOCAL_MODEL_UNAVAILABLE');assert.equal(networkCalls,0);
 assert.equal(JSON.stringify(result).includes('legacy-secret'),false);
});
test('fails closed when the pinned GitHub source cannot be retrieved',async()=>{
 const result=await generateMessinhoEngineeringProposal({goal:'System verbessern',fetchImpl:async()=>({ok:false,status:503}),scratchReplyImpl:scratch({proposal:null})});
 assert.equal(result.ok,false);assert.equal(result.failure_stage,'github_commit');assert.equal(result.failure_reason,'github_http_503');
});
test('rejects a proposal containing a disallowed source patch',async()=>{
 const unsafe={...candidate,patch:patch.replace('const value = 2;','process.env.SECRET')};
 const result=await generateMessinhoEngineeringProposal({goal:'System verbessern',fetchImpl:githubOnlyFetch,scratchReplyImpl:scratch({proposal:unsafe})});
 assert.equal(result.ok,false);assert.equal(result.code,'MYKI_ENGINEERING_PROPOSAL_REJECTED');
});
test('accepts a real allowlisted source file larger than the former 16k limit',async()=>{
 const fetchImpl=async url=>{if(url.includes('/backend/messinho-development.js'))return {ok:true,text:async()=>'x'.repeat(24000)};return githubOnlyFetch(url);};
 const result=await generateMessinhoEngineeringProposal({goal:'Prüfe MESSINHO auf konkrete sichere Verbesserungen',fetchImpl,scratchReplyImpl:scratch({proposal:candidate})});
 assert.equal(result.ok,true);assert.equal(result.proposal.title,candidate.title);
});
test('reports an oversized source file with a safe file-specific reason',async()=>{
 const fetchImpl=async url=>{if(url.includes('/backend/messinho-development.js'))return {ok:true,text:async()=>'x'.repeat(32001)};return githubOnlyFetch(url);};
 const result=await generateMessinhoEngineeringProposal({goal:'Prüfe MESSINHO auf konkrete sichere Verbesserungen',fetchImpl,scratchReplyImpl:scratch({proposal:candidate})});
 assert.equal(result.ok,false);assert.equal(result.code,'MYKI_ENGINEERING_SOURCE_SIZE_LIMIT');
 assert.equal(result.failure_reason,'source_size_limit_exceeded:backend/messinho-development.js');
});
test('reports GitHub failures without exposing unrelated credentials',async()=>{
 const result=await generateMessinhoEngineeringProposal({goal:'Prüfe MESSINHO auf konkrete sichere Verbesserungen',env:{MESSINHO_MODEL_API_KEY:'secret-test-value'},fetchImpl:async()=>({ok:false,status:503}),scratchReplyImpl:scratch({proposal:null})});
 assert.equal(result.ok,false);assert.equal(result.failure_stage,'github_commit');assert.equal(result.failure_reason,'github_http_503');
 assert.equal(JSON.stringify(result).includes('secret-test-value'),false);
});
test('rejects a model patch whose old lines do not exist in the pinned source',()=>{
 const result=validateMessinhoEngineeringPatchAgainstSources(patch,[{path:'backend/messinho-input-correction.js',content:'const actual = 1;\n'}]);
 assert.equal(result.ok,false);assert.equal(result.reason,'patch_context_does_not_match_pinned_source');
});
test('accepts only an anchored hunk matching the exact source context',()=>{
 const result=validateMessinhoEngineeringPatchAgainstSources(patch,[{path:'backend/messinho-input-correction.js',content:'const value = 1;\n'}]);
 assert.equal(result.ok,true);assert.equal(result.sections,1);
});
test('retries transient GitHub failures but never attempts a model endpoint',async()=>{
 let githubCalls=0;const calls=[];
 const fetchImpl=async url=>{calls.push(url);if(url.includes('/commits/')){githubCalls++;return githubCalls===1?{ok:false,status:503}:response({sha});}return githubOnlyFetch(url);};
 const result=await generateMessinhoEngineeringProposal({goal:'Prüfe MESSINHO auf konkrete sichere Verbesserungen',fetchImpl,scratchReplyImpl:scratch({proposal:null})});
 assert.equal(result.ok,true);assert.equal(result.proposal,null);assert.equal(githubCalls,2);
 assert.ok(calls.every(url=>url.includes('api.github.com')||url.includes('raw.githubusercontent.com')));
});
