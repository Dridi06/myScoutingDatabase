/**
 * Legacy compatibility shim for retired hosted-model transports.
 * MESSINHO inference must use messinho-scratch-runtime-bridge.js only.
 * These exports intentionally never perform network requests.
 */
export const MESSINHO_MODEL_RUNTIME_VERSION='2.0.0-local-only';

export function resolveMessinhoModelConfig(_env=process.env){
 return {
  baseUrl:'',
  apiKey:'',
  model:'messinho-scratch',
  contextWindowTokens:2048,
  maxCompletionTokens:256,
  requiresApiKey:false,
  providerBlocked:true,
  mode:'local_scratch_only',
  hosted_config_ignored:true
 };
}

export async function checkMessinhoModelReadiness(){
 return {
  status:'hosted_model_runtime_disabled',
  ready:false,
  error_code:'hosted_model_runtime_disabled',
  local_runtime:'messinho-scratch'
 };
}

export async function requestMessinhoModelCompletion(){
 return {
  status:'unavailable',
  content:null,
  error_code:'hosted_model_runtime_disabled',
  local_runtime:'messinho-scratch',
  provider_calls:0
 };
}
