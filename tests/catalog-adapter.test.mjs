import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizeCategories,normalizeItems,normalizeSeriesSeasons,readyState,errorState} from '../src/catalog-adapter.ts'
import {XTREAM_SAMPLE} from '../src/catalog-fixtures.ts'
test('categorías TV',()=>{assert.deepEqual(normalizeCategories('tv',XTREAM_SAMPLE.categories.tv).map(x=>x.id),['10','11'])})
test('categorías duplicadas e inválidas',()=>{assert.deepEqual(normalizeCategories('vod',[{category_id:'20',category_name:' Ficción '},{category_id:'20',category_name:'X'},{category_id:'abc'},{category_id:21}]).map(x=>x.name),['Ficción','Sin nombre'])})
test('TV películas y series',()=>{assert.equal(normalizeItems('tv','10',XTREAM_SAMPLE.items.tv['10']).length,2);assert.equal(normalizeItems('vod','20',XTREAM_SAMPLE.items.vod['20'])[0].id,'2001');assert.equal(normalizeItems('series','30',XTREAM_SAMPLE.items.series['30'])[0].id,'3001')})
test('no mezcla categorías',()=>{assert.deepEqual(normalizeItems('tv','10',[{stream_id:1,category_id:'11',name:'Otro'},{stream_id:2,category_id:'10',name:'Correcto'}]).map(x=>x.id),['2'])})
test('rechaza respuestas mal formadas',()=>{assert.throws(()=>normalizeCategories('tv',{}),/schema/);assert.throws(()=>normalizeItems('tv','bad',[]),/category_id/)})
test('omite URLs credenciales y duplicados',()=>{const r=normalizeItems('tv','10',[{stream_id:1,category_id:'10',name:'Demo',stream_url:'http://private',password:'secret'},{stream_id:1,category_id:'10',name:'Otro'}]);assert.equal(r.length,1);assert.equal(JSON.stringify(r).includes('secret'),false);assert.equal(JSON.stringify(r).includes('http://'),false)})
test('temporadas episodios y orden',()=>{const s=normalizeSeriesSeasons(XTREAM_SAMPLE.details['3001']);assert.deepEqual(s.map(x=>x.number),[1,2]);assert.equal(s[0].episodes[0].title,'El comienzo')})
test('episodios inexistentes',()=>{assert.throws(()=>normalizeSeriesSeasons({episodes:null}),/schema/)})
test('estados de catálogo',()=>{assert.equal(readyState([]).status,'empty');assert.equal(readyState([1]).status,'ready');assert.equal(errorState().status,'error')})
