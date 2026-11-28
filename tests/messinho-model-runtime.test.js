import test from 'node:test';
import assert from 'node:assert/strict';
import {
 requestMessinhoModelCompletion,resolveMessinhoModelConfig,checkMessinhoModelReadiness
} from '../backend/messinho-model-runtime.js';

test('model runtime sends a bounded completion token budget and preserves JSON response format',async()=>{
 let captured=null;
 const result=await requestMessinhoModelCompletion({
  model:'audit-model',apiKey:'test-secret',baseUrl:'https://provider.invalid/v1',timeoutMs:1000,
  maxTokens:64,responseFormat:{type:'json_object'},
  messages:[{role:'user',content:'Return JSON only.'}],
  fetchImpl:async(_url,options)=>{
   captured=JSON.parse(options.body);
   return {ok:true,status:200,json:async()=>({model:'audit-model',choices:[{message:{content:'{"status":"VERSTANDEN","minutes":42}'}}],usage:{prompt_tokens:12,completion_tokens:8,total_tokens:20}})};
  }
 });
 assert.equal(captured.max_tokens,64);
 assert.deepEqual(captured.response_format,{type:'json_object'});
 assert.equal(result.status,'completed');
 assert.equal(JSON.parse(result.content).minutes,42);
 assert.equal(result.usage.total_tokens,20);
});

test('model runtime clamps completion token budget and never exposes provider credentials',async()=>{
 let captured=null;
 const result=await requestMessinhoModelCompletion({
  model:'audit-model',apiKey:'never-return-this',baseUrl:'https://provider.invalid/v1',
  maxTokens:9999,messages:[{role:'user',content:'test'}],
  fetchImpl:async(_url,options)=>{
   captured=JSON.parse(options.body);
   return {ok:false,status:401,json:async()=>({error:{code:'unauthorized',message:'invalid credentials'}})};
  }
 });
 assert.equal(captured.max_tokens,128);
 assert.equal(JSON.stringify(result).includes('never-return-this'),false);
});

test('local model endpoints do not require a hosted API key',()=>{
 const config=resolveMessinhoModelConfig({MESSINHO_MODEL_BASE_URL:'http://127.0.0.1:8080/v1',MESSINHO_MODEL_NAME:'local'});
 assert.equal(config.requiresApiKey,false);
 assert.equal(config.model,'local');
});

test('ordinary model requests are not globally capped by the diagnostic token budget',async()=>{
 let captured=null;
 await requestMessinhoModelCompletion({
  model:'normal-chat-model',apiKey:'test-secret',baseUrl:'https://provider.invalid/v1',
  messages:[{role:'user',content:'ordinary conversation'}],
  fetchImpl:async(_url,options)=>{
   captured=JSON.parse(options.body);
   return {ok:true,status:200,json:async()=>({choices:[{message:{content:'ok'}}]})};
  }
 });
 assert.equal(Object.prototype.hasOwnProperty.call(captured,'max_tokens'),false);
});

test('provider-neutral model configuration prefers MESSINHO settings over legacy OpenAI compatibility settings',()=>{
 const config=resolveMessinhoModelConfig({
  MESSINHO_MODEL_BASE_URL:'https://self-hosted.example/v1',
  MESSINHO_MODEL_API_KEY:'messinho-key',
  MESSINHO_MODEL_NAME:'self-hosted-chat',
  MESSINHO_MODEL_CONTEXT_WINDOW:'16384',
  MESSINHO_MODEL_MAX_COMPLETION_TOKENS:'4096',
  OPENAI_BASE_URL:'https://api.openai.com/v1',
  OPENAI_API_KEY:'legacy-key',
  OPENAI_MODEL:'gpt-4.1-mini'
 });
 assert.equal(config.baseUrl,'https://self-hosted.example/v1');
 assert.equal(config.apiKey,'messinho-key');
 assert.equal(config.model,'self-hosted-chat');
 assert.equal(config.contextWindowTokens,16384);
 assert.equal(config.maxCompletionTokens,4096);
 assert.equal(config.requiresApiKey,true);
 assert.equal(JSON.stringify(config).includes('legacy-key'),false);
});

test('OpenAI environment variables are ignored and cannot configure MESSINHO',()=>{
 const config=resolveMessinhoModelConfig({
  OPENAI_BASE_URL:'https://api.openai.com/v1',
  OPENAI_API_KEY:'temporary-key',
  OPENAI_MODEL:'gpt-4.1-mini'
 });
 assert.equal(config.baseUrl,'');
 assert.equal(config.apiKey,'');
 assert.equal(config.model,'');
 assert.equal(config.requiresApiKey,true);
});

test('provider-neutral chat runtime reports exhausted provider quota without exposing credentials',async()=>{
 const result=await requestMessinhoModelCompletion({
  model:'temporary-model',apiKey:'private-token',baseUrl:'https://provider.invalid/v1',
  messages:[{role:'user',content:'Hallo'}],
  fetchImpl:async()=>({ok:false,status:429,json:async()=>({error:{code:'insufficient_quota',message:'No credits remaining'}})})
 });
 assert.equal(result.status,'provider_error');
 assert.equal(result.http_status,429);
 assert.equal(result.error_code,'insufficient_quota');
 assert.equal(JSON.stringify(result).includes('private-token'),false);
});

test('model runtime supports an explicitly raised token budget for engineering review without changing the default cap',async()=>{
 let captured=null;
 await requestMessinhoModelCompletion({
  model:'engineering-model',apiKey:'test-secret',baseUrl:'https://provider.invalid/v1',
  maxTokens:4500,maxTokensLimit:4500,messages:[{role:'user',content:'review'}],
  fetchImpl:async(_url,options)=>{captured=JSON.parse(options.body);return {ok:true,status:200,json:async()=>({choices:[{message:{content:'ok'}}]})};}
 });
 assert.equal(captured.max_tokens,4500);
});

test('model runtime preserves a bounded Retry-After hint for safe transient retries',async()=>{
 const result=await requestMessinhoModelCompletion({
  model:'engineering-model',apiKey:'test-secret',baseUrl:'https://provider.invalid/v1',
  messages:[{role:'user',content:'review'}],
  fetchImpl:async()=>({ok:false,status:503,headers:{get:name=>name==='retry-after'?'1.5':null},json:async()=>({error:{code:'temporarily_unavailable'}})})
 });
 assert.equal(result.status,'provider_error');
 assert.equal(result.retry_after_ms,1500);
});

test('no provider is selected implicitly when MESSINHO and legacy settings are absent',()=>{
 const config=resolveMessinhoModelConfig({});
 assert.equal(config.baseUrl,'');
 assert.equal(config.apiKey,'');
 assert.equal(config.model,'');
 assert.equal(config.requiresApiKey,true);
});

test('model runtime never defaults a request to the OpenAI endpoint',async()=>{
 const result=await requestMessinhoModelCompletion({
  model:'test-model',
  messages:[{role:'user',content:'Hallo'}],
  fetchImpl:async()=>{throw new Error('fetch must not be called without an explicit endpoint');}
 });
 assert.equal(result.status,'unavailable');
 assert.equal(result.error_code,'model_endpoint_unavailable');
});

test('model readiness requires a reachable endpoint and the exact configured served model',async()=>{
 let url=null,method=null,auth=null;
 const result=await checkMessinhoModelReadiness({
  model:'messinho-local-8b',apiKey:'private-key',baseUrl:'https://inference.example/v1',
  fetchImpl:async(endpoint,options)=>{
   url=endpoint;method=options.method;auth=options.headers.Authorization;
   return {ok:true,status:200,json:async()=>({data:[{id:'messinho-local-8b'},{id:'embedding-model'}]})};
  }
 });
 assert.equal(url,'https://inference.example/v1/models');
 assert.equal(method,'GET');
 assert.equal(auth,'Bearer private-key');
 assert.equal(result.status,'ready');
 assert.equal(result.ready,true);
 assert.equal(result.model,'messinho-local-8b');
 assert.equal(JSON.stringify(result).includes('private-key'),false);
});

test('model readiness rejects a healthy endpoint that serves the wrong model',async()=>{
 const result=await checkMessinhoModelReadiness({
  model:'messinho-expected',apiKey:'private-key',baseUrl:'https://inference.example/v1',
  fetchImpl:async()=>({ok:true,status:200,json:async()=>({data:[{id:'different-model'}]})})
 });
 assert.equal(result.status,'model_mismatch');
 assert.equal(result.ready,false);
 assert.equal(result.error_code,'configured_model_not_loaded');
 assert.deepEqual(result.available_models,['different-model']);
});

test('model readiness reports missing endpoint and API key without making a request',async()=>{
 let called=false;
 const missing=await checkMessinhoModelReadiness({model:'local',fetchImpl:async()=>{called=true;}});
 assert.equal(missing.status,'unavailable');
 assert.equal(missing.error_code,'model_endpoint_unavailable');
 const noKey=await checkMessinhoModelReadiness({
  model:'remote',baseUrl:'https://inference.example/v1',
  fetchImpl:async()=>{called=true;}
 });
 assert.equal(noKey.error_code,'model_api_key_missing');
 assert.equal(called,false);
});

test('model readiness rejects insecure remote HTTP before sending credentials',async()=>{
 let called=false;
 const result=await checkMessinhoModelReadiness({
  model:'remote',apiKey:'private-key',baseUrl:'http://inference.example/v1',
  fetchImpl:async()=>{called=true;}
 });
 assert.equal(result.error_code,'model_transport_must_use_https');
 assert.equal(called,false);
});

test('model completion normalizes trailing slashes and rejects insecure remote HTTP',async()=>{
 let url=null;
 const accepted=await requestMessinhoModelCompletion({
  model:'test-model',apiKey:'private-key',baseUrl:'https://provider.example/v1/',
  messages:[{role:'user',content:'hi'}],
  fetchImpl:async(endpoint)=>{url=endpoint;return {ok:true,status:200,json:async()=>({choices:[{message:{content:'ok'}}]})};}
 });
 assert.equal(url,'https://provider.example/v1/chat/completions');
 assert.equal(accepted.status,'completed');
 const rejected=await requestMessinhoModelCompletion({
  model:'test-model',apiKey:'private-key',baseUrl:'http://provider.example/v1',
  messages:[{role:'user',content:'hi'}],fetchImpl:async()=>{throw new Error('must not fetch');}
 });
 assert.equal(rejected.error_code,'model_transport_must_use_https');
});

test('model readiness handles timeouts without leaking endpoint credentials',async()=>{
 const result=await checkMessinhoModelReadiness({
  model:'remote',apiKey:'private-key',baseUrl:'https://inference.example/v1',
  fetchImpl:async()=>{const error=new Error('timeout');error.name='TimeoutError';throw error;}
 });
 assert.equal(result.status,'error');
 assert.equal(result.error_code,'model_readiness_timeout');
 assert.equal(JSON.stringify(result).includes('private-key'),false);
});


test('model runtime drops oldest conversation history while preserving system rules and the latest user request',async()=>{
 let captured=null;
 const result=await requestMessinhoModelCompletion({
  model:'context-model',apiKey:'test-secret',baseUrl:'https://provider.example/v1',
  contextWindowTokens:512,maxTokens:64,maxTokensLimit:64,
  messages:[
   {role:'system',content:'Keep these system rules.'},
   {role:'user',content:'old question '.repeat(400)},
   {role:'assistant',content:'old answer '.repeat(400)},
   {role:'user',content:'What is the current question?'}
  ],
  fetchImpl:async(_url,options)=>{
   captured=JSON.parse(options.body);
   return {ok:true,status:200,json:async()=>({choices:[{message:{content:'Answer.'}}]})};
  }
 });
 assert.equal(result.status,'completed');
 assert.deepEqual(captured.messages.map(item=>item.role),['system','user']);
 assert.equal(captured.messages[0].content,'Keep these system rules.');
 assert.equal(captured.messages[1].content,'What is the current question?');
 assert.equal(result.context.dropped_messages,2);
 assert.ok(result.context.estimated_input_tokens<=result.context.input_budget_tokens);
});

test('model runtime refuses oversized protected system and latest-user content without silently truncating it',async()=>{
 let called=false;
 const result=await requestMessinhoModelCompletion({
  model:'context-model',apiKey:'test-secret',baseUrl:'https://provider.example/v1',
  contextWindowTokens:512,maxTokens:64,maxTokensLimit:64,
  messages:[
   {role:'system',content:'System rule '.repeat(1200)},
   {role:'user',content:'Latest request '.repeat(1200)}
  ],
  fetchImpl:async()=>{called=true;throw new Error('must not send oversized request');}
 });
 assert.equal(result.status,'unavailable');
 assert.equal(result.error_code,'context_window_exceeded');
 assert.equal(called,false);
 assert.ok(result.context.estimated_input_tokens>result.context.input_budget_tokens);
});


test('OpenAI-hosted endpoints are rejected even when supplied through MESSINHO settings',async()=>{
 const config=resolveMessinhoModelConfig({
  MESSINHO_MODEL_BASE_URL:'https://api.openai.com/v1',
  MESSINHO_MODEL_API_KEY:'must-not-be-used',
  MESSINHO_MODEL_NAME:'external-model'
 });
 assert.equal(config.baseUrl,'');
 assert.equal(config.providerBlocked,true);
 let called=false;
 const result=await requestMessinhoModelCompletion({
  baseUrl:'https://api.openai.com/v1',apiKey:'must-not-be-used',model:'external-model',
  messages:[{role:'user',content:'Hallo'}],fetchImpl:async()=>{called=true;}
 });
 assert.equal(result.status,'unavailable');
 assert.equal(result.error_code,'model_transport_must_use_https');
 assert.equal(called,false);
});
