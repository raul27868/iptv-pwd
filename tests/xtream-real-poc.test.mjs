import test from 'node:test'
import assert from 'node:assert/strict'
import worker,{createApi as createWorkerApi} from '../src/xtream-poc-worker.mjs'
import {createAccessVerifier} from '../src/xtream-poc-access.mjs'
import {activeWindow,evaluateAdmission,PocQuota,MAX_ATTEMPTS,WINDOW_MS} from '../src/xtream-poc-quota.mjs'
import {encryptLocal,decryptLocal} from '../src/xtream-real.ts'
const HOST='iptv-xtream-v061-poc.test-account.workers.dev'
const ORIGIN='https://'+HOST
const start=new Date(Date.now()-10000).toISOString()
const env={POC_ENABLED:'YES',POC_STARTED_AT:start,POC_HOSTNAME:HOST,POC_ACCESS_TEAM:'fixture-team',POC_ACCESS_AUD:'fixture-aud',POC_ACCESS_EMAIL:'fixture@example.org',POC_ACCESS_KEY:'a'.repeat(40),XTREAM_ORIGIN:'http://provider.example.org',POC_QUOTA:{idFromName:name=>name,get:()=>({fetch:async()=>new Response(null,{status:204})})}}
const createApi=fetcher=>createWorkerApi(fetcher,async()=>true) // explicit synthetic gate for legacy catalog tests
const request=(body,method='POST',origin=ORIGIN)=>new Request(ORIGIN+'/api/xtream',{
 method,headers:{'content-type':'application/json','origin':origin},
 body:method==='POST'?JSON.stringify(body):undefined
})
const login={username:'test-user',password:'test-password',accessKey:'a'.repeat(40)}
test('POC API: disabled devuelve 503 sin fetch',async()=>{
 let count=0;const api=createApi(async()=>{count++;throw Error('network')})
 const r=await api(request({op:'categories',kind:'tv',...login}),{...env,POC_ENABLED:'NO'})
 assert.equal(r.status,503);assert.equal(count,0)
})
test('POC API: accessKey inválida sin fetch',async()=>{
 let count=0;const api=createApi(async()=>{count++;throw Error('network')})
 const r=await api(request({op:'categories',kind:'tv',...login,accessKey:'wrong'}),env)
 assert.equal(r.status,401);assert.equal(count,0)
})
test('POC API: no permite host arbitrario, acción libre ni origen cruzado',async()=>{
 let count=0;const api=createApi(async()=>{count++;throw Error('network')})
 assert.equal((await api(request({op:'categories',kind:'tv',host:'http://internal',...login}),env)).status,400)
 assert.equal((await api(request({op:'fetch',kind:'tv',...login}),env)).status,400)
 assert.equal((await api(request({op:'categories',kind:'tv',...login},'POST','https://evil.example.org'),env)).status,403)
 assert.equal(count,0)
})
test('POC API: categorías normalizadas sin secretos',async()=>{
 let url=''
 const api=createApi(async(u)=>{url=u;return new Response(JSON.stringify([{category_id:'226',category_name:'Deportes'},{category_id:'330',category_name:'Otros eventos'}]),{status:200})})
 const response=await api(request({op:'categories',kind:'tv',...login}),env)
 const payload=await response.json()
 assert.equal(response.status,200);assert.deepEqual(payload.data.map(x=>x.id),['226','330'])
 assert.equal(payload.data[0].name,'Deportes')
 assert.equal(JSON.stringify(payload).includes(login.password),false)
 assert.ok(url.includes('password=test-password'))
})
test('POC API: devuelve solo campos permitidos en canales y mantiene categoría',async()=>{
 const api=createApi(async()=>new Response(JSON.stringify([{stream_id:991,category_id:'226',name:'Canal test',stream_url:'http://private/secret',password:'hidden'}])))
 const response=await api(request({op:'items',kind:'tv',categoryId:'226',...login}),env)
 assert.equal(response.status,200)
 const body=await response.text();const data=JSON.parse(body).data
 assert.equal(data[0].id,'991');assert.equal(data[0].categoryId,'226')
 assert.equal(body.includes('stream_url'),false);assert.equal(body.includes('hidden'),false)
})
test('POC API: detalles de series y episodios',async()=>{
 const api=createApi(async()=>new Response(JSON.stringify({info:{name:'Serie',plot:'Descripción'},episodes:{'1':[{id:'999',episode_num:1,title:'Inicio',direct_source:'http://private'}]}})))
 const response=await api(request({op:'details',kind:'series',id:'100',...login}),env)
 const body=await response.text()
 assert.equal(response.status,200)
 assert.equal(JSON.parse(body).data.seasons[0].episodes[0].title,'Inicio')
 assert.equal(body.includes('private'),false)
})
test('POC API: métodos distintos de POST, IDs inválidos',async()=>{
 const api=createApi(async()=>new Response('{}'))
 assert.equal((await api(request({},'GET'),env)).status,405)
 assert.equal((await api(request({op:'items',kind:'tv',categoryId:'../etc',...login}),env)).status,400)
})
test('POC API: rechaza redirecciones upstream',async()=>{
 const api=createApi(async()=>new Response(null,{status:302,headers:{location:'http://private.example'}}))
 assert.equal((await api(request({op:'categories',kind:'tv',...login}),env)).status,502)
})
test('POC API: origen no configurado correctamente impide fetch',async()=>{
 let count=0;const api=createApi(async()=>{count++;throw Error('network')})
 const r=await api(request({op:'categories',kind:'tv',...login}),{...env,XTREAM_ORIGIN:'http://127.0.0.1'})
 assert.equal(r.status,503);assert.equal(count,0)
})
test('POC bóveda: AES-GCM cifra sin exponer texto y restaura con frase',async()=>{
 const saved=await encryptLocal(login,'una frase larga y secreta')
 assert.equal(saved.includes(login.password),false)
 assert.deepEqual(await decryptLocal(saved,'una frase larga y secreta'),login)
 await assert.rejects(decryptLocal(saved,'frase incorrecta'))
})

const normalBody={op:'categories',kind:'tv',...login}
const mockQuota=status=>({idFromName:name=>{assert.equal(name,'single-experiment-v1');return name},get:()=>({fetch:async(...args)=>{assert.equal(args[1].method,'POST');assert.equal(args[1].body,undefined);return new Response(null,{status})}})})
test('POC seguridad: sin Access, cabecera falsa, host alternativo o HTTP nunca se consulta proveedor',async()=>{
 let count=0;const api=createWorkerApi(async()=>{count++;throw Error('network')})
 assert.equal((await api(request(normalBody),env)).status,403)
 const forged=request(normalBody);forged.headers.set('cf-access-authenticated-user-email',env.POC_ACCESS_EMAIL)
 assert.equal((await api(forged,env)).status,403)
 const gate=createApi(async()=>{count++;throw Error('network')})
 for(const host of ['https://preview-'+HOST,'http://'+HOST,'https://different.example.org']){
  const wrong=new Request(host+'/api/xtream',{method:'POST',headers:{'content-type':'application/json','origin':host},body:JSON.stringify(normalBody)})
  assert.equal((await gate(wrong,env)).status,403)
 }
 assert.equal(count,0)
})
test('POC seguridad: archivos estáticos bloqueados sin JWT aun con ASSETS',async()=>{
 let count=0
 const assets={fetch:async()=>{count++;return new Response('asset')}}
 const r=await worker.fetch(new Request(ORIGIN+'/'),{...env,ASSETS:assets})
 assert.equal(r.status,403);assert.equal(count,0)
})
test('POC seguridad: configuración de Access ausente o verificación no disponible bloquea',async()=>{
 let count=0;const api=createWorkerApi(async()=>{count++;throw Error('network')},async()=>{throw Error('keys')})
 for(const k of ['POC_HOSTNAME','POC_ACCESS_TEAM','POC_ACCESS_EMAIL','POC_ACCESS_AUD']){
  assert.equal((await api(request(normalBody),{...env,[k]:undefined})).status,503)
 }
 assert.equal((await api(request(normalBody),env)).status,503)
 assert.equal(count,0)
})
test('POC seguridad: exige Origin, límite de bytes sin Content-Length y allowlist propia',async()=>{
 let count=0;const api=createApi(async()=>{count++;throw Error('network')})
 const noOrigin=request(normalBody);noOrigin.headers.delete('origin')
 assert.equal((await api(noOrigin,env)).status,403)
 const oversize=request({...normalBody,username:'é'.repeat(2100)});assert.equal(oversize.headers.has('content-length'),false)
 assert.equal((await api(oversize,env)).status,413)
 for(const [op,kind] of [['constructor','constructor'],['categories','toString'],['__proto__','tv']]){
  assert.equal((await api(request({...normalBody,op,kind}),env)).status,400)
 }
 assert.equal(count,0)
})
test('POC seguridad: origen no público o redirección no alcanzable desde la API',async()=>{
 let count=0;const api=createApi(async()=>{count++;throw Error('network')})
 for(const origin of ['http://[::1]','http://100.64.0.1','http://169.254.169.254','http://10.1.2.3','http://hidden.internal','http://example.org/path','http://example.org?x=1']){
  assert.equal((await api(request(normalBody),{...env,XTREAM_ORIGIN:origin})).status,503)
 }
 assert.equal(count,0)
})
test('POC seguridad: reserva global obligatoria, fallos y bloqueo impiden fetch',async()=>{
 let count=0;const api=createApi(async()=>{count++;return new Response('[]')})
 for(const [quota,status] of [[undefined,503],[mockQuota(429),429],[mockQuota(503),503],[mockQuota(200),503]]){
  assert.equal((await api(request(normalBody),{...env,POC_QUOTA:quota})).status,status)
 }
 assert.equal(count,0)
 assert.equal((await api(request(normalBody),{...env,POC_QUOTA:mockQuota(204)})).status,200)
 assert.equal(count,1)
})
test('POC seguridad: el fallo de proveedor consume reserva sin reintentar',async()=>{
 let reserved=0,fetched=0
 const quota={idFromName:n=>n,get:()=>({fetch:async()=>{reserved++;return new Response(null,{status:204})}})}
 const api=createApi(async()=>{fetched++;assert.equal(reserved,1);throw Error('network')})
 assert.equal((await api(request(normalBody),{...env,POC_QUOTA:quota})).status,502)
 assert.equal(fetched,1);assert.equal(reserved,1)
})
test('POC seguridad: ventana cerrada, futura o malformada impide reserva y fetch',async()=>{
 let count=0;const api=createApi(async()=>{count++;return new Response('[]')})
 const quota={idFromName:()=>{count++;throw Error('quota')}}
 for(const v of [undefined,'bad',new Date(Date.now()+60000).toISOString(),new Date(Date.now()-WINDOW_MS-1000).toISOString()]){
  assert.equal((await api(request(normalBody),{...env,POC_STARTED_AT:v,POC_QUOTA:quota})).status,503)
 }
 assert.equal(count,0)
})
test('POC cuota: límite deslizante de diez y frontera temporal exacta',()=>{
 const t=1000000,window={start:t,end:t+WINDOW_MS}
 let state
 for(let i=0;i<10;i++){const r=evaluateAdmission(state,window,t+i);assert.equal(r.status,204);state=r.state}
 assert.equal(evaluateAdmission(state,window,t+59999).status,429)
 assert.equal(evaluateAdmission(state,window,t+60000).status,204)
 assert.equal(evaluateAdmission(state,window,t+WINDOW_MS).status,503)
})
test('POC cuota: máximo 100, sin reinicio por nueva ventana ni estado corrupto',()=>{
 const t=1000000,window={start:t,end:t+WINDOW_MS}
 let state
 for(let i=0;i<MAX_ATTEMPTS;i++){const r=evaluateAdmission(state,window,t+Math.floor(i/10)*60000);assert.equal(r.status,204);state=r.state}
 assert.equal(evaluateAdmission(state,window,t+600000).status,429)
 assert.equal(evaluateAdmission(state,{start:t+600000,end:t+600000+WINDOW_MS},t+600001).status,503)
 assert.equal(evaluateAdmission({start:t,times:[t+1]},window,t).status,503)
})
test('POC cuota: clase Durable Object conserva estado y rechaza simultáneas; simulación de storage SQLite',async()=>{
 const data=new Map(),storage={transactionSync:f=>f(),kv:{get:k=>data.get(k),put:(k,v)=>data.set(k,structuredClone(v))}}
 const reserve=()=>new Request('https://quota.internal/reserve',{method:'POST'})
 const object=new PocQuota({storage},env)
 const statuses=(await Promise.all(Array.from({length:11},()=>object.fetch(reserve())))).map(r=>r.status)
 assert.equal(statuses.filter(s=>s===204).length,10)
 assert.equal(statuses.filter(s=>s===429).length,1)
 assert.equal((await new PocQuota({storage},env).fetch(reserve())).status,429)
 assert.equal((await new PocQuota({storage},{...env,POC_STARTED_AT:new Date(Date.now()-2000).toISOString()}).fetch(reserve())).status,503)
 assert.equal((await new PocQuota({storage},{...env,POC_ENABLED:'NO'}).fetch(reserve())).status,503)
})
test('POC JWT: RS256, emisor, audiencia, correo, tiempo, tipo, firma y claves HTTPS',async()=>{
 const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify'])
 const publicKey=await crypto.subtle.exportKey('jwk',pair.publicKey)
 const now=Math.floor(Date.now()/1000),issuer='https://fixture-team.cloudflareaccess.com'
 let keyFetches=0
 const verifier=createAccessVerifier(async(url,opts)=>{
  keyFetches++;assert.equal(url,issuer+'/cdn-cgi/access/certs');assert.equal(opts.redirect,'error')
  return Response.json({keys:[{...publicKey,kid:'fixture-key',alg:'RS256',use:'sig'}]})
 },()=>now*1000)
 const b64=obj=>Buffer.from(JSON.stringify(obj)).toString('base64url')
 const valid={iss:issuer,aud:[env.POC_ACCESS_AUD],email:env.POC_ACCESS_EMAIL,type:'app',iat:now-1,nbf:now-1,exp:now+60}
 async function token(overrides={},header={}){
  const first=b64({alg:'RS256',kid:'fixture-key',...header})+'.'+b64({...valid,...overrides})
  const signature=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,new TextEncoder().encode(first))
  return first+'.'+Buffer.from(signature).toString('base64url')
 }
 const withJwt=t=>{const req=request(normalBody);req.headers.set('cf-access-jwt-assertion',t);return req}
 const good=await token()
 assert.equal(await verifier(withJwt(good),env),true)
 for(const claims of [{iss:'https://evil.example'},{aud:['wrong']},{email:'other@example.org'},{exp:now},{nbf:now+1},{iat:now+1},{type:'org'}]){
  assert.equal(await verifier(withJwt(await token(claims)),env),false)
 }
 assert.equal(await verifier(withJwt(await token({},{alg:'none'})),env),false)
 assert.equal(await verifier(withJwt(await token({},{kid:'unknown'})),env),false)
 const parts=good.split('.');parts[2]=(parts[2][0]==='A'?'B':'A')+parts[2].slice(1)
 assert.equal(await verifier(withJwt(parts.join('.')),env),false)
 let calls=0
 const api=createWorkerApi(async()=>{calls++;return new Response('[]')},verifier)
 assert.equal((await api(withJwt(good),env)).status,200)
 assert.equal((await api(withJwt(parts.join('.')),env)).status,403)
 assert.equal(calls,1);assert.equal(keyFetches,1)
})

test('POC conexión: login explícito sin action, confirma auth=1 y no devuelve secretos',async()=>{
 const api=createApi(async(target,options)=>{
  const u=new URL(target)
  assert.equal(u.pathname,'/player_api.php');assert.equal(u.searchParams.has('action'),false)
  assert.equal(u.searchParams.get('username'),login.username);assert.equal(u.searchParams.get('password'),login.password)
  assert.equal(options.redirect,'manual')
  return Response.json({user_info:{auth:'1',username:login.username,password:login.password,status:'Active'},server_info:{url:'private'}})
 })
 const r=await api(request({op:'login',...login}),env)
 assert.equal(r.status,200);assert.deepEqual(await r.json(),{data:{authenticated:true},source:'real'})
})
test('POC conexión: auth=0 o HTTP 401 no pasan como éxito',async()=>{
 for(const fixture of [()=>Response.json({user_info:{auth:0,password:login.password}}),()=>new Response(null,{status:401})]){
  const api=createApi(async()=>fixture())
  const r=await api(request({op:'login',...login}),env)
  assert.equal(r.status,401);assert.deepEqual(await r.json(),{error:'provider_auth_failed'})
 }
})
test('POC conexión: respuesta login inválida no confirma autenticación',async()=>{
 for(const payload of [{},{user_info:{auth:true}},{user_info:{auth:'unknown'}}]){
  const api=createApi(async()=>Response.json(payload))
  assert.equal((await api(request({op:'login',...login}),env)).status,502)
 }
})
test('POC conexión: login sigue protegido por cuota, configuración y parámetros',async()=>{
 let count=0;const api=createApi(async()=>{count++;return Response.json({user_info:{auth:1}})})
 for(const [extra,status] of [[{kind:'tv'},400],[{id:'100'},400],[{categoryId:'226'},400],[{action:'get_live_streams'},400],[{accessKey:'incorrect'},401]]){
  assert.equal((await api(request({op:'login',...login,...extra}),env)).status,status)
 }
 for(const [config,status] of [[{POC_ENABLED:'NO'},503],[{XTREAM_ORIGIN:undefined},503],[{POC_QUOTA:mockQuota(429)},429]]){
  assert.equal((await api(request({op:'login',...login}),{...env,...config})).status,status)
 }
 assert.equal(count,0)
})
test('POC conexión cliente: login confirmado antes de categorías y elementos',async()=>{
 const {connectXtream}=await import('../src/xtream-real.ts')
 const calls=[]
 const upstream=createApi(async target=>{
  const action=new URL(target).searchParams.get('action')
  calls.push(action)
  if(action===null)return Response.json({user_info:{auth:1}})
  if(action==='get_live_categories')return Response.json([{category_id:'226',category_name:'Deportes'}])
  if(action==='get_live_streams')return Response.json([{stream_id:'991',category_id:'226',name:'Canal test'}])
  throw Error('unexpected')
 })
 const fetcher=async(path,options)=>{
  assert.equal(path,'/api/xtream');assert.equal(options.credentials,'same-origin');assert.equal(options.redirect,'error')
  return upstream(request(JSON.parse(options.body)),env)
 }
 const client=await connectXtream(login,fetcher)
 const categories=await client.request('categories','tv')
 assert.equal(categories[0].id,'226')
 const content=await client.request('items','tv',categories[0].id)
 assert.equal(content[0].id,'991')
 assert.deepEqual(calls,[null,'get_live_categories','get_live_streams'])
})
test('POC conexión cliente: no crea sesión ni pide catálogo si rechazo o respuesta falsa',async()=>{
 const {connectXtream}=await import('../src/xtream-real.ts')
 for(const response of [()=>Response.json({error:'provider_auth_failed'},{status:401}),()=>Response.json({data:{authenticated:false}}),()=>Response.json({data:{authenticated:'true'}})]){
  const calls=[]
  await assert.rejects(connectXtream(login,async(path,options)=>{calls.push(JSON.parse(options.body).op);return response()}))
  assert.deepEqual(calls,['login'])
 }
})

test('POC Access: diagnóstico de claves sin datos sensibles y sin consultar Xtream',async()=>{
 const b64=obj=>Buffer.from(JSON.stringify(obj)).toString('base64url')
 const now=Math.floor(Date.now()/1000)
 const header={alg:'RS256',kid:'diagnostic-key'}
 const claims={iss:'https://fixture-team.cloudflareaccess.com',aud:[env.POC_ACCESS_AUD],email:env.POC_ACCESS_EMAIL,type:'app',iat:now-1,exp:now+60}
 // Unverified token solely to exercise failure stages before signature validation.
 const token=b64(header)+'.'+b64(claims)+'.AA'
 let calls=0
 const failures=[
  [async()=>{throw Error('private-fixture-message')},{error:'access_keys_fetch_error'}],
  [async()=>new Response(null,{status:403}),{error:'access_keys_http_error',upstream_status:403}],
  [async()=>new Response('not json'),{error:'access_keys_invalid'}],
  [async()=>Response.json({keys:[{kid:'diagnostic-key',kty:'RSA',n:null,e:null}]}),{error:'access_key_import_error'}]
 ]
 for(const [getKeys,expected] of failures){
  const api=createWorkerApi(async()=>{calls++;return new Response('[]')},createAccessVerifier(getKeys,()=>now*1000))
  const req=request(normalBody);req.headers.set('cf-access-jwt-assertion',token)
  const response=await api(req,env);assert.equal(response.status,503);assert.deepEqual(await response.json(),expected)
 }
 assert.equal(calls,0)
})

test('POC Access: snapshot HTTPS temporal valida firma sin fetch de claves; rechaza falsificación',async()=>{
 const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify'])
 const publicKey=await crypto.subtle.exportKey('jwk',pair.publicKey)
 const now=Math.floor(Date.now()/1000),issuer='https://fixture-team.cloudflareaccess.com'
 let keyFetches=0,providerCalls=0
 const verifier=createAccessVerifier(async()=>{keyFetches++;throw Error('offline')},()=>now*1000)
 const snapshot={issuer,fetched_at:now*1000,keys:[{...publicKey,kid:'fixture-key'}]}
 const configured={...env,POC_ACCESS_JWKS:JSON.stringify(snapshot)}
 const b64=obj=>Buffer.from(JSON.stringify(obj)).toString('base64url')
 const valid={iss:issuer,aud:[env.POC_ACCESS_AUD],email:env.POC_ACCESS_EMAIL,type:'app',iat:now-1,exp:now+60}
 async function token(overrides={},header={}){
  const first=b64({alg:'RS256',kid:'fixture-key',...header})+'.'+b64({...valid,...overrides})
  return first+'.'+Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,new TextEncoder().encode(first))).toString('base64url')
 }
 const withJwt=t=>{const req=request(normalBody);req.headers.set('cf-access-jwt-assertion',t);return req}
 const good=await token()
 const api=createWorkerApi(async()=>{providerCalls++;return new Response('[]')},verifier)
 assert.equal((await api(withJwt(good),configured)).status,200)
 assert.equal((await api(withJwt(good),{...configured,POC_ENABLED:'NO'})).status,503)
 for(const claims of [{iss:'https://evil.example'},{aud:['wrong']},{email:'other@example.org'},{exp:now},{type:'org'}]){
  assert.equal((await api(withJwt(await token(claims)),configured)).status,403)
 }
 assert.equal((await api(withJwt(await token({},{kid:'unknown'})),configured)).status,403)
 const parts=good.split('.');parts[2]=(parts[2][0]==='A'?'B':'A')+parts[2].slice(1)
 assert.equal((await api(withJwt(parts.join('.')),configured)).status,403)
 for(const [bundle,expected] of [
  [{...snapshot,issuer:'https://wrong.cloudflareaccess.com'},'access_keys_invalid'],
  [{...snapshot,keys:[]},'access_keys_invalid'],
  [{...snapshot,keys:[snapshot.keys[0],snapshot.keys[0]]},'access_keys_invalid'],
  [{...snapshot,fetched_at:now*1000+1},'access_keys_snapshot_expired'],
  [{...snapshot,fetched_at:now*1000-7200000},'access_keys_snapshot_expired']
 ]){
  const response=await api(withJwt(good),{...configured,POC_ACCESS_JWKS:JSON.stringify(bundle)})
  assert.equal(response.status,503);assert.deepEqual(await response.json(),{error:expected})
 }
 for(const invalid of ['', 'not json', 'x'.repeat(5121)]){
  const response=await api(withJwt(good),{...configured,POC_ACCESS_JWKS:invalid})
  assert.equal(response.status,503);assert.deepEqual(await response.json(),{error:'access_keys_invalid'})
 }
 assert.equal((await api(request(normalBody),configured)).status,403)
 assert.equal(providerCalls,1);assert.equal(keyFetches,0)
})
