import { DEFAULT_ZONES, filterEvents, normalizeEvents, observation, signalLabel, type EventRow, type ZoneSettings, type RawEvent } from './event-schedule.ts'
import { SAMPLE_EVENTS } from './event-samples.ts'

const esc=(x:string)=>x.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]??c))
type RealAgenda={records:RawEvent[];onSignal:(id:string)=>void}
export function mountEventAgenda(root:HTMLElement, categoryId:string, real?:RealAgenda):void{
  const host=root.querySelector<HTMLDivElement>('#event-agenda')
  if(!host)return
  const agendaHost = host
  const settings:ZoneSettings={...DEFAULT_ZONES}
  let day='',query='',country='Todos',competition='Todas',sport='Todos',selected='',includeOld=false
  let rows:EventRow[]=[]
  const sourceRecords=(real?.records??SAMPLE_EVENTS).filter(r=>r.category_id===categoryId)
  // Large provider lists remain fully searchable via Ver lista; cap the O(n²)
  // schedule normalizer on a phone and explicitly disclose the truncation.
  const records=real?sourceRecords.slice(0,3000):sourceRecords
  // Parse only when timezone settings change, not on every keystroke.
  let previousSettings=''
  function refresh(){
    const key=JSON.stringify(settings)
    if(key!==previousSettings){rows=normalizeEvents(records,settings);previousSettings=key}
  }
  function paint(){
    refresh()
    const days=[...new Set(rows.map(r=>r.local_date).filter((v):v is string=>Boolean(v)))].sort()
    if(day&&!days.includes(day))day='';if(!real&&!day)day=days[0]??''
    const choices=(values:string[],current:string)=>values.map(v=>'<option value="'+esc(v)+'"'+(v===current?' selected':'')+'>'+esc(v)+'</option>').join('')
    const filtered=filterEvents(rows,{day,query,country,competition,sport,includeOld})
    const item=rows.find(e=>e.streams.some(s=>s.stream_id===selected))
    const countryList=['Todos',...new Set(rows.map(r=>r.country??'Sin país'))]
    const competitions=['Todas',...new Set(rows.map(r=>r.competition??'Sin competición'))]
    const sports=['Todos',...new Set(rows.map(r=>r.sport??'Sin identificar'))]
    agendaHost.innerHTML=`
      <div class="agenda-header"><h3>Parrilla de eventos · ${esc(categoryId)}</h3><span class="status">${real?'Catálogo real':'DEMO · sin conexión'}</span></div>
      <p class="catalog-hint">Agenda cronológica, no EPG: sin duración ni estado «En directo». Zonas de origen provisionales; horas de visualización en ${esc(settings.displayTimezone)}.</p>
      <div class="agenda-settings">
        <label>Mostrar en<select id="agenda-display">${choices(['Europe/Madrid','UTC','America/New_York','Europe/London'],settings.displayTimezone)}</select></label>
        <label>Origen fecha completa<select id="agenda-dated">${choices(['UTC','Europe/Madrid','America/New_York'],settings.datedSourceTimezone)}</select></label>
        <label>Origen hora compacta<select id="agenda-compact">${choices(['America/New_York','UTC','Europe/Madrid'],settings.compactSourceTimezone)}</select></label>
      </div>
      <div class="agenda-filters">
        <label>Día<select id="agenda-day">${real?'<option value="">Todas las fechas</option>':''}${choices(days,day)}</select></label>
        <label>País<select id="agenda-country">${choices(countryList,country)}</select></label>
        <label>Competición<select id="agenda-competition">${choices(competitions,competition)}</select></label>
        <label>Deporte<select id="agenda-sport">${choices(sports,sport)}</select></label>
      </div>
      <label class="catalog-label" for="agenda-search">Buscar encuentro</label><input id="agenda-search" class="catalog-search" type="search" value="${esc(query)}" placeholder="Equipo, competición o país"/>
      <label class="agenda-toggle"><input id="agenda-old" type="checkbox" ${includeOld?'checked':''}/> Incluir registros antiguos</label>
      <p class="catalog-count">${filtered.length} eventos · ${rows.length} normalizados</p>
      ${records.length<sourceRecords.length?'<p class="catalog-hint">Parrilla limitada a las primeras 3.000 señales. Usa Ver lista para consultar todas.</p>':''}
      <div class="agenda-list">${filtered.map(e=>`<button class="agenda-event ${selected&&e.streams.some(s=>s.stream_id===selected)?'chosen':''}" data-event="${esc(e.streams[0].stream_id)}" type="button">
       <strong class="agenda-hour">${esc(e.local_time??'—')}</strong><span class="agenda-event-info"><strong>${esc(e.match)}</strong><small>${esc(e.competition??e.sport??'Sin competición')} · ${e.streams.length} señal(es)</small>${observation(e)?'<small class="catalog-probable">Hora de emisión probable</small>':''}</span></button>`).join('')||'<p class="catalog-empty">No hay eventos con esos filtros.</p>'}</div>
      ${item? `<section class="catalog-detail"><h4>Detalle del encuentro</h4><h3>${esc(item.match)}</h3>
        <p>${esc(item.local_date??'Fecha no determinada')} · ${esc(item.local_time??'Sin hora local')} · ${esc(item.sport??'Deporte sin identificar')}</p>
        <p>${esc(item.competition??'Competición sin identificar')} · ${esc(item.country??'Sin país')}.</p>
        <p>Confianza: ${esc(item.date_confidence)}. ${esc(observation(item))}</p>
        <p>Formatos: ${esc(item.source_formats.join(', '))}. Advertencias: ${esc(item.warnings.join(', ')||'Ninguna')}.</p>
        <h4>${real?'Señales · Abrir en VLC':'Alternativas de reproducción (demo)'}</h4><div class="catalog-signals">${item.streams.map((s,i)=>`<button type="button" data-signal="${esc(s.stream_id)}">${esc(signalLabel(s,i))}</button>`).join('')}</div>
        <p class="privacy-note">${real?'VLC abre la señal directamente desde el proveedor HTTP.':'Sin URLs privadas ni reproducción Xtream en D2.'}</p></section>` : ''}
      <p class="catalog-message" id="agenda-message" role="status" aria-live="polite"></p>`
    agendaHost.querySelectorAll<HTMLButtonElement>('[data-event]').forEach(button=>button.addEventListener('click',()=>{selected=button.dataset.event??'';paint();if(real)agendaHost.querySelector('.catalog-detail')?.scrollIntoView({block:'start',behavior:'smooth'})}))
    agendaHost.querySelectorAll<HTMLButtonElement>('[data-signal]').forEach(button=>button.addEventListener('click',()=>{if(real){real.onSignal(button.dataset.signal??'');return}const p=agendaHost.querySelector('#agenda-message');if(p)p.textContent='Señal ficticia: reproducción no disponible hasta integrar Xtream.'}))
    const bindSelect=(id:string,handler:(value:string)=>void)=>{
      agendaHost.querySelector<HTMLSelectElement>(id)?.addEventListener('change',e=>{handler((e.target as HTMLSelectElement).value);selected='';paint()})
    }
    bindSelect('#agenda-day',v=>{day=v})
    bindSelect('#agenda-country',v=>{country=v})
    bindSelect('#agenda-competition',v=>{competition=v})
    bindSelect('#agenda-sport',v=>{sport=v})
    bindSelect('#agenda-display',v=>{settings.displayTimezone=v;day=''})
    bindSelect('#agenda-dated',v=>{settings.datedSourceTimezone=v;day=''})
    bindSelect('#agenda-compact',v=>{settings.compactSourceTimezone=v;day=''})
    agendaHost.querySelector<HTMLInputElement>('#agenda-old')?.addEventListener('change',e=>{includeOld=(e.target as HTMLInputElement).checked;paint()})
    agendaHost.querySelector<HTMLInputElement>('#agenda-search')?.addEventListener('input',e=>{
      const input=e.target as HTMLInputElement
      const position=input.selectionStart??input.value.length
      query=input.value
      // Render completo reponiendo foco para uso de teclado móvil.
      paint()
      const newInput=agendaHost.querySelector<HTMLInputElement>('#agenda-search')
      newInput?.focus();newInput?.setSelectionRange(position,position)
    })
  }
  paint()
}
