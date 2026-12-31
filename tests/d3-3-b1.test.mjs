import test from 'node:test'
import assert from 'node:assert/strict'
import {handleAccessProbe} from '../scripts/d3-3-b1/worker.mjs'
const env={ACCESS_AUD:'testing-audience',ALLOWED_EMAIL:'tester@example.org'}
const ctx={access:{aud:'testing-audience',getIdentity:async()=>({email:'tester@example.org'})}}
const request=(path='/health',method='GET',headers={})=>new Request('http://127.0.0.1:8787'+path,{method,headers})
test('B1: sin Access 403',async()=>assert.equal((await handleAccessProbe(request(),env,{})).status,403))
test('B1: header de identidad falsificado no basta',async()=>assert.equal((await handleAccessProbe(request(),env,{},)).status,403))
test('B1: audiencia Access inválida 403',async()=>assert.equal((await handleAccessProbe(request(),env,{access:{aud:'otra',getIdentity:async()=>({email:'tester@example.org'})}})).status,403))
test('B1: correo no autorizado 403',async()=>assert.equal((await handleAccessProbe(request(),env,{access:{aud:'testing-audience',getIdentity:async()=>({email:'other@example.org'})}})).status,403))
test('B1: si no se configuran las reglas 403',async()=>assert.equal((await handleAccessProbe(request(),{},ctx)).status,403))
test('B1: sin ruta válida 404',async()=>assert.equal((await handleAccessProbe(request('/run'),env,ctx)).status,404))
test('B1: no admite parámetros 404',async()=>assert.equal((await handleAccessProbe(request('/health?url=http://any'),env,ctx)).status,404))
test('B1: no admite POST 405',async()=>assert.equal((await handleAccessProbe(request('/health','POST'),env,ctx)).status,405))
test('B1: respuesta controlada no expone email',async()=>{
 const r=await handleAccessProbe(request(),env,ctx), body=await r.text()
 assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store')
 assert.equal(JSON.parse(body).outbound_requests,0)
 assert.equal(body.includes('tester@example.org'),false)
 assert.equal(body.includes('TARGET_URL'),false)
})
