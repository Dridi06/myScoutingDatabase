/**
 * MESSINHO provider-neutral model runtime.
 * Provider-neutral transport for explicitly configured MESSINHO-owned endpoints.
 * OpenAI environment variables are never read as credentials or fallback configuration.
 */
export const MESSINHO_MODEL_RUNTIME_VERSION='1.2.0';

export function resolveMessinhoModelConfig(env=process.env){
  // OpenAI credentials are deliberately ignored. Only an explicitly configured
  // MESSINHO-owned endpoint may be used; the default conversational path is local.
  const configuredBaseUrl=normalizeBaseUrl(env.MESSINHO_MODEL_BASE_URL||'');
  const providerBlocked=isDisallowedProviderUrl(configuredBaseUrl);
  const baseUrl=providerBlocked?'':configuredBaseUrl;
  const apiKey=String(env.MESSINHO_MODEL_API_KEY||'').trim();
  const model=String(env.MESSINHO_MODEL_NAME||'').trim();
  const contextWindowTokens=boundedInteger(env.MESSINHO_MODEL_CONTEXT_WINDOW,8192,512,262144);
  const maxCompletionTokens=boundedInteger(env.MESSINHO_MODEL_MAX_COMPLETION_TOKENS,2048,1,contextWindowTokens);
  return {baseUrl,apiKey,model,contextWindowTokens,maxCompletionTokens,requiresApiKey:!isLoopbackUrl(baseUrl),providerBlocked};
}

function normalizeBaseUrl(value){
  return String(value||'').trim().replace(/\/+$/u,'');
}

function boundedInteger(value,fallback,min,max){
  const parsed=Number.parseInt(String(value??''),10);
  return Number.isFinite(parsed)?Math.max(min,Math.min(max,parsed)):fallback;
}

function isLoopbackUrl(value){
  try{
    const hostname=new URL(String(value||'')).hostname.toLowerCase();
    return hostname==='localhost'||hostname==='127.0.0.1'||hostname==='::1';
  }catch{return false;}
}


function estimateMessageTokens(message){
  const content=typeof message?.content==='string'?message.content:JSON.stringify(message?.content??'');
  return Math.ceil(Buffer.byteLength(content,'utf8')/2)+8;
}

function fitMessagesToContext(messages,contextWindowTokens,completionTokens){
  if(!Array.isArray(messages))return {ok:false,error_code:'invalid_messages'};
  const window=boundedInteger(contextWindowTokens,8192,512,262144);
  const completionReserve=Math.max(1,Math.min(window-64,Math.floor(Number(completionTokens)||128)));
  const safetyReserve=Math.max(32,Math.ceil(window*0.1));
  const inputBudget=Math.max(0,window-completionReserve-safetyReserve);
  const kept=messages.map(message=>message&&typeof message==='object'?{...message}:message);
  const estimate=()=>kept.reduce((sum,message)=>sum+estimateMessageTokens(message),0);
  let estimated=estimate(),dropped=0;
  while(estimated>inputBudget){
    const latestUser=kept.reduce((found,message,index)=>message?.role==='user'?index:found,-1);
    const removable=kept.findIndex((message,index)=>index!==latestUser&&!['system','developer'].includes(message?.role));
    if(removable<0)return {ok:false,error_code:'context_window_exceeded',context:{window_tokens:window,input_budget_tokens:inputBudget,estimated_input_tokens:estimated,dropped_messages:dropped}};
    kept.splice(removable,1);
    dropped+=1;
    estimated=estimate();
  }
  return {ok:true,messages:kept,context:{window_tokens:window,input_budget_tokens:inputBudget,estimated_input_tokens:estimated,dropped_messages:dropped}};
}

function isDisallowedProviderUrl(value){
  try{
    const host=new URL(String(value||'')).hostname.toLowerCase();
    return host==='openai.com'||host.endsWith('.openai.com')||host==='openai.azure.com'||host.endsWith('.openai.azure.com');
  }catch{return false;}
}

function isAllowedTransport(value){
  try{
    const url=new URL(String(value||''));
    return !isDisallowedProviderUrl(value)&&(url.protocol==='https:'||(url.protocol==='http:'&&isLoopbackUrl(value)));
  }catch{return false;}
}

function endpointFor(baseUrl,suffix='/chat/completions'){
  const base=normalizeBaseUrl(baseUrl);
  if(!base)return null;
  if(base.endsWith(suffix))return base;
  return base+suffix;
}

function extractProviderError(payload,status,headers){
  const error=payload?.error||{};
  const code=typeof error.code==='string'?error.code:
    (typeof error.type==='string'?error.type:'provider_http_'+status);
  const message=typeof error.message==='string'?error.message.slice(0,500):'The model provider rejected the request.';
  const retryAfter=Number(headers?.get?.('retry-after'));
  return {status:'provider_error',http_status:status,error_code:code,error_message:message,
    ...(Number.isFinite(retryAfter)&&retryAfter>0?{retry_after_ms:Math.min(2000,retryAfter*1000)}:{})};
}

function isSchemaModeUnsupported(result){
  if(result.http_status!==400)return false;
  const detail=(result.error_code+' '+result.error_message).toLowerCase();
  return /response_format|json_schema|structured output|unsupported_parameter|not supported|does not support/iu.test(detail);
}

/**
 * Confirms both HTTP readiness and that the configured served model is actually loaded.
 * A reachable base URL alone is not considered model readiness.
 */
export async function checkMessinhoModelReadiness({
  model,apiKey,baseUrl='',fetchImpl=fetch,timeoutMs=5000
}={}){
  const endpoint=endpointFor(baseUrl,'/models');
  if(!endpoint||typeof fetchImpl!=='function')return {status:'unavailable',ready:false,error_code:'model_endpoint_unavailable'};
  if(isDisallowedProviderUrl(baseUrl))return {status:'unavailable',ready:false,error_code:'model_provider_disallowed'};
  if(!isAllowedTransport(baseUrl))return {status:'unavailable',ready:false,error_code:'model_transport_must_use_https'};
  if(!apiKey&&!isLoopbackUrl(baseUrl))return {status:'unavailable',ready:false,error_code:'model_api_key_missing'};
  const expected=String(model||'').trim();
  if(!expected)return {status:'unavailable',ready:false,error_code:'model_name_missing'};
  try{
    const response=await fetchImpl(endpoint,{
      method:'GET',
      signal:AbortSignal.timeout(timeoutMs),
      headers:{Accept:'application/json',...(apiKey?{Authorization:'Bearer '+apiKey}:{})}
    });
    const payload=await response.json().catch(()=>({}));
    if(!response.ok)return {...extractProviderError(payload,response.status,response.headers),ready:false};
    const available=Array.isArray(payload?.data)?payload.data
      .map(item=>typeof item?.id==='string'?item.id:'').filter(Boolean):[];
    if(!available.includes(expected)){
      return {status:'model_mismatch',ready:false,error_code:'configured_model_not_loaded',
        expected_model:expected,available_models:available.slice(0,10)};
    }
    return {status:'ready',ready:true,model:expected,available_models:available.slice(0,10)};
  }catch(error){
    return {status:'error',ready:false,error_code:error?.name==='TimeoutError'?'model_readiness_timeout':'model_readiness_failed'};
  }
}

export async function requestMessinhoModelCompletion({
  messages,model,apiKey,baseUrl='',fetchImpl=fetch,timeoutMs=18000,
  temperature=0.2,responseFormat=null,maxTokens=null,maxTokensLimit=128,contextWindowTokens=8192
}={}){
  const endpoint=endpointFor(baseUrl);
  if(!endpoint||typeof fetchImpl!=='function')return {status:'unavailable',content:null,error_code:'model_endpoint_unavailable'};
  if(isDisallowedProviderUrl(baseUrl))return {status:'unavailable',content:null,error_code:'model_provider_disallowed'};
  if(!isAllowedTransport(baseUrl))return {status:'unavailable',content:null,error_code:'model_transport_must_use_https'};
  if(!apiKey&&!isLoopbackUrl(baseUrl)){
    return {status:'unavailable',content:null,error_code:'model_api_key_missing'};
  }
  const contextWindow=boundedInteger(contextWindowTokens,8192,512,262144);
  const tokenCap=Math.max(1,Math.min(8192,contextWindow-64,Math.floor(Number(maxTokensLimit)||128)));
  const tokenLimit=maxTokens===null||maxTokens===undefined?null:Math.max(1,Math.min(tokenCap,Math.floor(Number(maxTokens)||64)));
  const contextFit=fitMessagesToContext(messages,contextWindow,tokenLimit||128);
  if(!contextFit.ok)return {status:'unavailable',content:null,error_code:contextFit.error_code,context:contextFit.context||null};
  const baseBody={model:String(model||'').trim(),messages:contextFit.messages,temperature,...(tokenLimit===null?{}:{max_tokens:tokenLimit})};
  if(!baseBody.model)return {status:'unavailable',content:null,error_code:'model_name_missing'};
  const perform=async(format)=>{
    try{
      const response=await fetchImpl(endpoint,{
        method:'POST',
        signal:AbortSignal.timeout(timeoutMs),
        headers:{'Content-Type':'application/json',...(apiKey?{Authorization:'Bearer '+apiKey}:{})},
        body:JSON.stringify({...baseBody,...(format?{response_format:format}:{})})
      });
      const payload=typeof response.json==='function'?await response.json().catch(()=>({})):{};
      if(!response.ok)return extractProviderError(payload,response.status,response.headers);
      const content=payload?.choices?.[0]?.message?.content;
      if(typeof content!=='string'||!content.trim())return {status:'invalid_output',content:null,error_code:'empty_model_response'};
      return {status:'completed',content:content.trim(),usage:payload.usage||null,model:payload.model||baseBody.model,context:contextFit.context};
    }catch(error){
      return {status:'error',content:null,error_code:error?.name==='TimeoutError'?'timeout':'provider_request_failed'};
    }
  };
  let result=await perform(responseFormat);
  if(responseFormat?.type==='json_schema'&&isSchemaModeUnsupported(result)){
    result=await perform({type:'json_object'});
    if(result.status==='completed')result.compatibility_mode='json_object_fallback';
  }
  return result;
}
