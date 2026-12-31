// POC Xtream real: metadatos solamente, sin proxy multimedia ni almacenamiento de credenciales.
// El endpoint HTTP Xtream está fijado en un secreto de Worker, nunca lo indica el cliente.
const LIMIT=16*1024*1024;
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
  if(!h||h==="localhost"||h.endsWith(".local")||h.endsWith(".internal")||h.startsWith("127.")||h.startsWith("10.")||h.startsWith("192.168.")||h.startsWith("169.254.")||h==="0.0.0.0"||h==="[::1]"||/^172\.(1[6-9]|2\d|3[01])\./.test(h))return null;
  return u.origin;
}
function scrub(op,kind,value){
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
      ...(kind==="tv"?{added:text(v?.added),epgChannelId:text(v?.epg_channel_id)}:{})
    })).filter(v=>v.id);
  }
  if(op==="details"){
    if(!value||typeof value!=="object"||Array.isArray(value))throw Error("schema");
    const info=value.info&&typeof value.info==="object"?value.info:{};
    const details={kind,title:text(info.name||info.title),plot:text(info.plot),genre:text(info.genre),released:text(info.releaseDate||info.releasedate),seasons:[]};
    if(kind==="series"){
      const episodes=value.episodes&&typeof value.episodes==="object"?value.episodes:{};
      details.seasons=Object.entries(episodes).slice(0,100).filter(([key,rows])=>/^\d{1,3}$/.test(key)&&Array.isArray(rows)).map(([key,rows])=>({
        number:Number(key),episodes:rows.slice(0,2000).map(e=>({id:ident(e?.id),number:Number(e?.episode_num)||0,title:text(e?.title)||"Episodio"})).filter(e=>e.id)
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
async function readLimited(response){
  const reader=response.body?.getReader();
  if(!reader)throw Error("empty");
  const parts=[];let total=0;
  try{
    while(true){
      const {value,done}=await reader.read();
      if(done)break;
      total+=value.byteLength;if(total>LIMIT)throw Error("size");
      parts.push(value);
    }
  }finally{try{await reader.cancel()}catch{}}
  const out=new Uint8Array(total);let offset=0;
  for(const p of parts){out.set(p,offset);offset+=p.length}
  return JSON.parse(new TextDecoder().decode(out));
}
export function createApi(fetcher=fetch){
  return async function api(request,env={}){
    const u=new URL(request.url);
    if(u.pathname!=="/api/xtream")return error(404,"not_found");
    if(request.method!=="POST")return error(405,"method_not_allowed");
    if(u.search)return error(400,"invalid_parameters");
    // Impedir peticiones de otros orígenes cuando Origin está presente.
    const origin=request.headers.get("origin");
    if(origin&&origin!==u.origin)return error(403,"origin_forbidden");
    if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type")||""))return error(415,"json_required");
    if(Number(request.headers.get("content-length"))>4096)return error(413,"request_too_large");
    let body;
    try{const raw=await request.text();if(raw.length>4096)return error(413,"request_too_large");body=JSON.parse(raw)}catch{return error(400,"invalid_json")}
    if(!body||typeof body!=="object"||Array.isArray(body))return error(400,"invalid_json");
    if(env.POC_ENABLED!=="YES")return error(503,"poc_disabled");
    if(typeof env.POC_ACCESS_KEY!=="string"||env.POC_ACCESS_KEY.length<32)return error(503,"access_not_configured");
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
    if(!OPS[op]||!OPS[op][kind])return error(400,"invalid_action");
    if(typeof body.username!=="string"||typeof body.password!=="string"||!body.username||!body.password||body.username.length>128||body.password.length>128)return error(400,"invalid_credentials");
    if(op==="items"&&!ident(body.categoryId))return error(400,"invalid_category");
    if(op==="details"&&!ident(body.id))return error(400,"invalid_id");
    if(op==="epg"&&!ident(body.id))return error(400,"invalid_id");
    const base=safeOrigin(env.XTREAM_ORIGIN);
    if(!base)return error(503,"server_not_configured");
    const params=new URLSearchParams({username:body.username,password:body.password,action:OPS[op][kind]});
    if(op==="items")params.set("category_id",body.categoryId);
    if(op==="details")params.set(kind==="series"?"series_id":"vod_id",body.id);
    if(op==="epg")params.set("stream_id",body.id);
    const target=base+"/player_api.php?"+params.toString();
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),25000);
    try{
      const response=await fetcher(target,{method:"GET",redirect:"manual",signal:controller.signal,headers:{accept:"application/json"},cf:{cacheTtl:0}});
      if(response.status>=300&&response.status<400){try{await response.body?.cancel()}catch{};return error(502,"provider_redirect")}
      if(!response.ok){try{await response.body?.cancel()}catch{};return error(502,"provider_http_error")}
      const data=await readLimited(response);
      const clean=scrub(op,kind,data);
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
    return env.ASSETS.fetch(request);
  }
};
