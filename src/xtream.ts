export type DiagnosticStatus = 'ok' | 'warning' | 'error'
export type DiagnosticItem = { label: string; value: string; status: DiagnosticStatus }
export type DiagnosticResult = { items: DiagnosticItem[]; summary: string; elapsedMs?: number }

class DiagnosticError extends Error {
  constructor(public readonly kind: string, message: string) { super(message) }
}

function apiBase(input: string): URL {
  let parsed: URL
  try { parsed = new URL(input.trim()) }
  catch { throw new DiagnosticError('url', 'URL inválida: indica http:// o https:// y, si corresponde, el puerto.') }
  if (!['https:', 'http:'].includes(parsed.protocol)) throw new DiagnosticError('url', 'Solo se admiten URLs HTTP o HTTPS.')
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new DiagnosticError('url', 'Introduce solo la URL base, sin credenciales, parámetros ni fragmentos.')
  }
  if (parsed.pathname.endsWith('/player_api.php')) {
    parsed.pathname = parsed.pathname.slice(0, -'/player_api.php'.length) + '/'
  }
  if (!parsed.pathname.endsWith('/')) parsed.pathname += '/'
  return parsed
}

async function requestJson(base: URL, user: string, password: string, action?: string): Promise<unknown> {
  const url = new URL('player_api.php', base)
  url.searchParams.set('username', user)
  url.searchParams.set('password', password)
  if (action) url.searchParams.set('action', action)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 12000)
  try {
    // Xtream Player API suele requerir credenciales en query string.
    // La URL completa no se guarda ni se imprime en logs de la aplicación.
    const response = await fetch(url.toString(), {
      method: 'GET', mode: 'cors', credentials: 'omit',
      cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer',
      signal: controller.signal,
    })
    if (!response.ok) throw new DiagnosticError('http', 'El servidor respondió con HTTP ' + response.status + '.')
    try { return await response.json() as unknown }
    catch { throw new DiagnosticError('json', 'El servidor respondió, pero no devolvió JSON válido.') }
  } catch (error) {
    if (error instanceof DiagnosticError) throw error
    if (controller.signal.aborted) throw new DiagnosticError('timeout', 'Tiempo de espera agotado (12 s).')
    throw new DiagnosticError('browser', 'El navegador no ha permitido leer la respuesta. Puede ser CORS, TLS, DNS, red o una redirección. Revisa la consola del navegador sin compartir URLs con credenciales.')
  } finally { clearTimeout(timer) }
}

function object(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null
}

export async function diagnoseXtream(server: string, user: string, password: string): Promise<DiagnosticResult> {
  const items: DiagnosticItem[] = []
  function add(label: string, value: string, status: DiagnosticStatus) { items.push({ label, value, status }) }
  const start = performance.now()
  try {
    const base = apiBase(server)
    add('URL base', 'Formato válido (' + base.protocol.slice(0, -1).toUpperCase() + ')', 'ok')
    if (!user.trim() || !password) throw new DiagnosticError('input', 'Introduce usuario y contraseña.')
    if (location.protocol === 'https:' && base.protocol === 'http:') {
      add('Contenido mixto', 'HTTPS → HTTP: solicitud bloqueada preventivamente', 'error')
      return { items, summary: 'El servidor solo se ha indicado con HTTP. Una PWA HTTPS no puede consultar esta API mediante fetch de forma fiable. No se han enviado credenciales.', elapsedMs: Math.round(performance.now()-start) }
    }
    add('Contenido mixto', 'No detectado en URL de origen', 'ok')
    const info = object(await requestJson(base, user, password))
    add('Consulta API', 'Respuesta JSON recibida y legible desde el navegador', 'ok')
    const ui = info && object(info.user_info)
    if (!ui) throw new DiagnosticError('schema', 'Respuesta sin user_info. No se puede verificar la autenticación Xtream.')
    const auth = ui.auth === 1 || ui.auth === '1' || ui.auth === true
    if (!auth) {
      add('Autenticación', 'Servidor no confirma acceso (auth ≠ 1)', 'error')
      return { items, summary: 'La API responde, pero la autenticación no está confirmada. Revisa las credenciales o el estado de la cuenta.', elapsedMs: Math.round(performance.now()-start) }
    }
    add('Autenticación', 'Confirmada por user_info.auth', 'ok')
    const categories = await requestJson(base, user, password, 'get_live_categories')
    if (!Array.isArray(categories)) throw new DiagnosticError('schema', 'La respuesta de categorías no es una lista JSON.')
    add('Categorías de TV', categories.length + ' categorías recibidas', 'ok')
    return { items, summary: 'API Xtream accesible: autenticación y consulta de categorías correctas desde este navegador.', elapsedMs: Math.round(performance.now()-start) }
  } catch (error) {
    const issue = error instanceof DiagnosticError ? error : new DiagnosticError('unknown', 'Error inesperado durante el diagnóstico.')
    if (issue.kind === 'browser') add('CORS / red / TLS', 'No distinguible automáticamente: consulta la consola', 'warning')
    if (issue.kind === 'http') add('Respuesta HTTP', 'Error del servidor accesible', 'error')
    add('Resultado', issue.message, 'error')
    return { items, summary: 'No se ha podido completar el diagnóstico.', elapsedMs: Math.round(performance.now()-start) }
  }
}
