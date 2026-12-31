import { mountCatalogExplorer } from './catalog-explorer'
import { mountXtreamReal } from './xtream-real'
import { mountCastLab } from './cast-lab'
import { createTsPlayer } from './ts-player'
import { createHlsPlayer } from './hls-player'
import { diagnoseXtream, type DiagnosticResult } from './xtream'
import './style.css'

const APP_VERSION = 'v0.6.1-poc.3'

type Tab = 'catalog' | 'real' | 'xtream' | 'video' | 'cast'
const tabs: { id: Tab; text: string }[] = [
  { id: 'catalog', text: 'Explorar' },
  { id: 'real', text: 'Xtream REAL · POC' },
  { id: 'xtream', text: '1 · Xtream' },
  { id: 'video', text: '2 · Vídeo' },
  { id: 'cast', text: '3 · Chromecast' },
]

const app = document.querySelector<HTMLDivElement>('#app')
if (!app) throw new Error('No se encontró el elemento #app')

const sections: Record<Tab, string> = {
  catalog: '<div id="catalog-explorer"></div>',
  real: '<div id="xtream-real"></div>',
  xtream: `
    <div class="section-heading">
      <h2>Acceso Xtream</h2>
      <span class="status">Diagnóstico disponible</span>
    </div>
    <p>Prueba real desde este navegador: autenticación y categorías de TV, sin intermediarios. CORS y fallos de red pueden producir errores indistinguibles.</p>
    <form id="xtream-form" class="xtream-form" autocomplete="off">
      <label for="server">Servidor Xtream (URL base, sin credenciales)</label>
      <input id="server" type="url" required placeholder="https://servidor.ejemplo:puerto" spellcheck="false" autocapitalize="off" autocomplete="off"/>
      <label for="user">Usuario</label>
      <input id="user" type="text" required autocomplete="off" autocapitalize="off" spellcheck="false"/>
      <label for="password">Contraseña</label>
      <input id="password" type="password" required autocomplete="off"/>
      <div class="form-actions"><button type="submit" class="primary" id="run-test">Probar conexión</button><button type="button" class="secondary" id="clear-test">Borrar datos</button></div>
    </form>
    <p class="privacy-note">Las credenciales permanecen en esta pestaña y no se guardan en Cloudflare, GitHub ni almacenamiento local. Xtream utiliza parámetros en la URL de sus solicitudes: podrían ser visibles en herramientas de red y en registros del proveedor. Haz pruebas solo con un servidor autorizado. No compartas capturas de la pestaña Red.</p>
    <div id="xtream-result" class="test-result" role="status" aria-live="polite">
      <div class="checks"><div><span>Conectividad, CORS y autenticación</span><strong>Sin probar</strong></div><div><span>Categorías</span><strong>Sin probar</strong></div></div>
    </div>
  `,
  video: `
    <div class="section-heading">
      <h2>Pruebas de reproducción</h2>
      <span class="status">HLS y TS disponibles</span>
    </div>
    <p>Dos experimentos independientes. HLS sigue funcionando con su fuente habitual; MPEG-TS reproduce directamente un segmento .ts HTTPS de referencia, sin utilizar hls.js para ese vídeo.</p>
    <h3 class="video-subtitle">A. HLS HTTPS · Hito 2 validado</h3>
    <div class="video-wrapper"><video id="hls-video" controls playsinline preload="none" aria-label="Vídeo de referencia HLS"></video></div>
    <div class="form-actions"><button class="primary" type="button" id="hls-start">Cargar HLS</button><button class="secondary" type="button" id="hls-stop">Detener HLS</button></div>
    <div id="hls-diagnostic" class="test-result" role="status" aria-live="polite"><p class="result-summary">Sin probar en esta sesión.</p></div>
    <h3 class="video-subtitle">B. MPEG-TS directo · Hito 2B</h3>
    <p>Para evitar CORS de un tercero desconocido, la PWA descubre un segmento .ts público en la misma fuente Mux que ya funciona con HLS. mpegts.js recibe únicamente la URL del .ts, no un manifiesto .m3u8.</p>
    <div class="video-wrapper"><video id="ts-video" controls playsinline preload="none" aria-label="Vídeo de referencia MPEG-TS directo"></video></div>
    <div class="form-actions"><button class="primary" type="button" id="ts-start">Cargar MPEG-TS</button><button class="secondary" type="button" id="ts-stop">Detener TS</button></div>
    <div id="ts-diagnostic" class="test-result" role="status" aria-live="polite"><p class="result-summary">Sin probar.</p></div>
    <p class="privacy-note">La prueba TS utiliza un segmento finito (duración variable), no una emisión IPTV en directo. La playlist solo sirve para localizar el segmento .ts; su reproducción es directa mediante mpegts.js. No valida tu servidor Xtream HTTP. No incluye credenciales.</p>
  `,
  cast: `
    <div class="section-heading"><h2>Google Cast · Hito 3</h2><span class="status">Prueba disponible</span></div>
    <p>Selecciona un Chromecast o televisor compatible con Google Cast y envíale el HLS HTTPS público de referencia. El receptor obtiene el vídeo directamente de internet; el móvil no retransmite ni transcodifica.</p>
    <div class="cast-actions">
      <div id="cast-launcher" class="cast-launcher-slot" aria-label="Selección de dispositivo Cast"></div>
      <button class="primary" type="button" id="cast-send" disabled>Enviar HLS a la TV</button>
      <button class="secondary" type="button" id="cast-disconnect" disabled>Desconectar</button>
    </div>
    <div id="cast-diagnostic" class="test-result" role="status" aria-live="polite">
      <p class="result-summary">Cargando Google Cast Web Sender SDK…</p>
    </div>
    <div class="checks">
      <div><span>SDK Web Sender</span><strong>Comprobando…</strong></div>
      <div><span>Dispositivo Google Cast</span><strong>Selección manual pendiente</strong></div>
      <div><span>Reproducción en TV</span><strong>Sin probar</strong></div>
    </div>
    <p class="privacy-note">Usa Chrome compatible con Cast y la misma red Wi-Fi que el receptor. Para seleccionar dispositivo, utiliza el icono Cast que aparecerá cuando el SDK esté listo y existan receptores. La prueba no usa Xtream, credenciales ni contenido HTTP.</p>
  `,
}

let stopVideo: (() => void) | null = null

function render(tab: Tab) {
  stopVideo?.()
  stopVideo = null
  if (!app) return
  const secure = window.isSecureContext ? 'Sí' : 'No'
  const protocol = window.location.protocol === 'https:' ? 'HTTPS' : window.location.protocol.replace(':', '').toUpperCase()
  const network = navigator.onLine ? 'Navegador indica conexión' : 'Navegador indica sin conexión'
  app.innerHTML = `
    <main class="shell">
      <header class="top">
        <div class="brand-mark" aria-hidden="true">▶</div>
        <div class="brand-text"><p class="eyebrow">IPTV Android · POC desde v0.6.1</p><h1>IPTV Web <span>Laboratorio</span></h1></div>
        <span class="version">${APP_VERSION}</span>
      </header>
      <div class="intro">
        <h2>¿Es viable IPTV desde una PWA?</h2>
        <p>POC sobre v0.6.1: la pestaña Xtream REAL consulta el catálogo por Worker HTTPS. Explorar conserva datos sintéticos; vídeo y Cast son pruebas separadas.</p>
      </div>
      <nav class="tabs" aria-label="Áreas de diagnóstico" role="tablist">
        ${tabs.map(item => `<button type="button" class="tab ${item.id === tab ? 'active' : ''}" id="tab-${item.id}" role="tab" aria-selected="${item.id === tab}" aria-controls="test-panel" data-tab="${item.id}">${item.text}</button>`).join('')}
      </nav>
      <section id="test-panel" class="panel" role="tabpanel" aria-labelledby="tab-${tab}">
        ${sections[tab]}
      </section>
      <section class="environment" aria-label="Contexto del navegador">
        <h2>Contexto del navegador <small>(informativo, no son pruebas IPTV)</small></h2>
        <dl>
          <div><dt>Protocolo</dt><dd>${protocol}</dd></div>
          <div><dt>Contexto seguro</dt><dd>${secure}</dd></div>
          <div><dt>Red</dt><dd>${network}</dd></div>
        </dl>
      </section>
      <footer>Almacenamiento cifrado opcional en el Android; el Worker no guarda credenciales. Tramo Xtream HTTP sin cifrar.</footer>
    </main>`
  if (tab === 'catalog') mountCatalogExplorer(app)
  if (tab === 'real') mountXtreamReal(app)
  if (tab === 'xtream') {
    const form = app.querySelector<HTMLFormElement>('#xtream-form')
    const output = app.querySelector<HTMLDivElement>('#xtream-result')
    const clear = app.querySelector<HTMLButtonElement>('#clear-test')
    const btn = app.querySelector<HTMLButtonElement>('#run-test')
    const server = app.querySelector<HTMLInputElement>('#server')
    const user = app.querySelector<HTMLInputElement>('#user')
    const password = app.querySelector<HTMLInputElement>('#password')
    let busy = false
    const renderResult = (result: DiagnosticResult) => {
      if (!output) return
      output.replaceChildren()
      const heading = document.createElement('p')
      heading.className = 'result-summary'
      heading.textContent = result.summary
      output.append(heading)
      const table = document.createElement('div')
      table.className = 'checks'
      for (const item of result.items) {
        const line = document.createElement('div')
        const label = document.createElement('span')
        const value = document.createElement('strong')
        value.className = 'result-' + item.status
        label.textContent = item.label
        value.textContent = item.value
        line.append(label, value)
        table.append(line)
      }
      output.append(table)
      if (result.elapsedMs !== undefined) {
        const footer = document.createElement('p')
        footer.className = 'elapsed'
        footer.textContent = 'Duración: ' + result.elapsedMs + ' ms. No copies URLs ni credenciales del inspector de red.'
        output.append(footer)
      }
    }
    form?.addEventListener('submit', async event => {
      event.preventDefault()
      if (busy || !server || !user || !password || !output || !btn) return
      busy = true
      btn.disabled = true
      btn.textContent = 'Comprobando…'
      output.textContent = 'Consultando el servidor desde este navegador…'
      try {
        const result = await diagnoseXtream(server.value, user.value, password.value)
        renderResult(result)
      } finally {
        busy = false
        btn.disabled = false
        btn.textContent = 'Probar conexión'
      }
    })
    clear?.addEventListener('click', () => {
      form?.reset()
      if (output) output.textContent = 'Sin probar.'
      server?.focus()
    })
  }
  if (tab === 'video') {
    const video = app.querySelector<HTMLVideoElement>('#hls-video')
    const output = app.querySelector<HTMLDivElement>('#hls-diagnostic')
    const startButton = app.querySelector<HTMLButtonElement>('#hls-start')
    const stopButton = app.querySelector<HTMLButtonElement>('#hls-stop')
    if (video && output) {
      const diagnosticOutput = output
      let player: ReturnType<typeof createHlsPlayer> | null = null
      function show(status: string, detail: string, kind: string) {
        diagnosticOutput.replaceChildren()
        const h = document.createElement('p')
        const p = document.createElement('p')
        h.className = 'result-summary result-' + kind
        h.textContent = status
        p.className = 'elapsed'
        p.textContent = detail
        diagnosticOutput.append(h, p)
      }
      function stop() {
        player?.destroy()
        player = null
        show('Detenido', 'Reproductor liberado. Puedes iniciar otra prueba.', 'info')
      }
      stopVideo = () => { player?.destroy(); player = null }
      startButton?.addEventListener('click', async () => {
        stopVideo?.()
        player = createHlsPlayer(video, result => show(result.status, result.detail, result.kind))
        startButton.disabled = true
        try { await player.start() }
        catch { show('Error al preparar HLS', 'Error interno del reproductor. No se enviaron credenciales.', 'error') }
        finally { startButton.disabled = false }
      })
      stopButton?.addEventListener('click', stop)
    }
  }
  if (tab === 'video') {
    const video = app.querySelector<HTMLVideoElement>('#ts-video')
    const output = app.querySelector<HTMLDivElement>('#ts-diagnostic')
    const start = app.querySelector<HTMLButtonElement>('#ts-start')
    const stop = app.querySelector<HTMLButtonElement>('#ts-stop')
    if (video && output) {
      const resultBox = output
      let player: ReturnType<typeof createTsPlayer> | null = null
      function report(status: string, detail: string, kind: string) {
        resultBox.replaceChildren()
        const h = document.createElement('p')
        const p = document.createElement('p')
        h.className = 'result-summary result-' + kind
        h.textContent = status
        p.className = 'elapsed'
        p.textContent = detail
        resultBox.append(h, p)
      }
      const previousStop = stopVideo
      function destroy() { player?.destroy(); player = null }
      stopVideo = () => { previousStop?.(); destroy() }
      start?.addEventListener('click', () => {
        destroy()
        player = createTsPlayer(video, result => report(result.status, result.detail, result.kind))
        player.start()
      })
      stop?.addEventListener('click', () => {
        destroy()
        report('Detenido', 'Reproductor MPEG-TS liberado.', 'info')
      })
    }
  }
  if (tab === 'cast') mountCastLab(app)
  app.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach(button => {
    button.addEventListener('click', () => render(button.dataset.tab as Tab))
    button.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      const index = tabs.findIndex(item => item.id === button.dataset.tab)
      const next = tabs[(index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length]
      render(next.id)
      app?.querySelector<HTMLButtonElement>(`[data-tab="${next.id}"]`)?.focus()
    })
  })
}
render('catalog')
window.addEventListener('online', () => render((app?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.dataset.tab ?? 'xtream') as Tab))
window.addEventListener('offline', () => render((app?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.dataset.tab ?? 'xtream') as Tab))
