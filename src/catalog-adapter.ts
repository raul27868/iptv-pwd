// D3.2: contratos de catálogo Xtream (datos NO confiables), sin red ni credenciales.
export type MediaKind='tv'|'vod'|'series'
export type CatalogCategory={id:string;name:string;kind:MediaKind}
export type CatalogItem={id:string;categoryId:string;kind:MediaKind;title:string;subtitle:string;detail:string}
export type CatalogEpisode={id:string;season:number;number:number;title:string}
export type CatalogSeason={number:number;episodes:CatalogEpisode[]}
export type CatalogState<T>={status:'idle'|'loading'|'ready'|'empty'|'error';items:T[];message:string}
const obj=(x:unknown):Record<string,unknown>|null=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:null
const safeText=(x:unknown)=>typeof x==='string'?x.trim().slice(0,180):''
const safeId=(x:unknown):string|null=>{
  const s=typeof x==='number'&&Number.isSafeInteger(x)&&x>=0?String(x):typeof x==='string'?x:''
  return /^\d{1,15}$/.test(s)?s:null
}
function array(input:unknown):Record<string,unknown>[]{
  if(!Array.isArray(input))throw new Error('schema: se esperaba una lista')
  if(input.length>50000)throw new Error('limit: colección excesiva')
  return input.map(obj).filter((x):x is Record<string,unknown>=>x!==null)
}
function validateKind(kind:MediaKind){
  if(kind!=='tv'&&kind!=='vod'&&kind!=='series')throw new Error('kind: tipo no admitido')
}
export function normalizeCategories(kind:MediaKind,input:unknown):CatalogCategory[]{
  validateKind(kind)
  const seen=new Set<string>()
  return array(input).flatMap(row=>{
    const id=safeId(row.category_id)
    if(id===null||seen.has(id))return []
    seen.add(id)
    return [{id,name:safeText(row.category_name)||'Sin nombre',kind}]
  })
}
export function normalizeItems(kind:MediaKind,categoryId:string,input:unknown):CatalogItem[]{
  validateKind(kind)
  if(safeId(categoryId)===null)throw new Error('category_id no válido')
  const seen=new Set<string>()
  return array(input).flatMap(row=>{
    const id=safeId(kind==='series'?row.series_id:row.stream_id)
    const actualCat=safeId(row.category_id)
    if(id===null||seen.has(id)||(actualCat!==null&&actualCat!==categoryId))return []
    seen.add(id)
    const title=safeText(row.name)||safeText(row.title)||'(Sin título)'
    const subtitle=kind==='tv'?'Canal de TV':kind==='vod'?'Película':'Serie'
    return [{id,categoryId,kind,title,subtitle,detail:subtitle+' · Ficha de catálogo. Sin reproducción en D3.2.'}]
  })
}
export function normalizeSeriesSeasons(input:unknown):CatalogSeason[]{
  const root=obj(input),episodes=root&&obj(root.episodes)
  if(!episodes)throw new Error('schema: episodios no disponibles')
  const seasons:CatalogSeason[]=[]
  for(const [key,value] of Object.entries(episodes)){
    const season=Number(key)
    if(!Number.isSafeInteger(season)||season<0||season>500||!Array.isArray(value))continue
    const seen=new Set<string>()
    const entries:CatalogEpisode[]=value.flatMap((element:unknown)=>{
      const row=obj(element)
      if(!row)return []
      const id=safeId(row.id)
      if(id===null||seen.has(id))return []
      seen.add(id)
      const n=Number(row.episode_num)
      const number=Number.isSafeInteger(n)&&n>=1?n:seen.size
      return [{id,season,number,title:safeText(row.title)||'Episodio '+number}]
    })
    seasons.push({number:season,episodes:entries.sort((a,b)=>a.number-b.number)})
  }
  return seasons.sort((a,b)=>a.number-b.number)
}
export function readyState<T>(items:T[]):CatalogState<T>{
  return {status:items.length?'ready':'empty',items,message:items.length?'Datos de demostración disponibles':'Esta categoría no contiene elementos.'}
}
export function errorState<T>():CatalogState<T>{
  return {status:'error',items:[],message:'No se han podido interpretar los datos de catálogo.'}
}
