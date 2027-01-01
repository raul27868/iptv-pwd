// POC Xtream real: metadatos solamente, sin proxy multimedia ni almacenamiento de credenciales.
// El endpoint HTTP Xtream está fijado en un secreto de Worker, nunca lo indica el cliente.
import {AccessVerificationError,accessConfigured,verifyAccess} from "./xtream-poc-access.mjs";
import {activeWindow,quotaId,WEEK_MODE} from "./xtream-poc-quota.mjs";
export {PocQuota} from "./xtream-poc-quota.mjs";
const LIMIT=16*1024*1024;
const REQUEST_LIMIT=4096;
const ALLOWED_FIELDS=new Set(["op","kind","categoryId","id","username","password","accessKey"]);
const ID=/^\d{1,15}$/;
const OPS={
  categories:{tv:"get_live_categories",vod:"get_vod_categories",series:"get_series_categories"},
  items:{tv:"get_live_streams",vod:"get_vod_streams",series:"get_series"},
  details:{vod:"get_vod_info",series:"get_series_info"},
  epg:{tv:"get_short_epg"}
};
const headers={"content-type":"application/json; charset=utf-8","cache-control":"no-store","referrer-policy":"no-referrer","x-content-type-options":"nosniff"};
const answer=(code,payload)=>new Response(JSON.stringify(payload),{status:code,headers});
const error=(code,name)=>answer(code,{error:name});
const text=(x)=>typeof x==="string"?x.slice(0,200):"";
const ident=(x)=>{const s=typeof x==="number"&&Number.isSafeInteger(x)?String(x):x;return typeof s==="string"&&ID.test(s)?s:null};
function safeOrigin(input){
  if(typeof input!=="string"||input.length>300)return null;
  let u;
  try{u=new URL(input)}catch{return null}
  if(u.protocol!=="http:"||u.pathname!=="/"||u.search||u.hash||u.username||u.password)return null;
  const h=u.hostname.toLowerCase();
  // Only an operator-configured public DNS name (or public IPv4 literal), no alternate URL.
  if(!h.includes(".")||h.endsWith(".")||h.endsWith(".local")||h.endsWith(".internal")||h.endsWith(".localhost")||h.includes(":"))return null;
  if(/^\d+\.\d+\.\d+\.\d+$/.test(h)){
    const [a,b,c]=h.split(".").map(Number);
    if(a===0||a===10||a===127||a>=224||a===169&&b===254||a===172&&b>=16&&b<=31||
       a===192&&(b===168||b===0||b===88&&c===99)||a===100&&b>=64&&b<=127||
       a===198&&(b===18||b===19||b===51&&c===100)||a===203&&b===0&&c===113)return null;
  }else if(!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(h))return null;
  return u.origin;
}
async function authorize(request,env,verify){
  const host=env.POC_HOSTNAME;
  if(typeof host!=="string"||!/^iptv-xtream-v061-poc\.[a-z0-9-]+\.workers\.dev$/.test(host)||!accessConfigured(env))return error(503,"access_not_configured");
  const u=new URL(request.url);
  if(u.protocol!=="https:"||u.host!==host)return error(403,"host_forbidden");
  try{
    if(!await verify(request,env))return error(403,"access_forbidden");
  }catch(e){
    if(e instanceof AccessVerificationError)return answer(503,{error:e.code,...(e.upstreamStatus!==undefined?{upstream_status:e.upstreamStatus}:{})});
    return error(503,"access_unavailable");
  }
  return null;
}
async function reserve(env,window){
  try{
    const ns=env.POC_QUOTA;
    const response=await ns.get(ns.idFromName(quotaId(window))).fetch("https://quota.internal/reserve",{method:"POST"});
    if(response.status===204)return null;
    if(response.status===429)return error(429,"quota_exhausted_or_rate_limited");
  }catch{}
  return error(503,"quota_unavailable");
}
function extension(value,fallback){
  const ext=typeof value==="string"?value.toLowerCase().replace(/^\./,""):"";
  return ["ts","m3u8","mp4","mkv","avi"].includes(ext)?ext:fallback;
}
function scrub(op,kind,value,categoryId){
  if(op==="login"){
    const info=value?.user_info;
    if(!info||typeof info!=="object"||Array.isArray(info)||![0,1,"0","1"].includes(info.auth))throw Error("schema");
    // Match the existing Linux Mint diagnostic; do not return user_info or server_info.
    return {authenticated:info.auth===1||info.auth==="1"};
  }
  if(op==="categories"){
    if(!Array.isArray(value))throw Error("schema");
    return value.slice(0,5000).map(v=>({id:ident(v?.category_id),name:text(v?.category_name)||"Sin nombre",kind})).filter(v=>v.id);
  }
  if(op==="items"){
    if(!Array.isArray(value))throw Error("schema");
    if(value.length>100000)throw Error("size");
    return value.map(v=>({
      id:ident(kind==="series"?v?.series_id:v?.stream_id),
      categoryId:ident(v?.category_id),
      title:text(v?.name||v?.title)||"Sin título",
      kind,
      ...(kind==="tv"?{added:text(v?.added),epgChannelId:text(v?.epg_channel_id),
        ...(Number.isSafeInteger(v?.num)&&v.num>=0?{num:v.num}:{})}:{}),
      ...(kind==="vod"?{containerExtension:extension(v?.container_extension,"mp4")}:{})
    })).filter(v=>v.id&&v.categoryId===categoryId);
  }
  if(op==="details"){
    if(!value||typeof value!=="object"||Array.isArray(value))throw Error("schema");
    const info=value.info&&typeof value.info==="object"?value.info:{};
    const details={kind,title:text(info.name||info.title),plot:text(info.plot),genre:text(info.genre),released:text(info.releaseDate||info.releasedate),seasons:[]};
    if(kind==="series"){
      const episodes=value.episodes&&typeof value.episodes==="object"?value.episodes:{};
      details.seasons=Object.entries(episodes).slice(0,100).filter(([key,rows])=>/^\d{1,3}$/.test(key)&&Array.isArray(rows)).map(([key,rows])=>({
        number:Number(key),episodes:rows.slice(0,2000).map(e=>({id:ident(e?.id),number:Number(e?.episode_num)||0,title:text(e?.title)||"Episodio",containerExtension:extension(e?.container_extension,"mp4")})).filter(e=>e.id)
      }));
    }
    return details;
  }
  if(op==="epg"){
    const rows=value?.epg_listings;
    if(!Array.isArray(rows))return [];
    return rows.slice(0,100).map(e=>({title:text(e?.title),start:text(e?.start),end:text(e?.end)}));
  }
  throw Error("action");
}
async function readLimited(response,limit=LIMIT){
  const reader=response.body?.getReader();
  if(!reader)throw Error("empty");
  const parts=[];let total=0;
  try{
    while(true){
      const {value,done}=await reader.read();
      if(done)break;
      total+=value.byteLength;if(total>limit)throw Error("size");
      parts.push(value);
    }
  }finally{try{await reader.cancel()}catch{}}
  const out=new Uint8Array(total);let offset=0;
  for(const p of parts){out.set(p,offset);offset+=p.length}
  return JSON.parse(new TextDecoder().decode(out));
}
export function createApi(fetcher=(input,init)=>globalThis.fetch(input,init),verify=verifyAccess){
  return async function api(request,env={}){
    const u=new URL(request.url);
    if(u.pathname!=="/api/xtream")return error(404,"not_found");
    if(request.method!=="POST")return error(405,"method_not_allowed");
    if(u.search)return error(400,"invalid_parameters");
    const denied=await authorize(request,env,verify);
    if(denied)return denied;
    if(request.headers.get("origin")!==u.origin)return error(403,"origin_forbidden");
    const window=activeWindow(env);
    if(!window)return error(503,"poc_disabled_or_expired");
    if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type")||""))return error(415,"json_required");
    if(Number(request.headers.get("content-length"))>REQUEST_LIMIT)return error(413,"request_too_large");
    let body;
    try{body=await readLimited(request,REQUEST_LIMIT)}catch(e){return e?.message==="size"?error(413,"request_too_large"):error(400,"invalid_json")}
    if(!body||typeof body!=="object"||Array.isArray(body))return error(400,"invalid_json");
    if(Object.keys(body).some(k=>!ALLOWED_FIELDS.has(k)))return error(400,"invalid_parameters");
    if(typeof env.POC_ACCESS_KEY!=="string"||env.POC_ACCESS_KEY.length<32||env.POC_ACCESS_KEY.length>256)return error(503,"access_not_configured");
    // Comparación digest constante; no registrar el access key.
    if(typeof body.accessKey!=="string"||body.accessKey.length>256)return error(401,"unauthorized");
    const enc=new TextEncoder();
    const [a,b]=await Promise.all([
      crypto.subtle.digest("SHA-256",enc.encode(body.accessKey)),
      crypto.subtle.digest("SHA-256",enc.encode(env.POC_ACCESS_KEY))
    ]);
    const x=new Uint8Array(a),y=new Uint8Array(b);let mismatch=0;
    for(let i=0;i<x.length;i++)mismatch|=x[i]^y[i];
    if(mismatch!==0)return error(401,"unauthorized");
    const kind=body.kind,op=body.op;
    if(op==="login"){
      if(kind!==undefined||body.id!==undefined||body.categoryId!==undefined)return error(400,"invalid_parameters");
    }else if(typeof op!=="string"||typeof kind!=="string"||!Object.hasOwn(OPS,op)||!Object.hasOwn(OPS[op],kind))return error(400,"invalid_action");
    if(typeof body.username!=="string"||typeof body.password!=="string"||!body.username||!body.password||body.username.length>128||body.password.length>128)return error(400,"invalid_credentials");
    if(op==="items"&&!ident(body.categoryId))return error(400,"invalid_category");
    if(op==="details"&&!ident(body.id))return error(400,"invalid_id");
    if(op==="epg"&&!ident(body.id))return error(400,"invalid_id");
    const base=safeOrigin(env.XTREAM_ORIGIN);
    if(!base)return error(503,"server_not_configured");
    const params=new URLSearchParams({username:body.username,password:body.password});
    if(op!=="login")params.set("action",OPS[op][kind]);
    if(op==="items")params.set("category_id",body.categoryId);
    if(op==="details")params.set(kind==="series"?"series_id":"vod_id",body.id);
    if(op==="epg")params.set("stream_id",body.id);
    const target=base+"/player_api.php?"+params.toString();
    const blocked=await reserve(env,window);
    if(blocked)return blocked;
    // Do not dispatch after the window, even if a reservation was slow.
    const remaining=window.end-Date.now();
    if(remaining<=0)return error(503,"poc_disabled_or_expired");
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),Math.min(25000,remaining));
    try{
      const response=await fetcher(target,{method:"GET",redirect:"manual",signal:controller.signal,headers:{accept:"application/json"},cf:{cacheTtl:0}});
      if(response.status>=300&&response.status<400){try{await response.body?.cancel()}catch{};return error(502,"provider_redirect")}
      if(!response.ok){try{await response.body?.cancel()}catch{};return op==="login"&&response.status===401?error(401,"provider_auth_failed"):error(502,"provider_http_error")}
      const data=await readLimited(response);
      const clean=scrub(op,kind,data,body.categoryId);
      if(op==="login"&&!clean.authenticated)return error(401,"provider_auth_failed");
      // Private HTTPS login response: only the operator-fixed origin, never an upstream URL
      // or credentials. Android builds the selected stream URI in memory for local VLC.
      if(op==="login"&&window.mode===WEEK_MODE){clean.playbackOrigin=base;clean.expiresAt=window.end;}
      const payload=JSON.stringify({data:clean,source:"real"});
      if(payload.length>LIMIT)return error(502,"result_too_large");
      return new Response(payload,{status:200,headers});
    }catch{return error(controller.signal.aborted?504:502,controller.signal.aborted?"provider_timeout":"provider_unavailable")}
    finally{clearTimeout(timeout)}
  }
}
const api=createApi();
export default {
  async fetch(request,env){
    const url=new URL(request.url);
    if(url.pathname.startsWith("/api/"))return api(request,env);
    const denied=await authorize(request,env,verifyAccess);
    if(denied)return denied;
    return env.ASSETS.fetch(request);
  }
};
