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

test('hosted model settings are ignored and do not count as local MESSINHO readiness',async()=>{
 const audit=await runMessinhoFullStackIntelligenceAudit({env:{MESSINHO_MODEL_BASE_URL:'http://127.0.0.1:1234/v1',MESSINHO_MODEL_NAME:'external-model'}});
 const model=audit.modules.find(item=>item.category==='LLM & Modellbindung');
 assert.equal(model.ok,false);
 assert.equal(model.evidence.local_model_status,'not_configured');
 assert.equal(model.evidence.hosted_model_settings_ignored,true);
 assert.equal(model.evidence.local_model_probe,'not_requested');
 assert.equal(audit.scope.external_provider_calls,0);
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


test('optional live probe uses the local scratch runtime and never calls an external provider',async()=>{
 let localCalls=0;
 const audit=await runMessinhoFullStackIntelligenceAudit({
  probeLocalModel:true,
  env:{MESSINHO_MODEL_BASE_URL:'https://external.example/v1',MESSINHO_MODEL_API_KEY:'private-key',MESSINHO_MODEL_NAME:'external-model'},
  inspectArtifacts:async()=>({status:'artifacts_present',artifacts_present:true}),
  scratchReplyImpl:async({messages,maxNewTokens})=>{
   localCalls++;assert.equal(maxNewTokens,64);assert.equal(messages.length,2);
   return {status:'completed',content:'{"status":"VERSTANDEN","minutes":42}',model:'messinho-scratch'};
  }
 });
 const model=audit.modules.find(item=>item.category==='LLM & Modellbindung');
 assert.equal(model.ok,true,model.detail);assert.equal(model.evidence.probe_executed,true);
 assert.equal(model.evidence.local_model_probe,'completed');assert.equal(localCalls,1);
 assert.equal(audit.scope.external_provider_calls,0);assert.equal(audit.scope.local_model_inference_calls,1);
});
test('local model audit blocks inference when checkpoint artifacts are missing',async()=>{
 let localCalls=0;
 const audit=await runMessinhoFullStackIntelligenceAudit({
  probeLocalModel:true,env:{MESSINHO_MODEL_BASE_URL:'https://external.example/v1',MESSINHO_MODEL_NAME:'external-model'},
  inspectArtifacts:async()=>({status:'artifacts_missing',artifacts_present:false}),
  scratchReplyImpl:async()=>{localCalls++;throw new Error('must not run');}
 });
 const model=audit.modules.find(item=>item.category==='LLM & Modellbindung');
 assert.equal(model.ok,false);assert.equal(model.evidence.local_model_probe,'blocked');
 assert.equal(model.evidence.local_model_status,'artifacts_missing');assert.equal(localCalls,0);
 assert.equal(audit.scope.external_provider_calls,0);
});

