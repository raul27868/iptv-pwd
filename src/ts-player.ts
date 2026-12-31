import mpegts from 'mpegts.js'
import { HLS_TEST_URL } from './hls-player'

export type TsDiagnostic = { status: string; detail: string; kind: 'info' | 'ok' | 'error' }
type Report = (result: TsDiagnostic) => void

// Se utiliza la fuente HTTPS pública ya comprobada en Hito 2.
// Solo se consulta el manifiesto para descubrir una URL MPEG-TS.
// El contenido multimedia se entrega DIRECTAMENTE a mpegts.js (no a hls.js).
const REFERENCE_PLAYLIST = HLS_TEST_URL

async function fetchPlaylist(url: string, signal: AbortSignal): Promise<string> {
  const response = await fetch(url, { signal, mode: 'cors', credentials: 'omit', cache: 'no-store' })
  if (!response.ok) throw new Error('HTTP ' + response.status + ' al consultar playlist de referencia')
  const body = await response.text()
  if (!body.trimStart().startsWith('#EXTM3U')) throw new Error('La respuesta no contiene una playlist M3U8 válida')
  return body
}

async function findTransportSegment(signal: AbortSignal): Promise<string> {
  let manifestUrl = REFERENCE_PLAYLIST
  for (let depth = 0; depth < 3; depth++) {
    const body = await fetchPlaylist(manifestUrl, signal)
    const lines = body.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
    const segment = lines.find(line => !line.startsWith('#') && /\.ts(?:[?#]|$)/i.test(line))
    if (segment) {
      const target = new URL(segment, manifestUrl)
      if (target.protocol !== 'https:') throw new Error('El segmento de referencia no utiliza HTTPS')
      return target.href
    }
    const variantIndex = lines.findIndex(line => line.startsWith('#EXT-X-STREAM-INF:'))
    if (variantIndex < 0) throw new Error('La playlist no incluye segmentos MPEG-TS directos')
    const variant = lines.slice(variantIndex + 1).find(line => !line.startsWith('#'))
    if (!variant) throw new Error('La variante HLS no contiene URL')
    const target = new URL(variant, manifestUrl)
    if (target.protocol !== 'https:') throw new Error('La variante de referencia no utiliza HTTPS')
    manifestUrl = target.href
  }
  throw new Error('No se pudo localizar un segmento MPEG-TS tras tres playlists')
}

export function createTsPlayer(video: HTMLVideoElement, report: Report) {
  let player: ReturnType<typeof mpegts.createPlayer> | null = null
  let disposed = false
  let playing = false
  const controller = new AbortController()

  const onPlaying = () => {
    playing = true
    if (!disposed) report({ status: 'Reproducción TS iniciada', detail: 'Comprueba imagen y sonido del segmento de referencia. Puede durar solo unos segundos.', kind: 'ok' })
  }
  const onError = () => {
    if (!disposed) report({ status: 'Error multimedia', detail: 'Código del elemento de vídeo: ' + (video.error?.code ?? 'desconocido') + '. Puede ser formato o códec.', kind: 'error' })
  }
  const onEnded = () => {
    if (!disposed) report({ status: 'Segmento TS finalizado', detail: playing ? 'El vídeo llegó al final; confirma imagen y sonido.' : 'Finalizó sin confirmar reproducción.', kind: playing ? 'ok' : 'error' })
  }
  video.addEventListener('playing', onPlaying)
  video.addEventListener('error', onError)
  video.addEventListener('ended', onEnded)

  async function start() {
    if (disposed) return
    const features = mpegts.getFeatureList()
    if (!mpegts.isSupported() || !features.msePlayback) {
      report({ status: 'MSE no compatible', detail: 'Este navegador no dispone del soporte necesario para mpegts.js.', kind: 'error' })
      return
    }
    report({ status: 'Descubriendo segmento MPEG-TS', detail: 'Consultando la playlist pública para localizar un segmento .ts directo. Sin credenciales.', kind: 'info' })
    let url: string
    try {
      url = await findTransportSegment(controller.signal)
    } catch (error) {
      if (disposed) return
      const reason = error instanceof Error ? error.message : 'Error desconocido'
      report({ status: 'Error de origen / CORS', detail: 'No se pudo descubrir un .ts: ' + reason + '. No permite concluir incompatibilidad del códec.', kind: 'error' })
      return
    }
    if (disposed) return
    try {
      player = mpegts.createPlayer({ type: 'mpegts', url, isLive: false }, { enableStashBuffer: true, lazyLoad: false })
      player.on(mpegts.Events.ERROR, (type: unknown, detail: unknown) => {
        if (disposed) return
        report({ status: 'Error mpegts.js', detail: 'Tipo: ' + String(type ?? 'desconocido') + ' · Detalle: ' + String(detail ?? 'desconocido') + '. Si es NetworkError, revisar red/CORS en Chrome; no indica fallo del códec.', kind: 'error' })
      })
      player.attachMediaElement(video)
      player.load()
      report({ status: 'Segmento MPEG-TS cargándose', detail: 'mpegts.js recibe la URL HTTPS del .ts directamente, sin usar hls.js. Pulsa Reproducir.', kind: 'info' })
    } catch {
      if (!disposed) report({ status: 'Error al iniciar TS', detail: 'No se pudo inicializar mpegts.js; comprueba el soporte Media Source Extensions.', kind: 'error' })
    }
  }

  function destroy() {
    disposed = true
    controller.abort()
    player?.destroy()
    player = null
    video.pause()
    video.removeAttribute('src')
    video.load()
    video.removeEventListener('playing', onPlaying)
    video.removeEventListener('error', onError)
    video.removeEventListener('ended', onEnded)
  }
  return { start, destroy }
}
