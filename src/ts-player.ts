import mpegts from 'mpegts.js'

export const TS_TEST_URL = 'https://databrighten.com/files/samples/ts/sample-10s-640x360.ts'

export type TsDiagnostic = { status: string; detail: string; kind: 'info' | 'ok' | 'error' }
type Report = (result: TsDiagnostic) => void

export function createTsPlayer(video: HTMLVideoElement, report: Report) {
  let player: ReturnType<typeof mpegts.createPlayer> | null = null
  let disposed = false
  let playing = false

  const onPlaying = () => {
    playing = true
    if (!disposed) report({ status: 'Reproducción TS iniciada', detail: 'El elemento de vídeo está reproduciendo. Comprueba imagen y sonido; la muestra dura 10 segundos.', kind: 'ok' })
  }
  const onError = () => {
    if (!disposed) report({ status: 'Error multimedia', detail: 'Código del elemento de vídeo: ' + (video.error?.code ?? 'desconocido') + '. Puede ser formato o códec.', kind: 'error' })
  }
  const onEnded = () => {
    if (!disposed) report({ status: 'Muestra MPEG-TS finalizada', detail: playing ? 'El vídeo llegó al final; confirma si tuvo imagen y sonido.' : 'Finalizó sin confirmar reproducción.', kind: playing ? 'ok' : 'error' })
  }
  video.addEventListener('playing', onPlaying)
  video.addEventListener('error', onError)
  video.addEventListener('ended', onEnded)

  function start() {
    if (disposed) return
    const features = mpegts.getFeatureList()
    if (!mpegts.isSupported() || !features.msePlayback) {
      report({ status: 'MSE no compatible', detail: 'Este navegador no dispone del soporte necesario para mpegts.js.', kind: 'error' })
      return
    }
    report({ status: 'Preparando MPEG-TS', detail: 'Muestra HTTPS pública CC0, sin HLS ni credenciales. Esperando datos…', kind: 'info' })
    try {
      player = mpegts.createPlayer({ type: 'mpegts', url: TS_TEST_URL, isLive: false }, { enableStashBuffer: true, lazyLoad: false })
      player.on(mpegts.Events.ERROR, (type: unknown, detail: unknown) => {
        if (disposed) return
        const safeType = String(type ?? 'desconocido')
        const safeDetail = String(detail ?? 'desconocido')
        // Omitir objetos de error que puedan contener URLs u otras cabeceras.
        report({ status: 'Error mpegts.js', detail: 'Tipo: ' + safeType + ' · Detalle: ' + safeDetail + '. Los fallos de red también pueden ser CORS.', kind: 'error' })
      })
      player.attachMediaElement(video)
      player.load()
      report({ status: 'Carga MPEG-TS iniciada', detail: 'Pulsa Reproducir en los controles del vídeo. Si no carga, inspecciona CORS/red sin compartir URLs sensibles.', kind: 'info' })
    } catch {
      report({ status: 'No se pudo preparar MPEG-TS', detail: 'El reproductor no pudo inicializarse. Consulta si el navegador dispone de Media Source Extensions.', kind: 'error' })
    }
  }

  function destroy() {
    disposed = true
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
