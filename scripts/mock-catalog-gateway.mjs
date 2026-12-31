// D3.3-A. Prototipo exclusivo para pruebas locales: no hay fetch, proveedor ni secretos Xtream.
// Este módulo NO debe importarse desde src/ ni desde un Worker publicado.
import { timingSafeEqual } from 'node:crypto'
import { normalizeCategories, normalizeItems, normalizeSeriesSeasons } from '../src/catalog-adapter.ts'
import { XTREAM_SAMPLE } from '../src/catalog-fixtures.ts'

const TYPES = new Set(['tv','vod','series'])
const NUMERIC_ID = /^\d{1,15}$/
const MAX_BODY_BYTES = 2*1024*1024
const ALLOWED = new Map([
  ['/api/v1/categories',new Set(['kind'])],
  ['/api/v1/items',new Set(['kind','category_id'])],
  ['/api/v1/details',new Set(['kind','id'])],
  ['/api/v1/epg',new Set(['stream_id'])]
])
const HEADERS = {
  'Content-Type':'application/json; charset=utf-8',
  'Cache-Control':'no-store',
  'Referrer-Policy':'no-referrer',
  'X-Content-Type-Options':'nosniff'
}
const json = (status, data) => new Response(JSON.stringify(data),{status,headers:HEADERS})
const problem = (status,code) => json(status,{error:code})
function secureEquals(candidate,expected){
  if(typeof candidate !== 'string'||typeof expected !== 'string')return false
  const a=Buffer.from(candidate),b=Buffer.from(expected)
  return a.length===b.length && timingSafeEqual(a,b)
}
function authorize(request,token){
  const authorization=request.headers.get('authorization')
  if(!authorization?.startsWith('Bearer '))return false
  return secureEquals(authorization.slice(7),token)
}
function queryAllowed(url,accepted){
  const seen=new Set()
  for(const [key] of url.searchParams){
    if(!accepted.has(key)||seen.has(key))return false
    seen.add(key)
  }
  return true
}
function getRequired(url,key){
  const value=url.searchParams.get(key)
  return value!==null&&value.length>0?value:null
}
export function createMockGateway({token, now=()=>Date.now(), limit=30, periodMs=60000}={}){
  if(typeof token!=='string'||token.length<32)throw new Error('D3.3-A requiere token efímero >=32 caracteres')
  const counters=new Map()
  return async function handle(request){
    // Sin red. Solo ejecutamos operaciones de fixtures D3.2.
    if(!authorize(request,token))return problem(401,'unauthorized')
    if(request.method!=='GET')return problem(405,'method_not_allowed')
    let url
    try{url=new URL(request.url)}catch{return problem(400,'invalid_url')}
    const accepted=ALLOWED.get(url.pathname)
    if(!accepted)return problem(404,'not_found')
    if(!queryAllowed(url,accepted))return problem(400,'invalid_parameters')
    const kind=getRequired(url,'kind')
    if(url.pathname!=='/api/v1/epg'&&!TYPES.has(kind))return problem(400,'invalid_kind')
    const idField=url.pathname==='/api/v1/items'?'category_id':url.pathname==='/api/v1/details'?'id':'stream_id'
    if(url.pathname!=='/api/v1/categories'){
      const id=getRequired(url,idField)
      if(!NUMERIC_ID.test(id??''))return problem(400,'invalid_id')
    }
    if(url.pathname==='/api/v1/details'&&kind==='tv')return problem(400,'invalid_kind')
    const timestamp=now()
    const rate=counters.get('local-user')
    if(!rate||timestamp-rate.start>=periodMs)counters.set('local-user',{start:timestamp,count:1})
    else{
      if(rate.count>=limit)return problem(429,'rate_limited')
      rate.count++
    }
    try{
      let items
      if(url.pathname==='/api/v1/categories'){
        items=normalizeCategories(kind,XTREAM_SAMPLE.categories[kind])
      }else if(url.pathname==='/api/v1/items'){
        const id=getRequired(url,'category_id')
        const source=XTREAM_SAMPLE.items[kind]
        items=normalizeItems(kind,id,source[id]??[])
      }else if(url.pathname==='/api/v1/details'){
        const id=getRequired(url,'id')
        if(kind==='series'){
          const source=XTREAM_SAMPLE.details[id]
          if(!source)return problem(404,'not_found')
          items={kind,id,seasons:normalizeSeriesSeasons(source)}
        }else{
          return problem(404,'not_found') // No hay fixtures get_vod_info.
        }
      }else{
        return problem(404,'not_found') // EPG ausente: nunca inventar programación.
      }
      const payload=JSON.stringify({data:items,mode:'synthetic'})
      if(Buffer.byteLength(payload)>MAX_BODY_BYTES)return problem(502,'response_too_large')
      return new Response(payload,{status:200,headers:HEADERS})
    }catch{
      return problem(502,'fixture_schema_error')
    }
  }
}
