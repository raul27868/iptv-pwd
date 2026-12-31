import { diagnoseXtream, type DiagnosticResult } from './xtream'
import './style.css'

type Tab = 'xtream' | 'video' | 'cast'
const tabs: { id: Tab; text: string }[] = [
  { id: 'xtream', text: '1 · Xtream' },
  { id: 'video', text: '2 · Vídeo' },
  { id: 'cast', text: '3 · Chromecast' },
]

const app = document.querySelector<HTMLDivElement>('#app')
if (!app) throw new Error('No se encontró el elemento #app')

const sections: Record<Tab, string> = {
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
      <h2>Reproducción real</h2>
      <span class="status">Sin probar</span>
    </div>
    <p>Primero un flujo HLS público autorizado; después HLS Xtream y MPEG-TS directo, separando errores de red, formato y códec.</p>
    <div class="player-placeholder" role="img" aria-label="Zona reservada para el reproductor de pruebas">
      <span class="play-symbol" aria-hidden="true">▷</span>
      <span>Reproductor pendiente del Hito 2</span>
    </div>
    <div class="checks">
      <div><span>HLS</span><strong>Sin probar</strong></div>
      <div><span>MPEG-TS directo</span><strong>Sin probar</strong></div>
      <div><span>Audio / vídeo / códecs</span><strong>Sin probar</strong></div>
    </div>
  `,
  cast: `
    <div class="section-heading">
      <h2>Google Cast</h2>
      <span class="status">Sin probar</span>
    </div>
    <p>Comprobaremos la detección de un Chromecast físico y la reproducción remota de un flujo HLS compatible desde Chrome Android.</p>
    <div class="placeholder">
      <div class="placeholder-label">Google Cast Web Sender SDK</div>
      <p>Integración pendiente del Hito 3. No se buscan receptores en esta versión.</p>
    </div>
    <div class="checks">
      <div><span>SDK Web Sender</span><strong>Sin probar</strong></div>
      <div><span>Detección receptor</span><strong>Sin probar</strong></div>
      <div><span>Reproducción en TV</span><strong>Sin probar</strong></div>
    </div>
  `,
}

function render(tab: Tab) {
  if (!app) return
  const secure = window.isSecureContext ? 'Sí' : 'No'
  const protocol = window.location.protocol === 'https:' ? 'HTTPS' : window.location.protocol.replace(':', '').toUpperCase()
  const network = navigator.onLine ? 'Navegador indica conexión' : 'Navegador indica sin conexión'
  app.innerHTML = `
    <main class="shell">
      <header class="top">
        <div class="brand-mark" aria-hidden="true">▶</div>
        <div class="brand-text"><p class="eyebrow">Prueba de viabilidad · Hito 0</p><h1>IPTV Web <span>Laboratorio</span></h1></div>
        <span class="version">v0.1.0</span>
      </header>
      <div class="intro">
        <h2>¿Es viable IPTV desde una PWA?</h2>
        <p>Vamos a comprobarlo con evidencia. Esta primera pantalla solo valida la interfaz y el despliegue: aún <strong>no consulta Xtream, no reproduce vídeo y no usa Cast</strong>.</p>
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
      <footer>No se solicitan ni almacenan credenciales. GitHub público · Cloudflare sirve exclusivamente la interfaz.</footer>
    </main>`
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
render('xtream')
window.addEventListener('online', () => render((app?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.dataset.tab ?? 'xtream') as Tab))
window.addEventListener('offline', () => render((app?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.dataset.tab ?? 'xtream') as Tab))
