import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizeEvents,filterEvents,observation,signalLabel} from '../src/event-schedule.ts'
import {SAMPLE_EVENTS} from '../src/event-samples.ts'

test('226: señales de ambas variantes con fecha corroborada, categorías separadas', () => {
  const events=normalizeEvents(SAMPLE_EVENTS)
  const blue=events.find(e=>e.category_id==='226'&&e.match.includes('Equipo Azul'))
  assert.ok(blue)
  assert.equal(blue.streams.length,4)
  assert.equal(blue.cross_format_merged,true)
  assert.equal(blue.local_time,'19:30')
  assert.equal(blue.local_date,'2026-12-11')
  assert.equal(observation(blue),'')
  assert.ok(!blue.streams.some(x=>x.stream_id.startsWith('3')))
  assert.equal(events.filter(x=>x.category_id==='330').every(e=>e.streams.every(s=>s.stream_id.startsWith('3'))),true)
})
test('226: fecha probable desde added conserva advertencia',()=>{
  const e=normalizeEvents(SAMPLE_EVENTS.filter(r=>r.category_id==='226')).find(x=>x.match.includes('Atlético Demo'))
  assert.ok(e)
  assert.equal(e.date_confidence,'probable')
  assert.equal(observation(e),'Hora de emisión probable')
  assert.equal(e.warnings.includes('fecha_inferida_no_confirmada'),true)
})
test('330: EST fijo atraviesa medianoche en Madrid, independiente de zona compacta',()=>{
  const e=normalizeEvents(SAMPLE_EVENTS,{displayTimezone:'Europe/Madrid',datedSourceTimezone:'UTC',compactSourceTimezone:'Asia/Riyadh'})
    .find(x=>x.match.includes('New York Islanders'))
  assert.ok(e)
  assert.equal(e.local_date,'2026-12-12')
  assert.equal(e.local_time,'00:30')
  assert.equal(e.source_timezone,'EST')
  assert.equal(e.streams.length,2)
  assert.equal(observation(e),'Hora de emisión probable')
})
test('330: idioma español agrupado y deportes clasificables',()=>{
  const rows=normalizeEvents(SAMPLE_EVENTS.filter(r=>r.category_id==='330'))
  const e=rows.find(x=>x.match.includes('Almería'))
  assert.ok(e)
  assert.equal(e.streams.length,2)
  assert.equal(e.streams.some(s=>s.language==='es'),true)
  assert.ok(signalLabel(e.streams.find(s=>s.language==='es'),1).includes('Español'))
  assert.equal(rows.find(x=>x.match.includes('Thornton'))?.sport,'Golf')
  assert.equal(rows.find(x=>x.match.includes('Darts'))?.sport,'Dardos')
  assert.equal(rows.find(x=>x.match.includes('Grand Canyon'))?.sport,null)
  assert.equal(filterEvents(rows,{sport:'Sin identificar'}).some(x=>x.match.includes('Grand Canyon')),true)
})
test('sin inferencias sin added y sin inventar fecha por nombre desconocido',()=>{
  const raw={name:'9:30 PM EST Los Angeles Kings vs. San Jose Sharks 12/11 [ESPN+]',stream_id:'999',category_id:'330'}
  const x=normalizeEvents([raw])[0]
  assert.equal(x.date,null)
  assert.equal(x.local_date,null)
  assert.equal(x.date_confidence,'sin_determinar')
})
test('categoría distinta no consolida señales',()=>{
  const raw={name:'12:00 ◘ Equipo A vs. Equipo B ◘ La Liga ◘',added:'1796992321'}
  const r=normalizeEvents([{...raw,stream_id:'10',category_id:'226'},{...raw,stream_id:'11',category_id:'330'}])
  assert.equal(r.length,2)
  assert.equal(r[0].streams.length,1)
  assert.equal(r[1].streams.length,1)
})


test('paridad Linux: compacto anclado en zona de origen y cruce de fecha posterior',()=>{
  const added='1796992321'
  const sample=[
    {name:'La Liga 01ⓧ: Elche CF vs. Sevilla FC | Saturday, 12 December 2026 20:00',stream_id:'100',category_id:'226',added},
    {name:'15:00 ◘ Elche vs. Sevilla ◘ LaLiga ◘◘',stream_id:'101',category_id:'226',added}
  ]
  const events=normalizeEvents(sample)
  assert.equal(events.length,1)
  assert.equal(events[0].cross_format_merged,true)
  assert.equal(events[0].date,'2026-12-12')
  assert.equal(events[0].local_time,'21:00')
  assert.deepEqual(events[0].streams.map(s=>s.stream_id),['100','101'])
})
test('paridad Linux: fechas antiguas se marcan y se ocultan por defecto',()=>{
  const rows=normalizeEvents([{name:'Football Event 10ⓧ: Poland, Ekstraklasa | RKS Radomiak Radom vs. Wisla Plock | Monday, 27 October 2025 18:00',stream_id:'140',category_id:'226',added:'1796992321'}])
  assert.equal(rows[0].warnings.includes('fecha_muy_anterior_a_added'),true)
  assert.equal(filterEvents(rows,{}).length,0)
  assert.equal(filterEvents(rows,{includeOld:true}).length,1)
})
test('paridad Linux: alias explícitos de equipos sin cruzar categorías',()=>{
  const rows=normalizeEvents([
    {name:'Football Event 11ⓧ: Saudi Arabia, Saudi Professional Leaguee | Al Ittihad Jeddah vs. Al Ahli Jeddah | Friday, 11 December 2026 17:30',stream_id:'201',category_id:'226',added:'1796992321'},
    {name:'12:30 ◘ Al Ittihad vs. Al-Ahli ◘ Saudi Pro League ◘',stream_id:'202',category_id:'226',added:'1796992321'}
  ])
  assert.equal(rows.length,1)
  assert.equal(rows[0].streams.length,2)
  assert.equal(rows[0].cross_format_merged,true)
})
test('paridad Linux: anomalías sin formato siguen siendo señales independientes',()=>{
  const rows=normalizeEvents([
    {name:'-= Live During Events Only =-',stream_id:'101',category_id:'330'},
    {name:'-= Live During Events Only =-',stream_id:'102',category_id:'330'}
  ])
  assert.equal(rows.length,2)
  assert.ok(rows.every(e=>e.format==='unparsed'))
})
test('paridad Linux: rango anual ESPN cruza diciembre a enero y EDT es fijo',()=>{
  const added=String(Date.parse('2026-12-31T16:00:00Z')/1000)
  const rows=normalizeEvents([
    {name:'8:00 PM EST Demo Preview 01/01 [ESPN+]',stream_id:'510',category_id:'330',added},
    {name:'6:30 PM EDT New York Islanders vs. Carolina Hurricanes 12/11 [ESPN+]',stream_id:'511',category_id:'330',added:'1796992321'}
  ])
  assert.equal(rows.find(e=>e.streams[0].stream_id==='510')?.date,'2027-01-01')
  assert.equal(rows.find(e=>e.streams[0].stream_id==='511')?.local_time,'23:30')
})
test('paridad Linux: competencia no inequívoca no infiere país',()=>{
  const rows=normalizeEvents([{name:'12:00 ◘ Equipo A vs. Equipo B ◘ Premier League ◘',stream_id:'501',category_id:'226',added:'1796992321'}])
  assert.equal(rows[0].country,null)
})
