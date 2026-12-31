import { mountEventAgenda } from './event-agenda'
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
  { id: 'tv-news', kind: 'tv', name: 'Informativos · Demo' },
  { id: 'tv-science', kind: 'tv', name: 'Ciencia · Demo' },
  { id: 'vod-fiction', kind: 'vod', name: 'Ficción · Demo' },
  { id: 'vod-doc', kind: 'vod', name: 'Documentales · Demo' },
  { id: 'series-drama', kind: 'series', name: 'Drama · Demo' },
  { id: 'series-science', kind: 'series', name: 'Ciencia · Demo' },
  { id: '226', kind: 'events', name: 'Categoría 226 · Fútbol (demo)' },
  { id: '330', kind: 'events', name: 'Categoría 330 · Multideporte (demo)' }
]
const entries: Entry[] = [
  { id: 't1', categoryId: 'tv-news', title: 'Canal Noticias Demo', subtitle: 'Canal de información', detail: 'Ficha ilustrativa. La EPG aún no está conectada.' },
  { id: 't2', categoryId: 'tv-news', title: 'Actualidad 24 Demo', subtitle: 'Informativos', detail: 'Canal ficticio. No hay URL de emisión.' },
  { id: 't3', categoryId: 'tv-science', title: 'Laboratorio TV', subtitle: 'Ciencia y tecnología', detail: 'Señal ficticia utilizada únicamente para navegación.' },
  { id: 'm1', categoryId: 'vod-fiction', title: 'El horizonte imaginario', subtitle: 'Largometraje · Ficción', detail: 'Sinopsis de ejemplo: una expedición descubre una señal misteriosa.' },
  { id: 'm2', categoryId: 'vod-doc', title: 'Océanos del futuro', subtitle: 'Documental · Naturaleza', detail: 'Ficha ficticia; próximamente detalles Xtream get_vod_info.' },
  { id: 's1', categoryId: 'series-drama', title: 'La estación', subtitle: 'Serie · 2 temporadas', detail: 'Exploración de temporadas y episodios simulados.', seasons: [
    { number: 1, episodes: ['El comienzo', 'Una nueva señal'] },
    { number: 2, episodes: ['El regreso', 'Otro horizonte'] }
  ] },
  { id: 's2', categoryId: 'series-science', title: 'Pequeños experimentos', subtitle: 'Serie · 1 temporada', detail: 'Serie de demostración.', seasons: [{ number: 1, episodes: ['Luz', 'Sonido', 'Movimiento'] }] },
  { id: 'e1', categoryId: '226', title: 'Equipo Azul vs Equipo Verde', subtitle: '18:30 · Liga de ejemplo · Fútbol', detail: 'Encuentro ficticio con hora declarada. Zona de visualización: Europe/Madrid.', signals: ['Emisión 1 · Calidad no indicada', 'Emisión 2 · Español'] },
  { id: 'e2', categoryId: '226', title: 'Atlético Demo vs Unión Demo', subtitle: '21:00 · Copa de ejemplo · Fútbol', detail: 'Hora ficticia probable inferida solo para demostrar el aviso.', signals: ['Emisión 1 · Calidad no indicada'], probable: true },
  { id: 'e3', categoryId: '330', title: 'Final de hockey de demostración', subtitle: '19:15 · Hockey hielo', detail: 'Evento multideporte ficticio; independiente de la categoría 226.', signals: ['Emisión 1 · Español'] },
  { id: 'e4', categoryId: '330', title: 'Torneo de golf de ejemplo', subtitle: '22:10 · Golf', detail: 'Evento ficticio de golf. No se combinan categorías.', signals: ['Emisión 1 · Calidad no indicada'] }
]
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
