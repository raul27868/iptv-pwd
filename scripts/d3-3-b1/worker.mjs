// D3.3-B.1. Worker aislado: cero conexiones salientes, sin credenciales.
// NO reutilizar este módulo como pasarela al proveedor.
const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}
const respond=(status,obj)=>new Response(JSON.stringify(obj),{status,headers})
export async function handleAccessProbe(request,env={},ctx={}){
  // Identidad exclusivamente desde ctx.access verificado por Cloudflare, NO de headers.
  const access=ctx?.access
  if(!access||typeof access.getIdentity!=='function')return respond(403,{error:'access_required'})
  if(!env.ACCESS_AUD||access.aud!==env.ACCESS_AUD)return respond(403,{error:'access_not_configured'})
  let identity
  try{identity=await access.getIdentity()}catch{return respond(403,{error:'access_required'})}
  if(!env.ALLOWED_EMAIL||typeof identity?.email!=='string'||identity.email.toLowerCase()!==String(env.ALLOWED_EMAIL).toLowerCase())return respond(403,{error:'forbidden'})
  if(request.method!=='GET')return respond(405,{error:'method_not_allowed'})
  let url
  try{url=new URL(request.url)}catch{return respond(400,{error:'bad_request'})}
  if(url.pathname!=='/health'||url.search)return respond(404,{error:'not_found'})
  return respond(200,{status:'access_verified',mode:'local_mock',outbound_requests:0,xtream_authentication_tested:false})
}
export default {fetch:handleAccessProbe}
