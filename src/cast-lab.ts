import { HLS_TEST_URL } from './hls-player'

// Tipos estructurales mínimos del SDK externo; no requiere dependencias npm.
type CastSession = {
  loadMedia(request: object): Promise<unknown>
}
type CastContext = {
  setOptions(options: { receiverApplicationId: string; autoJoinPolicy?: string }): void
  getCurrentSession(): CastSession | null
  endCurrentSession(stopCasting: boolean): void
  addEventListener(type: string, callback: () => void): void
  removeEventListener(type: string, callback: () => void): void
}
type CastGlobals = Window & {
  __onGCastApiAvailable?: (available: boolean) => void
  cast?: { framework: {
    CastContext: { getInstance(): CastContext }
    CastContextEventType: { SESSION_STATE_CHANGED: string; CAST_STATE_CHANGED: string }
  } }
  chrome?: { cast: {
    media: {
      DEFAULT_MEDIA_RECEIVER_APP_ID: string
      MediaInfo: new (url: string, contentType: string) => object
      LoadRequest: new (mediaInfo: object) => object
    }
    AutoJoinPolicy?: { ORIGIN_SCOPED: string }
  } }
}
const castWindow = window as CastGlobals
let loadPromise: Promise<boolean> | null = null

function sdk() {
  const framework = castWindow.cast?.framework
  const chromeCast = castWindow.chrome?.cast
  if (!framework || !chromeCast) return null
  return { framework, chromeCast, context: framework.CastContext.getInstance() }
}

function ensureCastSdk(): Promise<boolean> {
  if (loadPromise) return loadPromise
  loadPromise = new Promise<boolean>(resolve => {
    if (sdk()) { resolve(true); return }
    // El callback debe estar registrado ANTES de insertar el script.
    castWindow.__onGCastApiAvailable = available => {
      if (!available || !sdk()) { resolve(false); return }
      resolve(true)
    }
    const script = document.createElement('script')
    script.src = 'https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1'
    script.async = true
    script.onerror = () => resolve(false)
    document.head.append(script)
  })
  return loadPromise
}

function errorCode(error: unknown): string {
  // No exponer URLs, datos del receptor ni objetos de error completos.
  if (typeof error === 'string') return /^[A-Z_]{1,60}$/.test(error) ? error : 'desconocido'
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = String(error.code)
    if (/^[A-Z_]{1,60}$/.test(code)) return code
  }
  return 'desconocido'
}

export function mountCastLab(root: HTMLElement): void {
  const launch = root.querySelector<HTMLDivElement>('#cast-launcher')
  const output = root.querySelector<HTMLDivElement>('#cast-diagnostic')
  const send = root.querySelector<HTMLButtonElement>('#cast-send')
  const disconnect = root.querySelector<HTMLButtonElement>('#cast-disconnect')
  if (!launch || !output || !send || !disconnect) return
  const resultBox = output
  const sendButton = send
  const disconnectButton = disconnect
  let active = true

  function report(status: string, detail: string, kind: 'info' | 'ok' | 'error') {
    if (!active || !root.contains(resultBox)) return
    const heading = document.createElement('p')
    heading.className = 'result-summary result-' + kind
    heading.textContent = status
    const paragraph = document.createElement('p')
    paragraph.className = 'elapsed'
    paragraph.textContent = detail
    resultBox.replaceChildren(heading, paragraph)
  }

  function refresh() {
    if (!active) return
    const current = sdk()?.context.getCurrentSession()
    sendButton.disabled = !current
    disconnectButton.disabled = !current
  }

  let context: CastContext | null = null
  let listener: (() => void) | null = null
  void ensureCastSdk().then(available => {
    if (!active) return
    const api = sdk()
    if (!available || !api) {
      report('SDK Cast no disponible', 'No se pudo cargar Google Cast en este navegador. Comprueba Chrome, HTTPS y bloqueadores de scripts.', 'error')
      return
    }
    try {
      context = api.context
      context.setOptions({
        receiverApplicationId: api.chromeCast.media.DEFAULT_MEDIA_RECEIVER_APP_ID,
        autoJoinPolicy: api.chromeCast.AutoJoinPolicy?.ORIGIN_SCOPED
      })
      const launcher = document.createElement('google-cast-launcher')
      launcher.className = 'cast-launcher'
      launcher.setAttribute('aria-label', 'Seleccionar Chromecast')
      launch.append(launcher)
      listener = () => {
        refresh()
        if (context?.getCurrentSession()) report('Receptor conectado', 'Pulsa «Enviar HLS a la TV» para solicitar la reproducción remota.', 'ok')
        else report('SDK Cast preparado', 'Pulsa el icono Cast para seleccionar un receptor. Si no aparece, comprueba el navegador y la red.', 'info')
      }
      context.addEventListener(api.framework.CastContextEventType.SESSION_STATE_CHANGED, listener)
      context.addEventListener(api.framework.CastContextEventType.CAST_STATE_CHANGED, listener)
      listener()
    } catch {
      report('Error al inicializar Cast', 'El navegador no ha permitido inicializar el SDK Web Sender.', 'error')
    }
  })

  sendButton.addEventListener('click', () => {
    const api = sdk()
    const session = api?.context.getCurrentSession()
    if (!api || !session) {
      report('Sin receptor conectado', 'Selecciona antes un dispositivo con el icono Cast.', 'error')
      refresh()
      return
    }
    sendButton.disabled = true
    report('Enviando HLS a la TV', 'Solicitando carga al receptor. Comprueba imagen y sonido en el televisor.', 'info')
    const mediaInfo = new api.chromeCast.media.MediaInfo(HLS_TEST_URL, 'application/x-mpegURL')
    const request = new api.chromeCast.media.LoadRequest(mediaInfo)
    void session.loadMedia(request).then(() => {
      report('HLS aceptado por el receptor', 'La solicitud se aceptó; confirma visualmente imagen y sonido en la TV.', 'ok')
    }).catch(error => {
      report('Error al enviar HLS', 'Código Cast: ' + errorCode(error) + '. Comprueba conectividad y soporte HLS del receptor.', 'error')
    }).finally(refresh)
  })

  disconnectButton.addEventListener('click', () => {
    const api = sdk()
    if (!api) return
    try {
      api.context.endCurrentSession(true)
      report('Sesión finalizada', 'Desconectado del receptor Cast.', 'info')
      refresh()
    } catch {
      report('Error de desconexión', 'No se pudo finalizar la sesión desde esta página.', 'error')
    }
  })

  // Al navegar fuera de Cast se retira la UI; la sesión remota sigue viva hasta
  // que el usuario la desconecte explícitamente.
  const observer = new MutationObserver(() => {
    if (root.contains(resultBox)) return
    active = false
    observer.disconnect()
    const api = sdk()
    if (api && context && listener) {
      context.removeEventListener(api.framework.CastContextEventType.SESSION_STATE_CHANGED, listener)
      context.removeEventListener(api.framework.CastContextEventType.CAST_STATE_CHANGED, listener)
    }
  })
  observer.observe(root, { childList: true, subtree: false })
}
