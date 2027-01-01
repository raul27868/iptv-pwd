import test from 'node:test'
import assert from 'node:assert/strict'
import {activeWindow,evaluateAdmission,quotaId,WEEK_MS,WEEK_MAX_ATTEMPTS,WEEK_MAX_PER_DAY,PocQuota} from '../src/xtream-poc-quota.mjs'
import {createApi} from '../src/xtream-poc-worker.mjs'
import {createAccessVerifier} from '../src/xtream-poc-access.mjs'
import {vlcIntent,playbackOrigin} from '../src/xtream-playback.ts'
import {connectXtream,eventRecords} from '../src/xtream-real.ts'
import {normalizeEvents} from '../src/event-schedule.ts'

const HOST='iptv-xtream-v061-poc.fixture.workers.dev',ORIGIN='https://'+HOST
const account={username:'test/user',password:'p#;? @%',accessKey:'q'.repeat(40)}
const start=Date.now()-10000
const baseEnv={POC_MODE:'weekly-v1',POC_WEEK_ENABLED:'YES',POC_WEEK_STARTED_AT:new Date(start).toISOString(),
 POC_ENABLED:'YES',POC_STARTED_AT:new Date(start).toISOString(),POC_HOSTNAME:HOST,POC_ACCESS_TEAM:'fixture-team',
 POC_ACCESS_AUD:'fixture-aud',POC_ACCESS_EMAIL:'fixture@example.org',POC_ACCESS_KEY:account.accessKey,
 XTREAM_ORIGIN:'http://provider.example.org:8080',POC_QUOTA:{idFromName:name=>{assert.equal(name,'weekly-experiment-v1');return name},get:()=>({fetch:async()=>new Response(null,{status:204})})}}
const req=body=>new Request(ORIGIN+'/api/xtream',{method:'POST',headers:{origin:ORIGIN,'content-type':'application/json'},body:JSON.stringify({...account,...body})})

test('Semanal: modo aislado, apagado por defecto y frontera exacta de siete días',()=>{
 const env=baseEnv
 assert.equal(activeWindow({...env,POC_WEEK_ENABLED:undefined},start),null)
 assert.equal(activeWindow({...env,POC_WEEK_STARTED_AT:undefined},start),null)
 assert.equal(activeWindow({...env,POC_MODE:'invalid'},start),null)
 assert.equal(activeWindow(env,start-1),null)
 const w=activeWindow(env,start)
 assert.equal(w.end,start+WEEK_MS)
 assert.equal(quotaId(w),'weekly-experiment-v1')
 assert.equal(quotaId(activeWindow({...env,POC_MODE:undefined},start)),'single-experiment-v1')
 assert.ok(activeWindow(env,start+WEEK_MS-1))
 assert.equal(activeWindow(env,start+WEEK_MS),null)
})
test('Semanal: 200/día UTC, 1400 totales, sin reinicio y 10/minuto',()=>{
 const t=Date.UTC(2027,0,1),w={start:t,end:t+WEEK_MS,mode:'weekly-v1'}
 let state
 for(let day=0;day<7;day++){
  for(let i=0;i<WEEK_MAX_PER_DAY;i++){
   const r=evaluateAdmission(state,w,t+day*86400000+i*6000)
   assert.equal(r.status,204);state=r.state
  }
  assert.equal(evaluateAdmission(state,w,t+day*86400000+1300000).status,429)
 }
 assert.equal(state.times.length,WEEK_MAX_ATTEMPTS)
 assert.equal(evaluateAdmission(state,w,t+WEEK_MS-1).status,429)
 assert.equal(evaluateAdmission(state,{...w,start:t+1,end:t+1+WEEK_MS},t+WEEK_MS-1).status,503)
 assert.equal(evaluateAdmission({start:t,times:[]},w,t).status,503)
 // The sliding rate is not reset at UTC midnight.
 const boundary=t+86400000
 state=undefined
 for(let i=0;i<10;i++)state=evaluateAdmission(state,w,boundary-10000+i).state
 assert.equal(evaluateAdmission(state,w,boundary).status,429)
 assert.equal(evaluateAdmission(state,w,boundary+50000).status,204)
})
test('Semanal: objeto SQLite simulado conserva campaña al reiniciar, antiguo interruptor no activa',async()=>{
 const data=new Map(),storage={transactionSync:f=>f(),kv:{get:k=>data.get(k),put:(k,v)=>data.set(k,structuredClone(v))}}
 const reservation=()=>new Request('https://quota.internal/reserve',{method:'POST'})
 const statuses=(await Promise.all(Array.from({length:11},()=>new PocQuota({storage},baseEnv).fetch(reservation())))).map(r=>r.status)
 assert.equal(statuses.filter(x=>x===204).length,10)
 assert.equal((await new PocQuota({storage},baseEnv).fetch(reservation())).status,429)
 assert.equal((await new PocQuota({storage},{...baseEnv,POC_WEEK_ENABLED:'NO'}).fetch(reservation())).status,503)
 assert.equal((await new PocQuota({storage},{...baseEnv,POC_WEEK_STARTED_AT:new Date(start+1000).toISOString()}).fetch(reservation())).status,503)
})
test('Semanal: login expone solo origen fijado y fin de ventana, conserva controles',async()=>{
 let calls=0
 const api=createApi(async(target)=>{calls++;assert.equal(new URL(target).origin,baseEnv.XTREAM_ORIGIN);return Response.json({user_info:{auth:1,password:account.password},server_info:{url:'http://other.example.org'}})},async()=>true)
 assert.equal((await api(req({op:'login'}),{...baseEnv,POC_WEEK_ENABLED:'NO'})).status,503)
 assert.equal((await api(req({op:'login',accessKey:'wrong'}),baseEnv)).status,401)
 const r=await api(req({op:'login'}),baseEnv)
 assert.deepEqual(await r.json(),{data:{authenticated:true,playbackOrigin:baseEnv.XTREAM_ORIGIN,expiresAt:start+WEEK_MS},source:'real'})
 assert.equal(calls,1)
})
test('Semanal: categoría estricta, extensiones permitidas, nunca URLs de reproducción upstream',async()=>{
 const api=createApi(async target=>{
  const action=new URL(target).searchParams.get('action')
  if(action==='get_vod_streams')return Response.json([
   {stream_id:1,category_id:'5',name:'Fixture',container_extension:'.MKV',stream_url:'http://not-allowed.example/path'},
   {stream_id:2,category_id:'6',name:'Wrong category',container_extension:'mp4'},
   {stream_id:3,category_id:'5',name:'Fixture 2',container_extension:'http://not-allowed.example'}])
  if(action==='get_series_info')return Response.json({episodes:{1:[{id:7,title:'Fixture',episode_num:1,container_extension:'avi',direct_source:'http://not-allowed.example'}]}})
  throw Error('fixture')
 },async()=>true)
 const r=await api(req({op:'items',kind:'vod',categoryId:'5'}),baseEnv)
 const body=await r.text()
 assert.equal(r.status,200);assert.equal(body.includes('not-allowed'),false)
 assert.deepEqual(JSON.parse(body).data.map(v=>[v.id,v.containerExtension]),[['1','mkv'],['3','mp4']])
 const series=await api(req({op:'details',kind:'series',id:'8'}),baseEnv)
 const sb=await series.text()
 assert.equal(sb.includes('not-allowed'),false)
 assert.equal(JSON.parse(sb).data.seasons[0].episodes[0].containerExtension,'avi')
})
test('VLC: URI local con package y ACTION_VIEW fijos, credenciales escapadas, sin fallback',()=>{
 const uri=vlcIntent(baseEnv.XTREAM_ORIGIN,account,'live','991','ts')
 assert.equal(uri,'intent://provider.example.org:8080/live/test%2Fuser/p%23%3B%3F%20%40%25/991.ts#Intent;scheme=http;package=org.videolan.vlc;action=android.intent.action.VIEW;type=video/*;end')
 assert.equal(uri.includes(account.accessKey),false)
 assert.equal(uri.includes('browser_fallback_url'),false)
 assert.ok(vlcIntent(baseEnv.XTREAM_ORIGIN,account,'movie','1','MKV').includes('/1.mkv#Intent;'))
 assert.ok(vlcIntent(baseEnv.XTREAM_ORIGIN,account,'series','2','javascript:bad').includes('/2.mp4#Intent;'))
 for(const origin of ['https://provider.example.org','http://user:pass@provider.example.org','http://provider.example.org/path','http://provider.example.org?x=1'])assert.equal(playbackOrigin(origin),null)
 for(const bad of ['1/2','1#Intent','../x','x','1234567890123456'])assert.throws(()=>vlcIntent(baseEnv.XTREAM_ORIGIN,account,'live',bad))
 for(const bad of ['.','..','\u0000',''])assert.throws(()=>vlcIntent(baseEnv.XTREAM_ORIGIN,{...account,password:bad},'live','1'))
})
test('Parrilla real: datos de 226 y 330 separados, no se inventan señales',()=>{
 const items=[{id:'100',categoryId:'226',title:'22:00 ◘ A vs B ◘ League ◘ SD',added:'1798761600'}, {id:'101',categoryId:'330',title:'Unknown'}, {id:'bad',categoryId:'226',title:'Invalid'}]
 assert.deepEqual(eventRecords(items,'226').map(x=>x.stream_id),['100'])
 assert.deepEqual(eventRecords(items,'330').map(x=>x.stream_id),['101'])
 assert.deepEqual(eventRecords(items,'42'),[])
 assert.deepEqual(normalizeEvents(eventRecords(items,'226')).flatMap(row=>row.streams.map(s=>s.stream_id)),['100'])
})
test('Cliente semanal: caché en memoria, caducidad y limpieza manual',async()=>{
 let loginCalls=0,metaCalls=0
 const fetcher=async(_path,opt)=>{
  const body=JSON.parse(opt.body)
  if(body.op==='login'){loginCalls++;return Response.json({data:{authenticated:true,playbackOrigin:baseEnv.XTREAM_ORIGIN,expiresAt:Date.now()+10000}})}
  metaCalls++;return Response.json({data:[]})
 }
 const session=await connectXtream(account,fetcher)
 assert.equal(session.origin,baseEnv.XTREAM_ORIGIN);assert.equal(loginCalls,1)
 await Promise.all([session.request('categories','tv'),session.request('categories','tv')])
 assert.equal(metaCalls,1)
 session.clearCache();await session.request('categories','tv');assert.equal(metaCalls,2)
 const expired=await connectXtream(account,async()=>Response.json({data:{authenticated:true,playbackOrigin:baseEnv.XTREAM_ORIGIN,expiresAt:Date.now()-1}}))
 await assert.rejects(expired.request('categories','tv'),/desactivado|finalizado/)
})
test('Semanal JWT: snapshot distinto y válido siete días exactos; firma y rotación kid',async()=>{
 const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify'])
 const publicKey=await crypto.subtle.exportKey('jwk',pair.publicKey)
 const now=Math.floor(Date.now()/1000),issuer='https://fixture-team.cloudflareaccess.com'
 let calls=0
 const key={...publicKey,kid:'new-key'}
 const verifier=createAccessVerifier(async(url)=>{calls++;assert.equal(url,issuer+'/cdn-cgi/access/certs');return Response.json({keys:[key]})},()=>now*1000)
 const snapshot={issuer,fetched_at:now*1000-WEEK_MS+1,keys:[{...key,kid:'old-key'}]}
 const b64=obj=>Buffer.from(JSON.stringify(obj)).toString('base64url')
 const valid={iss:issuer,aud:[baseEnv.POC_ACCESS_AUD],email:baseEnv.POC_ACCESS_EMAIL,type:'app',iat:now-1,exp:now+60}
 async function token(kid,overrides={}){
  const first=b64({alg:'RS256',kid})+'.'+b64({...valid,...overrides})
  return first+'.'+Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,new TextEncoder().encode(first))).toString('base64url')
 }
 const withJwt=t=>{const r=req({op:'login'});r.headers.set('cf-access-jwt-assertion',t);return r}
 const env={...baseEnv,POC_WEEK_ACCESS_JWKS:JSON.stringify(snapshot)}
 assert.equal(await verifier(withJwt(await token('old-key')),env),true);assert.equal(calls,0)
 assert.equal(await verifier(withJwt(await token('old-key',{email:'wrong@example.org'})),env),false)
 const forged=(await token('old-key')).split('.');forged[2]=(forged[2][0]==='A'?'B':'A')+forged[2].slice(1)
 assert.equal(await verifier(withJwt(forged.join('.')),env),false)
 assert.equal(await verifier(withJwt(await token('new-key')),env),true);assert.equal(calls,1)
 const expired={...env,POC_WEEK_ACCESS_JWKS:JSON.stringify({...snapshot,fetched_at:now*1000-WEEK_MS})}
 await assert.rejects(verifier(withJwt(await token('old-key')),expired),/snapshot_expired/)
 const offline=createAccessVerifier(async()=>{throw Error('offline')},()=>now*1000)
 await assert.rejects(offline(withJwt(await token('old-key')),{...baseEnv,POC_ACCESS_JWKS:JSON.stringify({...snapshot,fetched_at:now*1000})}),/fetch_error/)
})
