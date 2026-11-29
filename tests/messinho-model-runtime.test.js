import test from 'node:test';
import assert from 'node:assert/strict';
import {requestMessinhoModelCompletion,resolveMessinhoModelConfig,checkMessinhoModelReadiness} from '../backend/messinho-model-runtime.js';

test('legacy hosted configuration is ignored and resolves only to the local MESSINHO runtime',()=>{
 const config=resolveMessinhoModelConfig({
  MESSINHO_MODEL_BASE_URL:'https://external.example/v1',
  MESSINHO_MODEL_API_KEY:'must-not-be-used',
  MESSINHO_MODEL_NAME:'external-model',
  OPENAI_BASE_URL:'https://api.openai.com/v1',
  OPENAI_API_KEY:'legacy-secret',
  OPENAI_MODEL:'gpt-test'
 });
 assert.equal(config.baseUrl,'');
 assert.equal(config.apiKey,'');
 assert.equal(config.model,'messinho-scratch');
 assert.equal(config.mode,'local_scratch_only');
 assert.equal(config.providerBlocked,true);
 assert.equal(config.hosted_config_ignored,true);
 assert.equal(JSON.stringify(config).includes('legacy-secret'),false);
 assert.equal(JSON.stringify(config).includes('must-not-be-used'),false);
});

test('legacy completion transport is hard-disabled and never calls fetch',async()=>{
 let calls=0;
 const result=await requestMessinhoModelCompletion({
  model:'external-model',apiKey:'private-token',baseUrl:'https://external.example/v1',
  messages:[{role:'user',content:'Hallo'}],
  fetchImpl:async()=>{calls++;throw new Error('must never be called');}
 });
 assert.equal(result.status,'unavailable');
 assert.equal(result.error_code,'hosted_model_runtime_disabled');
 assert.equal(result.provider_calls,0);
 assert.equal(calls,0);
 assert.equal(JSON.stringify(result).includes('private-token'),false);
});

test('legacy readiness probe is hard-disabled and never contacts an endpoint',async()=>{
 let calls=0;
 const result=await checkMessinhoModelReadiness({
  model:'external-model',apiKey:'private-token',baseUrl:'https://external.example/v1',
  fetchImpl:async()=>{calls++;throw new Error('must never be called');}
 });
 assert.equal(result.ready,false);
 assert.equal(result.status,'hosted_model_runtime_disabled');
 assert.equal(result.error_code,'hosted_model_runtime_disabled');
 assert.equal(calls,0);
 assert.equal(JSON.stringify(result).includes('private-token'),false);
});

test('no hosted model is selected implicitly when all legacy environment settings are absent',()=>{
 const config=resolveMessinhoModelConfig({});
 assert.equal(config.baseUrl,'');
 assert.equal(config.apiKey,'');
 assert.equal(config.model,'messinho-scratch');
 assert.equal(config.mode,'local_scratch_only');
});
