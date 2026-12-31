import { mountEventAgenda } from './event-agenda'
import { XTREAM_SAMPLE } from './catalog-fixtures'
import { normalizeCategories, normalizeItems, normalizeSeriesSeasons } from './catalog-adapter'
// D1: interfaz táctil con datos sintéticos, sin solicitudes de red ni secretos.
type Kind = 'tv' | 'vod' | 'series' | 'events'
type Category = { id: string; kind: Kind; name: string }
type Entry = { id: string; categoryId: string; title: string; subtitle: string; detail: string; seasons?: { number: number; episodes: string[] }[]; signals?: string[]; probable?: boolean }
const kinds: { id: Kind; label: string; icon: string }[] = [
  { id: 'tv', label: 'TV', icon: '▣' },
  { id: 'vod', label: 'Películas', icon: '▸' },
  { id: 'series', label: 'Series', icon: '▤' },
  { id: 'events', label: 'Eventos', icon: '◷' }
]
const categories: Category[] = [
  ...(['tv','vod','series'] as const).flatMap(kind=>normalizeCategories(kind,XTREAM_SAMPLE.categories[kind]).map(c=>({...c}))),
  { id: '226', kind: 'events', name: 'Categoría 226 · Fútbol (demo)' },
  { id: '330', kind: 'events', name: 'Categoría 330 · Multideporte (demo)' },
]
const entries: Entry[] = (['tv','vod','series'] as const).flatMap(kind=>
  normalizeCategories(kind,XTREAM_SAMPLE.categories[kind]).flatMap(category=>{
    const source=XTREAM_SAMPLE.items[kind] as Record<string,unknown>
    return normalizeItems(kind,category.id,source[category.id] ?? []).map(item=>{
      const details=XTREAM_SAMPLE.details as Record<string,unknown>
      const seasons=item.kind==='series' ? (()=>{
        try{return normalizeSeriesSeasons(details[item.id]).map(s=>({number:s.number,episodes:s.episodes.map(e=>e.title)}))}
        catch{return []}
      })() : undefined
      return {id:item.id,categoryId:item.categoryId,title:item.title,subtitle:item.subtitle,detail:item.detail,seasons}
    })
  })
)
function esc(value: string): string {
  return value.replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[ch] || ch)
}
export function mountCatalogExplorer(root: HTMLElement): void {
  const panel = root.querySelector<HTMLDivElement>('#catalog-explorer')
  if (!panel) return
  const host = panel
  let kind: Kind = 'tv'
  let categoryId = 'tv-news'
  let selected = ''
  let query = ''
  let season = 1

  function paint() {
    const groups = categories.filter(c => c.kind === kind)
    const category = groups.find(c => c.id === categoryId) ?? groups[0]
    categoryId = category.id
    const all = kind==='events' ? [] : entries.filter(e => e.categoryId === categoryId)
    const filtered = all.filter(e => (e.title+' '+e.subtitle).toLocaleLowerCase('es').includes(query.toLocaleLowerCase('es')))
    const item = all.find(e => e.id === selected)
    host.innerHTML = `
      <div class="section-heading"><h2>Explorador Xtream</h2><span class="status">DEMO · sin conexión</span></div>
      <p class="catalog-hint">Datos sintéticos para probar la navegación móvil. No se consulta el proveedor ni se guardan credenciales.</p>
      <nav class="catalog-kind-tabs" aria-label="Tipo de contenido">
        ${kinds.map(k => `<button type="button" class="catalog-kind ${k.id === kind ? 'current' : ''}" data-kind="${k.id}" aria-pressed="${k.id===kind}"><span aria-hidden="true">${k.icon}</span>${k.label}</button>`).join('')}
      </nav>
      <label class="catalog-label" for="catalog-category">Categoría</label>
      <select id="catalog-category" class="catalog-select">
        ${groups.map(c => `<option value="${esc(c.id)}" ${c.id === categoryId?'selected':''}>${esc(c.name)}</option>`).join('')}
      </select>
      ${kind==='events' ? '' : '<label class="catalog-label" for="catalog-search">Buscar en esta categoría</label>'}
      ${kind==='events' ? '' : `<input id="catalog-search" class="catalog-search" type="search" autocomplete="off" placeholder="Buscar por nombre…" value="${esc(query)}"/>`}
      ${kind==='events' ? '' : `<p class="catalog-count">${filtered.length} elementos · ${esc(category.name)}</p>`}
      ${kind==='events' ? '' : `<div class="catalog-items" id="catalog-items">
       ${filtered.length ? filtered.map(e => `<button type="button" data-item="${esc(e.id)}" class="catalog-item ${e.id===selected?'chosen':''}" aria-pressed="${e.id===selected}">
         <span class="catalog-item-text"><strong>${esc(e.title)}</strong><small>${esc(e.subtitle)}</small></span><span class="catalog-chevron" aria-hidden="true">›</span>
       </button>`).join('') : '<p class="catalog-empty">No hay coincidencias en esta categoría.</p>'}
      </div>`}
      ${item && item.categoryId === categoryId ? `
        <section class="catalog-detail" aria-label="Detalle de la selección">
          <h3>${esc(item.title)}</h3><p>${esc(item.detail)}</p>
          ${item.probable ? '<p class="catalog-probable">Observaciones: Hora de emisión probable</p>' : ''}
          ${item.signals ? `<h4>Señales disponibles (demo)</h4><div class="catalog-signals">${item.signals.map((s,i)=>`<button type="button" data-signal="${i}">${esc(s)}</button>`).join('')}</div>` : ''}
          ${item.seasons ? `<label class="catalog-label" for="catalog-season">Temporada</label>
            <select class="catalog-select" id="catalog-season">${item.seasons.map(s=>`<option value="${s.number}" ${s.number===season?'selected':''}>Temporada ${s.number}</option>`).join('')}</select>
            <div class="catalog-episodes">${(item.seasons.find(s=>s.number===season)??item.seasons[0]).episodes.map((e,i)=>`<button type="button" data-episode="${i}">Episodio ${i+1} · ${esc(e)}</button>`).join('')}</div>` : ''}
          <p class="privacy-note">La reproducción real queda deshabilitada hasta resolver el acceso Xtream y las URL de medios.</p>
        </section>` : ''}
      ${kind==='events' ? '<div id="event-agenda"></div>' : ''}
      <p id="catalog-message" class="catalog-message" role="status" aria-live="polite"></p>
    `
    if (kind==='events') mountEventAgenda(root,categoryId)
    host.querySelectorAll<HTMLButtonElement>('[data-kind]').forEach(button => button.addEventListener('click', () => {
      kind = button.dataset.kind as Kind
      categoryId = categories.find(c=>c.kind===kind)?.id ?? categoryId
      selected=''; query=''; season=1; paint()
    }))
    host.querySelector<HTMLSelectElement>('#catalog-category')?.addEventListener('change', event => {
      categoryId = (event.target as HTMLSelectElement).value
      selected='';query='';season=1;paint()
    })
    host.querySelector<HTMLInputElement>('#catalog-search')?.addEventListener('input', event => {
      const field=event.target as HTMLInputElement
      const position=field.selectionStart
      query=field.value
      // Actualizar únicamente la lista evita perder el foco y el teclado en Android.
      const currentItems = entries.filter(e=>e.categoryId===categoryId && (e.title+' '+e.subtitle).toLocaleLowerCase('es').includes(query.toLocaleLowerCase('es')))
      const count=host.querySelector<HTMLParagraphElement>('.catalog-count')
      if(count) count.textContent=`${currentItems.length} elementos · ${category.name}`
      const list=host.querySelector<HTMLDivElement>('#catalog-items')
      if(list) {
        list.querySelectorAll<HTMLButtonElement>('[data-item]').forEach(b=>b.remove())
        list.innerHTML=currentItems.map(e=>`<button type="button" data-item="${esc(e.id)}" class="catalog-item ${e.id===selected?'chosen':''}"><span class="catalog-item-text"><strong>${esc(e.title)}</strong><small>${esc(e.subtitle)}</small></span><span class="catalog-chevron" aria-hidden="true">›</span></button>`).join('') || '<p class="catalog-empty">No hay coincidencias en esta categoría.</p>'
        list.querySelectorAll<HTMLButtonElement>('[data-item]').forEach(b=>b.addEventListener('click',()=>{selected=b.dataset.item??'';paint()}))
      }
      field.setSelectionRange(position ?? query.length, position ?? query.length)
    })
    host.querySelectorAll<HTMLButtonElement>('[data-item]').forEach(button=>button.addEventListener('click',()=>{selected=button.dataset.item??'';season=1;paint()}))
    host.querySelector<HTMLSelectElement>('#catalog-season')?.addEventListener('change',event=>{season=Number((event.target as HTMLSelectElement).value);paint()})
    const message = host.querySelector<HTMLParagraphElement>('#catalog-message')
    host.querySelectorAll<HTMLButtonElement>('[data-signal],[data-episode]').forEach(button=>button.addEventListener('click',()=>{
      if(message)message.textContent='Selección de demostración. La reproducción Xtream real se incorporará en otra fase.'
    }))
  }
  paint()
}
