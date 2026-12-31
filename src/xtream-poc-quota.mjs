// One persistent, globally named SQLite-backed Durable Object for this single experiment.
export const MAX_ATTEMPTS=100;
export const MAX_PER_MINUTE=10;
export const WINDOW_MS=30*60*1000;
const MINUTE_MS=60*1000;
const KEY="admissions-v1";
export function activeWindow(env,now=Date.now()){
  if(env.POC_ENABLED!=="YES")return null;
  const raw=env.POC_STARTED_AT;
  if(typeof raw!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(raw))return null;
  const start=Date.parse(raw);
  if(!Number.isFinite(start)||new Date(start).toISOString()!==raw||now<start||now>=start+WINDOW_MS)return null;
  return {start,end:start+WINDOW_MS};
}
// All attempts, including failed upstream requests, are charged before dispatch.
// No reset, including across restart, redeploy or changing POC_STARTED_AT after admission.
export function evaluateAdmission(previous,window,now){
  if(!window||now<window.start||now>=window.end)return {status:503};
  const state=previous===undefined?{start:window.start,times:[]}:previous;
  if(!state||state.start!==window.start||!Array.isArray(state.times)||
      state.times.length>MAX_ATTEMPTS||
      state.times.some((t,i)=>!Number.isSafeInteger(t)||t<window.start||t>now||(i>0&&t<state.times[i-1])))return {status:503};
  if(state.times.length>=MAX_ATTEMPTS)return {status:429};
  if(state.times.filter(t=>t>now-MINUTE_MS).length>=MAX_PER_MINUTE)return {status:429};
  return {status:204,state:{start:state.start,times:[...state.times,now]}};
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
