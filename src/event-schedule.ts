// D2: normalización conservadora de eventos, derivada de la app Linux (Python).
// Sin fetch, URLs de reproducción, secretos, EPG artificial ni estado "En directo".
export type RawEvent = { name: string; stream_id: string; category_id: string; added?: string; num?: number }
export type ZoneSettings = { displayTimezone: string; datedSourceTimezone: string; compactSourceTimezone: string }
export const DEFAULT_ZONES: ZoneSettings = { displayTimezone: 'Europe/Madrid', datedSourceTimezone: 'UTC', compactSourceTimezone: 'America/New_York' }
export type Signal = { stream_id: string; num?: number; quality: string | null; language: string | null; added: string | null }
export type EventRow = {
  category_id: string; format: 'dated'|'time_only'|'espn_est'|'unparsed';
  match: string; home: string | null; away: string | null; competition: string | null;
  country: string | null; sport: string | null; event_type: string | null; platform: string | null;
  date: string | null; time: string | null; local_date: string | null; local_time: string | null;
  instant: number | null; date_confidence: 'declarada_por_proveedor'|'probable'|'alta'|'sin_determinar';
  date_source: string; source_timezone: string | null; timezone_confidence: string;
  warnings: string[]; streams: Signal[]; names_originales: string[];
  source_formats: string[]; cross_format_merged: boolean; original_event_count: number;
}
type Parsed = Pick<EventRow,'format'|'match'|'home'|'away'|'competition'|'country'|'sport'|'event_type'|'platform'|'date'|'time'|'date_source'> & { quality: string|null; language: string|null; explicitZone: 'EST'|'EDT'|null; warnings: string[] }

const fold=(s:string|null|undefined)=> (s??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
const leagueCountry: Record<string,string|null> = {
 'saudi pro league':'Saudi Arabia','saudi professional league':'Saudi Arabia','super lig':'Türkiye',
 'turkiye 1 lig':'Türkiye','2 bundesliga':'Germany','germany 2nd bundesliga':'Germany','3 liga':'Germany',
 'la liga':'Spain','laliga':'Spain','laliga smartbank':'Spain','laliga 2':'Spain','segunda division':'Spain',
 'liga mx femenil':'Mexico','womens super league':'England','the fa womens super league':'England',
 'ligue 1':'France','ligue 2':'France','serie a':null,'ekstraklasa':'Poland','i liga':'Poland',
 'eerste divisie':'Netherlands','primeira liga':'Portugal','lidom':'Dominican Republic','lbprc':'Puerto Rico',
 'championship':null,'bundesliga':null,'premier league':null
}
const hockey=['new york islanders','carolina hurricanes','calgary flames','philadelphia flyers','los angeles kings','san jose sharks']
const football=['perth glory','melbourne city fc','fortuna dusseldorf','viktoria koln','almeria','albacete','elche cf','sevilla fc','auckland fc','sydney fc']
const dateMonths: Record<string,number>={january:1,february:2,march:3,april:4,may:5,june:6,july:7,august:8,september:9,october:10,november:11,december:12}
function iso(y:number,m:number,d:number):string|null{
  const v=new Date(Date.UTC(y,m-1,d))
  return v.getUTCFullYear()===y && v.getUTCMonth()===m-1 && v.getUTCDate()===d ? [y,String(m).padStart(2,'0'),String(d).padStart(2,'0')].join('-') : null
}
function addedDate(raw:RawEvent,zone='UTC'):string|null{
  const value=raw.added??''
  if(!/^\d{1,12}$/.test(value))return null
  const n=Number(value)
  if(n<946684800||n>4102444800)return null
  return partsAt(n*1000,zone).date
}
function closestYear(month:number,day:number,anchor:string|null):string|null{
  if(!anchor)return null
  const y=Number(anchor.slice(0,4))
  const candidates=[y-1,y,y+1].map(year=>iso(year,month,day)).filter((v):v is string=>v!==null)
  candidates.sort((a,b)=>Math.abs(Date.parse(a)-Date.parse(anchor))-Math.abs(Date.parse(b)-Date.parse(anchor)))
  if(!candidates.length||Math.abs(Date.parse(candidates[0])-Date.parse(anchor))>60*86400000)return null
  return candidates[0]
}
function parse(raw:RawEvent):Parsed {
  const name=raw.name.trim()
  const common={platform:null,language:null,explicitZone:null,quality:null} as const
  const dated=name.match(/^(.+?)ⓧ:\s*(.+?)\s*\|\s*(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),\s*(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})\s+(\d{2}):(\d{2})$/)
  if(dated){
    const block=dated[2],chunks=block.split(' | '),match=chunks.pop()?.trim()??''
    const league=chunks.join(' | ')
    const place=league.includes(', ')?league.split(', ',2):[null,league.replace(/\s+\d+$/,'')]
    const month=dateMonths[dated[5].toLowerCase()],day=Number(dated[4]),year=Number(dated[6])
    const date=month?iso(year,month,day):null
    const hh=Number(dated[7]),mm=Number(dated[8])
    if(date&&hh<24&&mm<60){
      const names=match.split(/\s+vs\.?\s+/i)
      const weekday=new Intl.DateTimeFormat('en-US',{weekday:'long',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'))
      return {...common,format:'dated',match,home:names.length===2?names[0]:null,away:names.length===2?names[1]:null,
        competition:place[1]||null,country:place[0]||null,sport:'Fútbol',event_type:names.length===2?'partido':null,
        date,time:dated[7]+':'+dated[8],date_source:'provider_name',
        warnings:weekday===dated[3]?[]:['dia_semana_incoherente']}
    }
  }
  const compact=name.match(/^(\d{2}):(\d{2})\s*◘\s*(.+?)\s*◘\s*(.+?)\s*◘+\s*(SD)?\s*$/i)
  if(compact&&Number(compact[1])<24&&Number(compact[2])<60){
    const match=compact[3].trim(),teams=match.split(/\s+vs\.?\s+/i)
    return {...common,format:'time_only',match,home:teams.length===2?teams[0]:null,away:teams.length===2?teams[1]:null,
      competition:compact[4].trim(),country:null,sport:'Fútbol',event_type:teams.length===2?'partido':null,
      date:null,time:compact[1]+':'+compact[2],quality:compact[5]?.toUpperCase()??null,
      date_source:'missing',warnings:['fecha_no_indicada']}
  }
  const espn=name.match(/^(1[0-2]|0?[1-9]):([0-5]\d)\s+(AM|PM)\s+(EST|EDT)\s+(.+?)\s+(0?[1-9]|1[0-2])\/(0?[1-9]|[12]\d|3[01])\s+\[([^\[\]]{1,35})\]\s*$/i)
  if(espn){
    const month=Number(espn[6]),day=Number(espn[7])
    if(![2000,2001,2004].some(y=>iso(y,month,day)))return unknown(raw)
    const yearDate=closestYear(month,day,addedDate(raw))
    const language=/^En Espa(?:ñ|n)ol\s*[-–]\s*/i.test(espn[5])?'es':null
    const match=espn[5].replace(/^En Espa(?:ñ|n)ol\s*[-–]\s*/i,'').replace(/\s+\((?:Matchday|Fecha)\s*#?\d+\)\s*$/i,'').trim()
    const sides=match.split(/\s+vs\.?\s+/i)
    const home=sides.length===2?sides[0].replace(/^#\d+\s+/,''):null
    const away=sides.length===2?sides[1].replace(/^#\d+\s+/,''):null
    const cleaned=home&&away?home+' vs. '+away:match
    const f=fold(cleaned)
    let sport:string|null=null,type:string|null='otro'
    if(f.includes('world darts championship')){sport='Dardos';type='torneo'}
    else if(f.includes('grant thornton invitational')){sport='Golf';type='torneo'}
    else if(f.includes('press conference'))type='rueda_de_prensa'
    else if(['the pat mcafee show','the rich eisen show','the golics','espn fc','preview'].some(x=>f.includes(x))){type='programa';if(f.includes('espn fc'))sport='Fútbol'}
    else if(sides.length===2){
      type='partido'
      if(hockey.some(x=>fold(home).includes(x))&&hockey.some(x=>fold(away).includes(x)))sport='Hockey sobre hielo'
      else if(football.some(x=>fold(home).includes(x))&&football.some(x=>fold(away).includes(x)))sport='Fútbol'
    }
    const hour=Number(espn[1])%12+(espn[3].toUpperCase()==='PM'?12:0)
    return {...common,format:'espn_est',match:cleaned,home,away,competition:null,country:null,sport,event_type:type,
      date:yearDate,time:String(hour).padStart(2,'0')+':'+espn[2],
      platform:espn[8],language,explicitZone:espn[4].toUpperCase() as 'EST'|'EDT',
      date_source:yearDate?'mes_dia_ano_inferido_desde_added':'missing',
      warnings:yearDate?['ano_inferido_desde_added']:['ano_no_deducible_desde_added']}
  }
  return unknown(raw)
}
function unknown(raw:RawEvent):Parsed{
  return {format:'unparsed',match:raw.name,home:null,away:null,competition:null,country:null,sport:null,event_type:null,platform:null,
    date:null,time:null,date_source:'missing',quality:null,language:null,explicitZone:null,warnings:['nombre_no_interpretable']}
}
function partsAt(instant:number,zone:string){
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(instant))
  const dict=Object.fromEntries(parts.map(x=>[x.type,x.value]))
  return {date:dict.year+'-'+dict.month+'-'+dict.day,time:dict.hour+':'+dict.minute}
}
function timezoneOffset(instant:number,zone:string):number{
  const local=partsAt(instant,zone)
  return (Date.parse(local.date+'T'+local.time+':00Z')-Math.floor(instant/60000)*60000)/60000
}
function toInstant(date:string,time:string,zone:string):number{
  const naive=Date.parse(date+'T'+time+':00Z')
  let instant=naive-timezoneOffset(naive,zone)*60000
  instant=naive-timezoneOffset(instant,zone)*60000
  return instant
}
function attach(event:EventRow,sourceZone:string,displayZone:string){
  if(!event.date||!event.time)return
  const instant=sourceZone==='EST'||sourceZone==='EDT'
    ?Date.parse(event.date+'T'+event.time+':00Z')+(sourceZone==='EST'?300:240)*60000
    :toInstant(event.date,event.time,sourceZone)
  const local=partsAt(instant,displayZone)
  event.instant=instant;event.local_date=local.date;event.local_time=local.time
  event.source_timezone=sourceZone
  event.timezone_confidence=sourceZone==='EST'||sourceZone==='EDT'?'explicita_proveedor':'hipotesis_configurable'
}
function canonical(s:string){return fold(s).split(' ').filter(x=>!['fc','cf','fk','sc','sv','rks','1','de','club'].includes(x)).join(' ')}
function teamAlias(value:string){
  const normalized=fold(value)
  const aliases:Record<string,string>={
    'al ittihad jeddah':'al ittihad','al ahli jeddah':'al ahli',
    'ud almeria':'almeria','albacete balompie':'albacete'
  }
  return aliases[normalized]??normalized
}
function agree(a:string|null,b:string|null):boolean{
  if(!a||!b)return false
  const x=canonical(a),y=canonical(b)
  const left=teamAlias(a),right=teamAlias(b)
  return Boolean((x&&y&&(x===y||(Math.min(x.length,y.length)>=5&&(x.includes(y)||y.includes(x))))) || (left&&left===right))
}
function sameMatch(a:EventRow,b:EventRow){return agree(a.home,b.home)&&agree(a.away,b.away)}
function sortRows(items:EventRow[]){return items.sort((a,b)=>(a.instant??Infinity)-(b.instant??Infinity)||fold(a.match).localeCompare(fold(b.match)))}
export function normalizeEvents(records:RawEvent[],settings:ZoneSettings=DEFAULT_ZONES):EventRow[]{
  const safe=records.filter(r=>r&&typeof r.name==='string'&&/^\d+$/.test(String(r.stream_id))&&typeof r.category_id==='string')
  const rows:EventRow[]=[]
  for(const raw of safe){
    const p=parse(raw)
    let country=p.country??leagueCountry[fold(p.competition)]??null
    if(!country&&p.competition==='Bundesliga'&&/^Bundesliga \d+ⓧ:/.test(raw.name))country='Germany'
    const existing=p.format==='unparsed'?undefined:rows.find(e=>e.category_id===raw.category_id&&e.format===p.format&&e.date===p.date&&e.time===p.time&&
      fold(e.competition)===fold(p.competition)&&fold(e.match)===fold(p.match)&&fold(e.sport)===fold(p.sport))
    const added=/^\d{1,12}$/.test(raw.added??'')?raw.added??null:null
    if(existing){
      if(!existing.streams.some(s=>s.stream_id===String(raw.stream_id)))existing.streams.push({stream_id:String(raw.stream_id),num:raw.num,quality:p.quality,language:p.language,added})
      existing.names_originales.push(raw.name)
      if(p.format==='dated'&&p.date){
        const created=addedDate(raw,settings.datedSourceTimezone)
        if(created&&(Date.parse(created)-Date.parse(p.date))/86400000>7&&!existing.warnings.includes('fecha_muy_anterior_a_added'))
          existing.warnings.push('fecha_muy_anterior_a_added')
      }
      continue
    }
    const event:EventRow={
      category_id:raw.category_id,format:p.format,match:p.match,home:p.home,away:p.away,competition:p.competition,country,
      sport:p.sport,event_type:p.event_type,platform:p.platform,date:p.date,time:p.time,
      local_date:null,local_time:null,instant:null,
      date_confidence:p.format==='dated'?'declarada_por_proveedor':p.format==='espn_est'&&p.date?'probable':'sin_determinar',
      date_source:p.date_source,source_timezone:null,timezone_confidence:'hipotesis_configurable',warnings:[...p.warnings],
      streams:[{stream_id:String(raw.stream_id),num:raw.num,quality:p.quality,language:p.language,added}],
      names_originales:[raw.name],source_formats:[p.format],cross_format_merged:false,original_event_count:1
    }
    if(p.format==='dated'&&p.date&&p.time){
      attach(event,settings.datedSourceTimezone,settings.displayTimezone)
      const created=addedDate(raw,settings.datedSourceTimezone)
      if(created && (Date.parse(created)-Date.parse(p.date))/86400000>7)event.warnings.push('fecha_muy_anterior_a_added')
    }
    if(p.format==='espn_est'&&p.date&&p.time&&p.explicitZone)attach(event,p.explicitZone,settings.displayTimezone)
    rows.push(event)
  }
  const dated=rows.filter(e=>e.format==='dated'&&e.instant!==null)
  for(const e of rows.filter(r=>r.format==='time_only')){
    const raw= safe.filter(r=>e.streams.some(s=>s.stream_id===String(r.stream_id))&&r.category_id===e.category_id)
    const anchors=[...new Set(raw.map(r=>addedDate(r,settings.compactSourceTimezone)).filter((v):v is string=>v!==null))]
    if(anchors.length!==1||!e.time)continue
    e.date=anchors[0];e.date_source='inferencia_desde_added';e.date_confidence='probable'
    e.warnings=e.warnings.filter(w=>w!=='fecha_no_indicada').concat('fecha_inferida_no_confirmada')
    attach(e,settings.compactSourceTimezone,settings.displayTimezone)
    const candidates=dated.filter(d=>{
      if(d.category_id!==e.category_id||!sameMatch(d,e)||d.instant===null)return false
      const converted=partsAt(d.instant,settings.compactSourceTimezone)
      const minutes=(v:string)=>Number(v.slice(0,2))*60+Number(v.slice(3,5))
      const delta=Math.round((Date.parse(converted.date)-Date.parse(anchors[0]))/86400000)
      return delta>=-1&&delta<=2&&Math.abs(minutes(converted.time)-minutes(e.time!))<=10
    })
    const dates=[...new Set(candidates.map(d=>partsAt(d.instant!,settings.compactSourceTimezone).date))]
    if(dates.length===1){
      e.date=dates[0];e.date_confidence='alta';e.date_source='cruce_con_evento_fechado'
      e.warnings=e.warnings.filter(w=>w!=='fecha_inferida_no_confirmada')
      attach(e,settings.compactSourceTimezone,settings.displayTimezone)
      const countries=[...new Set(candidates.map(d=>d.country).filter(Boolean))]
      if(!e.country&&countries.length===1)e.country=countries[0]
    }
  }
  // Fusión prudente SOLO dentro de la misma categoría y coincidencia unívoca.
  const link=new Map<EventRow,EventRow[]>(),reverse=new Map<EventRow,EventRow[]>()
  for(const d of dated)for(const e of rows.filter(x=>x.format==='time_only')){
    if(e.category_id!==d.category_id||e.date_source!=='cruce_con_evento_fechado'||e.instant!==d.instant||!sameMatch(e,d))continue
    if(d.country&&e.country&&fold(d.country)!==fold(e.country))continue
    link.set(d,[...(link.get(d)??[]),e]);reverse.set(e,[...(reverse.get(e)??[]),d])
  }
  const used=new Set<EventRow>()
  for(const [d,matches] of link){
    if(matches.length!==1||reverse.get(matches[0])?.length!==1)continue
    const e=matches[0]
    d.streams=[...d.streams,...e.streams.filter(s=>!d.streams.some(x=>x.stream_id===s.stream_id))]
    d.names_originales.push(...e.names_originales)
    d.warnings=[...new Set([...d.warnings,...e.warnings])]
    d.source_formats=['dated','time_only'];d.cross_format_merged=true;d.original_event_count=2
    used.add(e)
  }
  return sortRows(rows.filter(r=>!used.has(r)))
}
export function filterEvents(rows:EventRow[],params:{day?:string;query?:string;country?:string;sport?:string;competition?:string;includeOld?:boolean}):EventRow[]{
  const query=fold(params.query??'')
  return sortRows(rows.filter(e=>
    (params.includeOld||!e.warnings.includes('fecha_muy_anterior_a_added'))&&
    (!params.day||e.local_date===params.day)&&
    (!params.country||params.country==='Todos'||(e.country??'Sin país')===params.country)&&
    (!params.sport||params.sport==='Todos'||(e.sport??'Sin identificar')===params.sport)&&
    (!params.competition||params.competition==='Todas'||(e.competition??'Sin competición')===params.competition)&&
    (!query||fold([e.match,e.home,e.away,e.competition,e.country].join(' ')).includes(query))
  ))
}
export function observation(e:EventRow){return e.date_confidence==='probable'?'Hora de emisión probable':''}
export function signalLabel(signal:Signal,index:number){
  return 'Emisión '+(index+1)+' · ID '+signal.stream_id+' · '+(signal.quality??'Calidad no indicada')+(signal.language==='es'?' · Español':'')
}
