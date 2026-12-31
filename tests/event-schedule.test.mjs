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
