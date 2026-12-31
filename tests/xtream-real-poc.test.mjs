import test from 'node:test'
import assert from 'node:assert/strict'
import {createApi} from '../src/xtream-poc-worker.mjs'
import {encryptLocal,decryptLocal} from '../src/xtream-real.ts'
const env={POC_ENABLED:'YES',POC_ACCESS_KEY:'a'.repeat(40),XTREAM_ORIGIN:'http://provider.example.org'}
const request=(body,method='POST',origin='https://poc.example.org')=>new Request('https://poc.example.org/api/xtream',{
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
 assert.equal((await api(request({op:'categories',kind:'tv',host:'http://internal',...login}),env)).status,502)
 assert.equal((await api(request({op:'fetch',kind:'tv',...login}),env)).status,400)
 assert.equal((await api(request({op:'categories',kind:'tv',...login},'POST','https://evil.example.org'),env)).status,403)
 assert.equal(count,1)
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
