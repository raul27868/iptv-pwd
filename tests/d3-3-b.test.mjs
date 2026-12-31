import test from 'node:test'
import assert from 'node:assert/strict'
import {createDiagnostic} from '../scripts/d3-3-b/worker.mjs'
const target='http://iptv.example.org/player_api.php'
const env={ENABLE_REMOTE_DIAGNOSTIC:'YES',TARGET_URL:target,ALLOWED_EMAIL:'tester@example.org',ACCESS_AUD:'mock-aud'}
const context={access:{aud:'mock-aud',getIdentity:async()=>({email:'tester@example.org'})}}
const req=(path='/run',method='GET',headers={})=>new Request('https://diagnostic.example.org'+path,{method,headers})
function harness(options={}){
 let count=0,args
 const handle=createDiagnostic(async(...p)=>{count++;args=p;return options.response??new Response('',{status:401})})
 return {run:(r=req(),e=env,c=context)=>handle(r,e,c),calls:()=>count,last:()=>args}
}
test('sin Access: 403 y cero solicitudes externas',async()=>{const h=harness();assert.equal((await h.run(req(),env,{})).status,403);assert.equal(h.calls(),0)})
test('header suplantado no sustituye Access',async()=>{const h=harness();assert.equal((await h.run(req('/run','GET',{'Cf-Access-Jwt-Assertion':'fake'}),env,{})).status,403);assert.equal(h.calls(),0)})
test('Access identidad no autorizada',async()=>{const h=harness();assert.equal((await h.run(req(),env,{access:{aud:'mock-aud',getIdentity:async()=>({email:'other@example.org'})}})).status,403);assert.equal(h.calls(),0)})
test('Access audience distinto',async()=>{const h=harness();assert.equal((await h.run(req(),env,{access:{aud:'wrong',getIdentity:async()=>({email:'tester@example.org'})}})).status,403);assert.equal(h.calls(),0)})
test('denegación por defecto',async()=>{const h=harness();assert.equal((await h.run(req(),{...env,ENABLE_REMOTE_DIAGNOSTIC:'NO'})).status,503);assert.equal(h.calls(),0)})
test('sin target o target malformado',async()=>{const h=harness();for(const url of ['', 'https://iptv.example.org/player_api.php','http://user:pass@iptv.example.org/player_api.php','http://127.0.0.1/player_api.php','http://iptv.example.org/foo','http://iptv.example.org/player_api.php?username=x']){assert.equal((await h.run(req(),{...env,TARGET_URL:url})).status,503);assert.equal(h.calls(),0)}})
test('rutas, query y métodos no permitidos',async()=>{const h=harness();for(const r of [req('/proxy'),req('/run?url=http://evil'),req('/run','POST')])assert.notEqual((await h.run(r)).status,200);assert.equal(h.calls(),0)})
test('respuesta 401 de origen cuenta como reachable sin autenticación',async()=>{const h=harness();const r=await h.run();const x=await r.json();assert.equal(r.status,200);assert.equal(x.http_status,401);assert.equal(x.reachable,true);assert.equal(x.authentication_tested,false);assert.equal(x.catalog_tested,false);assert.equal(h.calls(),1);assert.equal(h.last()[0],target);assert.equal(h.last()[1].redirect,'manual')})
test('un 302 no se sigue ni muestra destino',async()=>{const h=harness({response:new Response(null,{status:302,headers:{Location:'http://private.example/foo'}})});const body=await (await h.run()).text();assert.equal(JSON.parse(body).error_category,'redirect_detected');assert.equal(body.includes('private.example'),false)})
test('falla la conexión sin filtrar URL',async()=>{const handle=createDiagnostic(async()=>{throw new Error('http://origin/secret?password=xxx')});const body=await (await handle(req(),env,context)).text();assert.equal(JSON.parse(body).error_category,'network_error');assert.equal(body.includes('password'),false)})
