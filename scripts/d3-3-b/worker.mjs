// D3.3-B: diagnóstico de conectividad anónima. NO se despliega desde wrangler.jsonc.
// No usa Xtream credentials, no lee cuerpos, no sigue redirecciones.
// En cualquier ausencia de configuración o identidad validada, NO hay fetch saliente.
const HEADERS = {'Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8','Referrer-Policy':'no-referrer'}
const MAX_MS=8000
const result=(status, data)=>new Response(JSON.stringify(data),{status,headers:HEADERS})
const reject=(status,code)=>result(status,{error:code})
function safeOrigin(input){
  if(typeof input!=='string'||input.length>300)return null
  let url
  try{url=new URL(input)}catch{return null}
  if(url.protocol!=='http:'||url.username||url.password||url.search||url.hash||url.pathname!=='/player_api.php')return null
  const host=url.hostname.toLowerCase()
  if(!host||host==='localhost'||host.endsWith('.local')||host.endsWith('.internal')||host==='127.0.0.1'||host==='0.0.0.0'||host==='::1'||host==='[::1]'||host.startsWith('10.')||host.startsWith('192.168.')||host.startsWith('169.254.')||host.startsWith('172.16.'))return null
  // La validación no sustituye controles DNS/egress: target solo fijado por operador.
  return url
}
export function createDiagnostic(fetcher=fetch){
  return async function handle(request,env={},ctx={}){
    // Usar solo Cloudflare Access validado por la plataforma; nunca fiarse de headers del cliente.
    if(!ctx.access||typeof ctx.access.getIdentity!=='function')return reject(403,'access_required')
    let identity
    try{identity=await ctx.access.getIdentity()}catch{return reject(403,'access_required')}
    const email=identity?.email
    if(typeof email!=='string'||!email||!env.ALLOWED_EMAIL||email.toLowerCase()!==String(env.ALLOWED_EMAIL).toLowerCase())return reject(403,'forbidden')
    if(!env.ACCESS_AUD||ctx.access.aud!==env.ACCESS_AUD)return reject(403,'forbidden')
    if(request.method!=='GET')return reject(405,'method_not_allowed')
    let url
    try{url=new URL(request.url)}catch{return reject(400,'bad_request')}
    if(url.pathname!=='/run'||url.search)return reject(404,'not_found')
    if(env.ENABLE_REMOTE_DIAGNOSTIC!=='YES')return reject(503,'disabled')
    const destination=safeOrigin(env.TARGET_URL)
    if(!destination)return reject(503,'not_configured')
    // No existe estado global durable: esta versión NO promete at-most-once entre instancias.
    const started=Date.now()
    const ac=new AbortController()
    const timeout=setTimeout(()=>ac.abort(),MAX_MS)
    let upstream
    try{
      upstream=await fetcher(destination.toString(),{
        method:'GET',redirect:'manual',signal:ac.signal,
        headers:{'Accept':'application/json','Accept-Encoding':'identity'},
        cache:'no-store'
      })
      // No leer ni devolver el cuerpo; cancelar cuanto antes.
      try{await upstream.body?.cancel()}catch{ /* no observar cuerpo */ }
      const elapsed=Math.max(0,Date.now()-started)
      if(upstream.status>=300&&upstream.status<400)return result(200,{reachable:true,error_category:'redirect_detected',elapsed_ms:elapsed,authentication_tested:false,catalog_tested:false})
      return result(200,{reachable:true,http_status:upstream.status,elapsed_ms:elapsed,authentication_tested:false,catalog_tested:false})
    }catch{
      return result(200,{reachable:false,error_category:ac.signal.aborted?'timeout':'network_error',elapsed_ms:Math.max(0,Date.now()-started),authentication_tested:false,catalog_tested:false})
    }finally{
      clearTimeout(timeout)
    }
  }
}
export default {fetch:createDiagnostic()}
