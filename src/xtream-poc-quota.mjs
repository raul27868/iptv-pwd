// Two fixed, independent campaign IDs; never reset either Durable Object.
export const MAX_ATTEMPTS=100;
export const MAX_PER_MINUTE=10;
export const WINDOW_MS=30*60*1000;
export const WEEK_MS=7*24*60*60*1000;
export const WEEK_MAX_ATTEMPTS=1400;
export const WEEK_MAX_PER_DAY=200;
export const WEEK_MODE="weekly-v1";
const MINUTE_MS=60*1000;
const DAY_MS=24*60*60*1000;
export function quotaId(window){return window.mode===WEEK_MODE?"weekly-experiment-v1":"single-experiment-v1"}
const KEY="admissions-v1";
export function activeWindow(env,now=Date.now()){
  const weekly=env.POC_MODE===WEEK_MODE;
  if(env.POC_MODE!==undefined&&!weekly)return null;
  if((weekly?env.POC_WEEK_ENABLED:env.POC_ENABLED)!=="YES")return null;
  const raw=weekly?env.POC_WEEK_STARTED_AT:env.POC_STARTED_AT;
  const duration=weekly?WEEK_MS:WINDOW_MS;
  if(typeof raw!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(raw))return null;
  const start=Date.parse(raw);
  if(!Number.isFinite(start)||new Date(start).toISOString()!==raw||now<start||now>=start+duration)return null;
  return {start,end:start+duration,...(weekly?{mode:WEEK_MODE}:{})};
}
// All attempts, including failed upstream requests, are charged before dispatch.
// No reset, including across restart, redeploy or changing POC_STARTED_AT after admission.
export function evaluateAdmission(previous,window,now){
  if(!window||now<window.start||now>=window.end)return {status:503};
  const weekly=window.mode===WEEK_MODE;
  const max=weekly?WEEK_MAX_ATTEMPTS:MAX_ATTEMPTS;
  const state=previous===undefined?{start:window.start,times:[],...(weekly?{mode:WEEK_MODE}:{})}:previous;
  if(!state||state.start!==window.start||(weekly?state.mode!==WEEK_MODE:state.mode!==undefined)||!Array.isArray(state.times)||
      state.times.length>max||
      state.times.some((t,i)=>!Number.isSafeInteger(t)||t<window.start||t>now||(i>0&&t<state.times[i-1])))return {status:503};
  if(state.times.length>=max)return {status:429};
  // UTC calendar days; the all-campaign limit also caps a partial eighth UTC day.
  if(weekly&&state.times.filter(t=>Math.floor(t/DAY_MS)===Math.floor(now/DAY_MS)).length>=WEEK_MAX_PER_DAY)return {status:429};
  if(state.times.filter(t=>t>now-MINUTE_MS).length>=MAX_PER_MINUTE)return {status:429};
  return {status:204,state:{start:state.start,times:[...state.times,now],...(weekly?{mode:WEEK_MODE}:{})}};
}
export class PocQuota {
  constructor(ctx,env){this.storage=ctx.storage;this.env=env}
  async fetch(request){
    if(request.method!=="POST"||new URL(request.url).pathname!=="/reserve")return new Response(null,{status:404});
    const now=Date.now();
    const window=activeWindow(this.env,now);
    if(!window)return new Response(null,{status:503});
    // A single atomic read-check-write. Output gates keep the answer behind the commit.
    const status=this.storage.transactionSync(()=>{
      const previous=this.storage.kv.get(KEY);
      const result=evaluateAdmission(previous,window,now);
      if(result.status===204)this.storage.kv.put(KEY,result.state);
      return result.status;
    });
    return new Response(null,{status});
  }
}
