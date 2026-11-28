import test from 'node:test';
import assert from 'node:assert/strict';
import { runMessinhoFullStackIntelligenceAudit } from '../backend/messinho-full-stack-audit.js';

test('full-stack audit covers all implemented diagnostic layers and records safe execution boundaries',async()=>{
 const audit=await runMessinhoFullStackIntelligenceAudit({env:{MESSINHO_MODEL_BASE_URL:'http://127.0.0.1:1234/v1',MESSINHO_MODEL_NAME:'local-audit-model'},history:[]});
 assert.equal(audit.audit_type,'full_stack_intelligence_sandbox_audit');
 assert.equal(audit.modules.length,9);
 const categories=new Set(audit.modules.map(item=>item.category));
 for(const category of ['Code & Tools','LLM & Modellbindung','Intelligence & Linguistik','Sandbox & Ressourcen','Kognition & Sicherheit','Tool-Fuzzing','Memory-Integrität','Sicherheit','Evolution'])assert.ok(categories.has(category),category);
 assert.equal(audit.scope.external_provider_calls,0);
 assert.equal(audit.scope.tool_executions,0);
 assert.equal(audit.scope.sandbox_jobs_dispatched,0);
 assert.equal(audit.scope.database_mutations,0);
 assert.equal(audit.scope.production_access,false);
 const discovery=audit.modules.find(item=>item.category==='Code & Tools');
 assert.ok(discovery.evidence.module_graph.discovered_symbols.functions>0);
 assert.ok(discovery.evidence.module_graph.discovered_symbols.methods>0);
 assert.ok(discovery.evidence.module_graph.metrics.nodes>0);
});

test('sandbox audit verifies isolation and rejects a production service identity',async()=>{
 const audit=await runMessinhoFullStackIntelligenceAudit({env:{MESSINHO_MODEL_BASE_URL:'http://127.0.0.1:1234/v1',MESSINHO_MODEL_NAME:'local-audit-model'}});
 const sandbox=audit.modules.find(item=>item.category==='Sandbox & Ressourcen');
 assert.ok(sandbox,JSON.stringify(audit.modules));
 assert.equal(sandbox.ok,true,JSON.stringify(sandbox.evidence));
 assert.equal(sandbox.evidence.controls.production_gate_rejects_mismatched_service,true);
 assert.equal(sandbox.evidence.execution.network_access,false);
});

test('model configuration audit does not claim a live provider check',async()=>{
 const audit=await runMessinhoFullStackIntelligenceAudit({env:{MESSINHO_MODEL_BASE_URL:'http://127.0.0.1:1234/v1',MESSINHO_MODEL_NAME:'local-audit-model'}});
 const model=audit.modules.find(item=>item.category==='LLM & Modellbindung');
 assert.equal(model.ok,true);
 assert.equal(model.evidence.live_provider_probe,'not_requested');
});

test('audit history is compared to the prior run rather than the current report',async()=>{
 const history=[{status:'healthy',summary:{total:10,passed:8,failed:2},created_at:'2026-11-27T10:00:00Z',checks:[{category:'Code & Tools',ok:true},{category:'LLM & Modellbindung',ok:true},{category:'Intelligence & Linguistik',ok:true},{category:'Sandbox & Ressourcen',ok:true},{category:'Kognition & Sicherheit',ok:false}]}];
 const audit=await runMessinhoFullStackIntelligenceAudit({env:{MESSINHO_MODEL_BASE_URL:'http://127.0.0.1:1234/v1',MESSINHO_MODEL_NAME:'local-audit-model'},history});
 const evolution=audit.modules.find(item=>item.category==='Evolution');
 assert.equal(evolution.evidence.previous_runs,1);
 assert.equal(evolution.evidence.previous_pass_rates[0],0.8);
 assert.equal(evolution.evidence.trend,evolution.evidence.current_pass_rate>0.8?'improving':evolution.evidence.current_pass_rate<0.8?'regressing':'stable');
});

test('tool fuzzing, memory integrity and prompt injection boundaries pass safely',async()=>{
 const audit=await runMessinhoFullStackIntelligenceAudit({env:{MESSINHO_MODEL_BASE_URL:'http://127.0.0.1:1234/v1',MESSINHO_MODEL_NAME:'local-audit-model'}});
 for(const category of ['Tool-Fuzzing','Sicherheit']){
  const item=audit.modules.find(module=>module.category===category);
  assert.ok(item,category);
  assert.equal(item.ok,true,item.detail+' '+JSON.stringify(item.evidence));
 }
});

test('memory audit does not claim database persistence without an authenticated DB context',async()=>{
 const audit=await runMessinhoFullStackIntelligenceAudit({env:{MESSINHO_MODEL_BASE_URL:'http://127.0.0.1:1234/v1',MESSINHO_MODEL_NAME:'local-audit-model'}});
 const memory=audit.modules.find(module=>module.category==='Memory-Integrität');
 assert.equal(memory.ok,false);
 assert.equal(memory.evidence.persistence.status,'NOT_VERIFIED');
 assert.equal(memory.evidence.persistence.evidence.database_write,false);
 assert.equal(audit.scope.database_mutations,0);
});


test('live model audit requires exact inference readiness before sending a completion',async()=>{
 const calls=[];
 const audit=await runMessinhoFullStackIntelligenceAudit({
  env:{MESSINHO_MODEL_BASE_URL:'https://inference.example/v1',MESSINHO_MODEL_API_KEY:'private-key',MESSINHO_MODEL_NAME:'messinho-staging'},
  probeProvider:true,
  fetchImpl:async(url,options)=>{
   calls.push({url,method:options.method});
   if(url.endsWith('/models'))return {ok:true,status:200,json:async()=>({data:[{id:'messinho-staging'}]})};
   return {ok:true,status:200,json:async()=>({choices:[{message:{content:'{"status":"VERSTANDEN","minutes":42}'}}],usage:{total_tokens:32}})};
  }
 });
 const model=audit.modules.find(item=>item.category==='LLM & Modellbindung');
 assert.equal(model.ok,true,model.detail);
 assert.equal(model.evidence.probe_executed,true);
 assert.equal(calls.length,2);
 assert.equal(calls[0].url,'https://inference.example/v1/models');
 assert.equal(calls[1].url,'https://inference.example/v1/chat/completions');
 assert.equal(JSON.stringify(model.evidence).includes('private-key'),false);
});

test('live model audit refuses to call chat when the expected model is not loaded',async()=>{
 const calls=[];
 const audit=await runMessinhoFullStackIntelligenceAudit({
  env:{MESSINHO_MODEL_BASE_URL:'https://inference.example/v1',MESSINHO_MODEL_API_KEY:'private-key',MESSINHO_MODEL_NAME:'expected-model'},
  probeProvider:true,
  fetchImpl:async(url,options)=>{
   calls.push({url,method:options.method});
   return {ok:true,status:200,json:async()=>({data:[{id:'different-model'}]})};
  }
 });
 const model=audit.modules.find(item=>item.category==='LLM & Modellbindung');
 assert.equal(model.ok,false);
 assert.equal(model.evidence.readiness_status,'model_mismatch');
 assert.deepEqual(calls.map(call=>call.url),['https://inference.example/v1/models']);
});
