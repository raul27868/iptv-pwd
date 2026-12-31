import Hls from 'hls.js'

export const HLS_TEST_URL = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8'

export type PlaybackDiagnostic = { status: string; detail: string; kind: 'info' | 'ok' | 'error' }
type Report = (diagnostic: PlaybackDiagnostic) => void

export function createHlsPlayer(video: HTMLVideoElement, report: Report) {
  let hls: Hls | null = null
  let disposed = false

  const loaded = () => report({ status: 'Reproducción confirmada', detail: 'El elemento de vídeo ha iniciado la reproducción; comprueba imagen y sonido.', kind: 'ok' })
  const waiting = () => report({ status: 'Cargando vídeo', detail: 'Esperando datos o almacenamiento en búfer.', kind: 'info' })
  const mediaError = () => report({ status: 'Error del elemento multimedia', detail: 'Código HTMLMediaElement: ' + (video.error?.code ?? 'desconocido') + '. Puede corresponder a formato, códec o red.', kind: 'error' })
  video.addEventListener('playing', loaded)
  video.addEventListener('waiting', waiting)
  video.addEventListener('error', mediaError)

  async function start() {
    if (disposed) return
    report({ status: 'Preparando HLS', detail: 'Fuente pública HTTPS de referencia, sin credenciales.', kind: 'info' })
    if (Hls.isSupported()) {
      hls = new Hls({ enableWorker: true })
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (disposed) return
        const safeType = String(data.type || 'desconocido')
        const safeDetail = String(data.details || 'desconocido')
        // Nunca mostrar data.url o data.response: pueden contener credenciales en pruebas futuras.
        report({ status: data.fatal ? 'Error fatal HLS' : 'Aviso HLS',
          detail: 'Tipo: ' + safeType + ' · Detalle: ' + safeDetail + '. Los errores de red pueden deberse a CORS, HTTP o conectividad.',
          kind: data.fatal ? 'error' : 'info' })
      })
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (!disposed) report({ status: 'Lista HLS cargada', detail: 'Pulsa Reproducir para iniciar el vídeo.', kind: 'ok' })
      })
      hls.loadSource(HLS_TEST_URL)
      hls.attachMedia(video)
      return
    }
    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = HLS_TEST_URL
      report({ status: 'HLS nativo', detail: 'El navegador admite HLS mediante HTMLVideoElement.', kind: 'info' })
      return
    }
    report({ status: 'HLS no compatible', detail: 'No se detecta soporte MSE ni HLS nativo en este navegador.', kind: 'error' })
  }

  function destroy() {
    disposed = true
    hls?.destroy()
    hls = null
    video.pause()
    video.removeAttribute('src')
    video.load()
    video.removeEventListener('playing', loaded)
    video.removeEventListener('waiting', waiting)
    video.removeEventListener('error', mediaError)
  }

  return { start, destroy }
}
