import test from 'node:test'
import assert from 'node:assert/strict'
import {createMockGateway} from '../scripts/mock-catalog-gateway.mjs'
const token='1234567890abcdef1234567890abcdef'
const path=(p,auth=token,method='GET')=>new Request('http://127.0.0.1:8789'+p,{method,headers:auth?{Authorization:'Bearer '+auth}:{}})
const fresh=(opts={})=>createMockGateway({token,...opts})
test('mock: ausencia de sesión falla cerrado',async()=>{
  const h=fresh();const r=await h(path('/api/v1/categories?kind=tv',null))
  assert.equal(r.status,401);assert.equal(r.headers.get('cache-control'),'no-store')
})
test('mock: token falso no sirve',async()=>assert.equal((await fresh()(path('/api/v1/categories?kind=tv','falso'))).status,401))
test('mock: categorías TV normalizadas',async()=>{
  const r=await fresh()(path('/api/v1/categories?kind=tv'))
  const j=await r.json();assert.equal(r.status,200)
  assert.deepEqual(j.data.map(x=>x.id),['10','11']);assert.equal(j.mode,'synthetic')
})
test('mock: películas y series se consultan por categoría',async()=>{
  const h=fresh()
  const a=await (await h(path('/api/v1/items?kind=vod&category_id=20'))).json()
  const b=await (await h(path('/api/v1/items?kind=series&category_id=30'))).json()
  assert.equal(a.data[0].title,'El horizonte imaginario')
  assert.equal(b.data[0].id,'3001')
})
test('mock: detalles de serie dan temporadas',async()=>{
  const r=await fresh()(path('/api/v1/details?kind=series&id=3001'))
  assert.equal(r.status,200)
  assert.deepEqual((await r.json()).data.seasons.map(x=>x.number),[1,2])
})
test('mock: no inventar fichas VOD ni EPG',async()=>{
  const h=fresh()
  assert.equal((await h(path('/api/v1/details?kind=vod&id=2001'))).status,404)
  assert.equal((await h(path('/api/v1/epg?stream_id=1001'))).status,404)
})
test('mock: deniega operaciones no GET',async()=>{
  const h=fresh();assert.equal((await h(path('/api/v1/categories?kind=tv',token,'POST'))).status,405)
})
test('mock: no permite rutas ajenas',async()=>{
  const h=fresh();assert.equal((await h(path('/proxy?url=http://any'))).status,404)
})
test('mock: bloquea parámetros libres, duplicados y rutas de streaming',async()=>{
  const h=fresh()
  for(const p of ['/api/v1/categories?kind=tv&url=http://internal','/api/v1/categories?kind=tv&kind=vod','/api/v1/items?kind=tv&category_id=10&action=get_live_streams']){
    assert.equal((await h(path(p))).status,400,p)
  }
})
test('mock: IDs inválidos y kind rechazados',async()=>{
  const h=fresh()
  assert.equal((await h(path('/api/v1/items?kind=tv&category_id=../3'))).status,400)
  assert.equal((await h(path('/api/v1/items?kind=events&category_id=226'))).status,400)
  assert.equal((await h(path('/api/v1/details?kind=tv&id=1001'))).status,400)
})
test('mock: categorías aisladas, incluyendo 226 y 330 fuera de fixture',async()=>{
  const h=fresh()
  const a=await (await h(path('/api/v1/items?kind=tv&category_id=226'))).json()
  const b=await (await h(path('/api/v1/items?kind=tv&category_id=330'))).json()
  assert.deepEqual(a.data,[]);assert.deepEqual(b.data,[])
})
test('mock: límite de solicitudes por sesión',async()=>{
  let t=1000
  const h=fresh({limit:2,now:()=>t})
  assert.equal((await h(path('/api/v1/categories?kind=tv'))).status,200)
  assert.equal((await h(path('/api/v1/categories?kind=tv'))).status,200)
  assert.equal((await h(path('/api/v1/categories?kind=tv'))).status,429)
  t=61001
  assert.equal((await h(path('/api/v1/categories?kind=tv'))).status,200)
})
test('mock: las salidas nunca incluyen secretos ni URLs de origen',async()=>{
  const h=fresh()
  const response=await h(path('/api/v1/items?kind=tv&category_id=10'))
  const body=await response.text()
  assert.equal(body.includes('username'),false)
  assert.equal(body.includes('password'),false)
  assert.equal(body.includes('stream_url'),false)
  assert.equal(body.includes('http://'),false)
  assert.equal(body.includes(token),false)
})
