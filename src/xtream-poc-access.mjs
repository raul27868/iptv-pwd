// Access's Static Assets router does not pass ctx.access to the user Worker.
// Independently verify the signed application JWT; never trust identity headers or cookies.
const utf8=new TextEncoder();
const decoder=new TextDecoder("utf-8",{fatal:true});
const CACHE_MS=5*60*1000;
const JWKS_LIMIT=256*1024;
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
export function createAccessVerifier(fetcher=fetch,clock=Date.now){
  let cache=null;
  async function keys(issuer){
    if(cache?.issuer===issuer&&clock()<cache.expires)return cache.keys;
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),5000);
    try{
      const response=await fetcher(issuer+"/cdn-cgi/access/certs",{redirect:"error",signal:controller.signal,headers:{accept:"application/json"}});
      const result=await readKeys(response);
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
    const candidates=(await keys(issuer)).filter(k=>k?.kid===header.kid&&k.kty==="RSA"&&(!k.alg||k.alg==="RS256")&&(!k.use||k.use==="sig"));
    if(candidates.length!==1)return false;
    const key=await crypto.subtle.importKey("jwk",{kty:"RSA",n:candidates[0].n,e:candidates[0].e},{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
    const valid=await crypto.subtle.verify("RSASSA-PKCS1-v1_5",key,signature,utf8.encode(parts[0]+"."+parts[1]));
    return valid&&claims.exp>Math.floor(clock()/1000);
  };
}
export const verifyAccess=createAccessVerifier();
