// Access's Static Assets router does not pass ctx.access to the user Worker.
// Independently verify the signed application JWT; never trust identity headers or cookies.
const utf8=new TextEncoder();
const decoder=new TextDecoder("utf-8",{fatal:true});
const CACHE_MS=5*60*1000;
const JWKS_LIMIT=256*1024;
const PIN_MS=2*60*60*1000;
const WEEK_PIN_MS=7*24*60*60*1000;
// Only enumerated failure stages reach the client, never raw exception text or JWTs.
export class AccessVerificationError extends Error{
  constructor(code,status){
    super(code);this.code=code;
    if(Number.isInteger(status)&&status>=100&&status<=599)this.upstreamStatus=status;
  }
}
const runtimeFetch=(input,init)=>globalThis.fetch(input,init);
function base64url(s){
  if(typeof s!=="string"||!s||!/^[A-Za-z0-9_-]+$/.test(s)||s.length%4===1)throw Error("encoding");
  return Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(s.length/4)*4,"=")),c=>c.charCodeAt(0));
}
function object(s){const o=JSON.parse(decoder.decode(base64url(s)));if(!o||typeof o!=="object"||Array.isArray(o))throw Error("jwt");return o}
export function accessConfigured(env){
  return typeof env.POC_ACCESS_TEAM==="string"&&/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(env.POC_ACCESS_TEAM)&&
    typeof env.POC_ACCESS_AUD==="string"&&env.POC_ACCESS_AUD.length>0&&env.POC_ACCESS_AUD.length<=256&&
    typeof env.POC_ACCESS_EMAIL==="string"&&env.POC_ACCESS_EMAIL.length>0&&env.POC_ACCESS_EMAIL.length<=254;
}
async function readKeys(response){
  if(!response.ok||Number(response.headers.get("content-length"))>JWKS_LIMIT)throw Error("keys");
  const reader=response.body?.getReader();
  if(!reader)throw Error("keys");
  const chunks=[];let total=0;
  try{
    while(true){
      const {value,done}=await reader.read();
      if(done)break;
      total+=value.byteLength;if(total>JWKS_LIMIT)throw Error("keys");
      chunks.push(value);
    }
  }finally{try{await reader.cancel()}catch{}}
  const out=new Uint8Array(total);let at=0;
  for(const chunk of chunks){out.set(chunk,at);at+=chunk.byteLength}
  const parsed=JSON.parse(decoder.decode(out));
  if(!Array.isArray(parsed.keys)||!parsed.keys.length||parsed.keys.length>32)throw Error("keys");
  return parsed.keys;
}
// Optional operator-provided snapshot from the same verified HTTPS team endpoint.
// Short-lived and fail-closed; never use keys supplied by a request or JWT.
function pinnedKeys(value,issuer,now,maxAge=PIN_MS){
  if(typeof value!=="string"||utf8.encode(value).byteLength>5120)throw new AccessVerificationError("access_keys_invalid");
  let bundle;
  try{bundle=JSON.parse(value)}catch{throw new AccessVerificationError("access_keys_invalid")}
  if(!bundle||bundle.issuer!==issuer||!Number.isSafeInteger(bundle.fetched_at)||
     !Array.isArray(bundle.keys)||!bundle.keys.length||bundle.keys.length>32||
     !bundle.keys.every(k=>k&&typeof k.kid==="string"&&k.kid.length>0&&k.kid.length<=256&&k.kty==="RSA"&&
       (!k.alg||k.alg==="RS256")&&(!k.use||k.use==="sig")&&typeof k.n==="string"&&typeof k.e==="string")||
     new Set(bundle.keys.map(k=>k.kid)).size!==bundle.keys.length)throw new AccessVerificationError("access_keys_invalid");
  if(bundle.fetched_at>now||now-bundle.fetched_at>=maxAge)throw new AccessVerificationError("access_keys_snapshot_expired");
  return bundle;
}
export function createAccessVerifier(fetcher=runtimeFetch,clock=()=>Date.now()){
  let cache=null;
  async function keys(issuer){
    if(cache?.issuer===issuer&&clock()<cache.expires)return cache.keys;
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),5000);
    try{
      let response;
      try{response=await fetcher(issuer+"/cdn-cgi/access/certs",{redirect:"error",signal:controller.signal,headers:{accept:"application/json"}})}
      catch{throw new AccessVerificationError(controller.signal.aborted?"access_keys_timeout":"access_keys_fetch_error")}
      if(!response.ok)throw new AccessVerificationError("access_keys_http_error",response.status);
      let result;
      try{result=await readKeys(response)}
      catch{throw new AccessVerificationError(controller.signal.aborted?"access_keys_timeout":"access_keys_invalid")}

      cache={issuer,expires:clock()+CACHE_MS,keys:result};
      return result;
    }finally{clearTimeout(timeout)}
  }
  return async function verify(request,env){
    if(!accessConfigured(env))return false;
    const token=request.headers.get("cf-access-jwt-assertion");
    if(!token||token.length>16384)return false;
    const parts=token.split(".");
    if(parts.length!==3)return false;
    let header,claims,signature;
    try{header=object(parts[0]);claims=object(parts[1]);signature=base64url(parts[2])}catch{return false}
    const issuer="https://"+env.POC_ACCESS_TEAM+".cloudflareaccess.com";
    const now=Math.floor(clock()/1000);
    if(header.alg!=="RS256"||typeof header.kid!=="string"||!header.kid||header.kid.length>256||header.crit!==undefined||
      claims.type!=="app"||claims.iss!==issuer||!Array.isArray(claims.aud)||!claims.aud.includes(env.POC_ACCESS_AUD)||
      !Number.isSafeInteger(claims.exp)||claims.exp<=now||!Number.isSafeInteger(claims.iat)||claims.iat>now||
      (claims.nbf!==undefined&&(!Number.isSafeInteger(claims.nbf)||claims.nbf>now))||
      typeof claims.email!=="string"||claims.email.toLowerCase()!==env.POC_ACCESS_EMAIL.toLowerCase())return false;
    const weekly=env.POC_MODE==="weekly-v1";
    const snapshotValue=weekly?env.POC_WEEK_ACCESS_JWKS:env.POC_ACCESS_JWKS;
    const maxAge=weekly?WEEK_PIN_MS:PIN_MS;
    let snapshot=snapshotValue===undefined?null:pinnedKeys(snapshotValue,issuer,clock(),maxAge);
    const matching=available=>available.filter(k=>k?.kid===header.kid&&k.kty==="RSA"&&(!k.alg||k.alg==="RS256")&&(!k.use||k.use==="sig"));
    let candidates=matching(snapshot?snapshot.keys:await keys(issuer));
    // Rotation: when the weekly trusted snapshot lacks the kid, try the fixed HTTPS
    // issuer endpoint. Never accept a key from the token or request.
    if(weekly&&snapshot&&candidates.length===0){
      candidates=matching(await keys(issuer));
      snapshot=null;
    }
    if(candidates.length!==1)return false;
    let key;
    try{
      // Supply explicit Web Crypto JWK metadata as well as RSA public parameters.
      if(typeof candidates[0].n!=="string"||typeof candidates[0].e!=="string"||!base64url(candidates[0].n).length||!base64url(candidates[0].e).length)throw Error("key");
      key=await crypto.subtle.importKey("jwk",{kty:"RSA",n:candidates[0].n,e:candidates[0].e,alg:"RS256",key_ops:["verify"],ext:false},{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
      if(key.algorithm.modulusLength<2048)throw Error("key");
    }catch{throw new AccessVerificationError("access_key_import_error")}
    let valid;
    try{valid=await crypto.subtle.verify("RSASSA-PKCS1-v1_5",key,signature,utf8.encode(parts[0]+"."+parts[1]))}
    catch{throw new AccessVerificationError("access_signature_error")}
    return valid&&claims.exp>Math.floor(clock()/1000)&&
      (!snapshot||(clock()>=snapshot.fetched_at&&clock()-snapshot.fetched_at<maxAge));
  };
}
export const verifyAccess=createAccessVerifier();
