# D3.3 — Diseño y decisión provisional de pasarela HTTPS restringida para catálogo Xtream

**Estado:** DISEÑO, NO IMPLEMENTADO, NO APROBADO PARA DESPLIEGUE. Fecha: 2026-12-31. Base de aplicación validada: `v0.6.1` en `develop`.

## 0. Evidencia y límites de la decisión

- PWA actual: TypeScript + Vite, Workers Static Assets, sin backend; `wrangler.jsonc` tiene únicamente `assets.directory: ./dist`. `develop` separado de `main`.
- D2: normalización de eventos y categorías 226/330 independientes. D3.2: catálogo TV/VOD/series basado en fixtures sintéticos y adaptador con campos permitidos. El usuario confirmó 21/21 pruebas y compilación local.
- D3.1: el endpoint HTTPS probado devolvió `endpoint_reachable=false`, `tls_error`. Se cierra **provisionalmente** solo ese endpoint; el usuario no prevé HTTPS del proveedor. El proveedor es HTTP y la app Linux sí accede a él.
- Revisión dependencias: `ws@8.23.4` mediante `overrides`, `npm audit` sin vulnerabilidades encontradas, pruebas 21/21, build correcto, según el usuario. No implica ausencia futura de vulnerabilidades.
- Los enlaces de vídeo del proveedor y su compatibilidad con navegadores/Chromecast NO están validados.
- No se dispone de permiso explícito para crear o desplegar una pasarela, introducir credenciales o hacer peticiones autenticadas al proveedor. **Este documento no autoriza esas acciones.**

## 1. Objetivo de D3.3

Decidir y documentar una arquitectura de **consulta privada de metadatos**, separada de reproducción y Cast, para que la PWA HTTPS pueda pedir categorías, listas, fichas y EPG a un proveedor Xtream HTTP. Una implementación posterior requerirá aprobación explícita y revisión previa de riesgos.

### Fuera de alcance
- Servir, reemitir, almacenar en caché, transcodificar o reenviar flujos HLS/MPEG-TS/VOD.
- Reescribir URLs de contenidos, descargar carteles remotos o habilitar un proxy genérico.
- Publicar usuarios/contraseñas, crear cuentas, desplegar Workers/VPS, configurar Access o cobrar recursos.
- Garantizar funcionamiento porque el prototipo Linux funciona: el proveedor puede limitar IP, geografía, puertos y sesiones.

## 2. Alternativas

| Opción | Ventajas | Costes/riesgos | Decisión |
| --- | --- | --- | --- |
| A. Cloudflare Worker restringido a catálogo, separado de assets o ruta `/api/v1/*` | Menos mantenimiento, integración Cloudflare, secretos y Access | Origen HTTP en claro; conectividad desde Cloudflare/IP del proveedor desconocida; protección de accesos y facturación | **Candidata preferida para evaluar con mocks y pruebas anónimas** |
| B. Backend dedicado en VPS ajeno al proyecto PWA | Control de red, logs y escalado | Actualizaciones, servicio 24/7, firewall, TLS, disponibilidad, aislamiento, seguridad y costes | Reserva si A no funciona; no reutilizar servicios/proyectos ajenos sin evaluar aislamiento |
| C. PWA directa a HTTP | Sin backend | Mixed content e inseguridad; no viable desde la web HTTPS en las condiciones conocidas | Descartada |
| D. Aplicación nativa Android | Mayor control de conexión de red y reproductor | Proyecto paralelo APK, nueva validación de Cast y medios | Alternativa estratégica si falla reproducción web |

**Preferencia provisional A, no decisión de implementación.** Cloudflare Workers permite `fetch()` HTTP, pero no se ha verificado su acceso al host real, sus posibles restricciones de red/puerto o reglas del proveedor. Tampoco se sabe si habrá que añadir Cloudflare Access al plan actual o si hay condicionantes de coste.

## 3. Flujo de datos propuesto

```text
Chrome Android / PWA HTTPS (sin contraseña Xtream)
  └── GET /api/v1/categories?kind=tv
        HTTPS mismo origen + sesión Cloudflare Access (si viable)
        └── Puerta de autenticación y autorización (deniega por defecto)
             └── Validar ruta/ID/acción, límite de peticiones
                  └── Worker con destino Xtream configurado por operador,
                       credenciales privadas de la cuenta
                       └── GET http://PROVEEDOR/player_api.php?action=get_live_categories&...
                            HTTP SIN TLS: usuario/contraseña y metadatos expuestos
                            a quien pueda observar ese tramo
                       └── Parsear con límite de bytes y tiempo, mapear campos permitidos
                  └── JSON mínimo, sin URL de medios ni secretos, Cache-Control: no-store
        └── PWA: adaptador D3.2 y lista Android
```

**Tramo HTTP:** no protegerá contra observación, robo ni manipulación de credenciales o respuestas entre el Worker/VPS y el proveedor. Que el navegador use HTTPS no corrige esta debilidad. **Criterio de aceptación explícito antes de cualquier autenticación real:** determinar si es asumible; si no, detener la integración PWA y reevaluar nativo, otro proveedor o servicio HTTPS oficial.

## 4. Autenticación y modelo de credenciales

**Modelo recomendado para prototipo estrictamente personal de un usuario:**
- El cliente solo posee una sesión de acceso a la PWA/API; **nunca** credenciales Xtream en JavaScript público, URL de navegación, almacenamiento del navegador, logs ni ficheros versionados.
- Restringir acceso al API mediante identidad de Cloudflare Access o alternativa autenticada equivalente. Comprobar la identidad **en cada petición de API**; no confiar solo en CORS, un header proporcionado por el cliente, una clave estática visible en JS ni una pantalla de login sin validación backend.
- Una cuenta Xtream del operador guardada únicamente como secreto de runtime en el backend autorizado. No registrar URL upstream completa: Xtream suele poner credenciales en query string. Operador establece y rota manualmente secretos fuera de GitHub.
- Para múltiples usuarios o cuentas, esta solución monousuario **no escala como diseño de seguridad**; hay que diseñar separación de inquilinos, aislamiento de sesiones y credenciales, revocación y políticas del proveedor.
- **No presuponer que Access está activo o incluido en el plan**. Verificar configuración, login en Android, alcance en `workers.dev`, rutas alternativas y posibilidad de bypass, especialmente si el Worker también sirve assets.

Cloudflare documenta integración de Access para Workers y acceso a identidad mediante `ctx.access`, pero la decisión depende del entorno y de las rutas realmente protegidas.

## 5. Contrato API mínimo propuesto (NO desplegado)

| Ruta GET (mismo origen preferido) | Xtream acción permitida | Alcance de salida |
| --- | --- | --- |
| `/api/v1/categories?kind=tv\|vod\|series` | `get_live_categories`, `get_vod_categories`, `get_series_categories` | IDs numéricos, nombres y kind |
| `/api/v1/items?kind=tv\|vod\|series&category_id=N` | `get_live_streams`, `get_vod_streams`, `get_series` | IDs, nombres y metadatos explícitamente autorizados |
| `/api/v1/details?kind=vod\|series&id=N` | `get_vod_info`, `get_series_info` | Metadatos reducidos; temporadas/episodios, sin URL de descarga |
| `/api/v1/epg?stream_id=N` | `get_short_epg` | Información horaria si existe; nunca inventar EPG |

Eventos 226 y 330 se solicitarían como categorías distintas de TV y se procesarían con D2; jamás fusionar sus señales. No aceptar parámetros que indiquen `host`, `url`, `port`, `action`, `path`, `redirect`, `proxy` o extensión de streaming. No añadir endpoints GET arbitrarios ni funciones que reconstruyan URL pública de medio.

## 6. Reglas técnicas obligatorias

1. **Destino inmutable** configurado en servidor y validado; evitar SSRF, DNS a redes privadas, redirects, host header arbitrario y puertos elegidos por cliente.
2. **Solo GET permitidos** con rutas tipadas; IDs numéricos y límites de longitud; rechazar desconocidos. No devolver respuestas upstream sin normalizar.
3. **Respuesta máxima, timeout y concurrencia:** propuesta inicial sujeta a pruebas: 2 MiB de JSON, 8 s, 1 solicitud upstream por acción; descargar con streaming/límite real antes de `JSON.parse`. Evitar un `response.json()` ilimitado.
4. **Cuotas y coste:** límites por sesión, tasa por identidad y global, y control de gasto. Parámetros iniciales para ajustar: 30 peticiones API por minuto/identidad y máximo 2 simultáneas; denegar excesos con 429; evitar navegación que recargue catálogos repetidamente. No prometer que Workers Free bastará.
5. **No caché compartida:** `Cache-Control: no-store`, `Pragma: no-cache` si procede; `Vary` y `Referrer-Policy: no-referrer`; sin CDN cache de datos del abonado ni localStorage de secretos.
6. **Errores genéricos:** devolver clases 400/401/403/429/502/504 sin contenido remoto, URL autenticada, headers sensibles ni cuerpos externos. Telemetría agregada sin secretos, sin IDs privados cuando no sean necesarios.
7. **Origen web:** preferir misma origin para evitar CORS; CSP, cookies Secure/HttpOnly/SameSite cuando apliquen. En caso de API separada, allowlist exacta de orígenes, credenciales cookie y CSRF revisados; CORS **no es autenticación**.
8. **Auditar la cuenta:** confirmar que el proveedor permite este uso, cuántas sesiones/conexiones admite y desde qué IP/geografía; ninguna evasión de limitaciones o controles de acceso.
9. **Controles de producción:** secreto sin versionar, rotación y revocación, protección de la ruta API sin bypass, `workers.dev` no público accidentalmente, `main` sin tocar, rollback documentado.
10. **Parámetros externos:** si las acciones de Xtream incluyen credenciales en URL, no se puede prometer ausencia de esos datos en los registros del **proveedor o intermediarios HTTP**: solo evitar su registro en nuestros componentes.

## 7. Secuencia propuesta, cada avance con autorización independiente

**D3.3-A (sin red ni secretos):** diseñar pruebas de amenaza, middleware de autorización simulado y router que responda únicamente fixtures locales. No desplegarlo, no cambiar `wrangler.jsonc`. Tests para negación por defecto, whitelist, errores, ausencia de secretos, límites y aislamiento entre categorías.

**D3.3-B (solo conectividad anónima, previa autorización):** desde un entorno de backend autorizado probar únicamente conectividad sin credenciales a un endpoint de catálogo conocido y aprobado. Registrar solo categoría de error y status; no registrar URL. Confirmar si IP/geografía/puerto son viables. Ninguna búsqueda de puertos indiscriminada.

**D3.3-C (requiere decisión y autorización explícita de riesgo):** configurar control de acceso para identidad personal y secretos de backend, verificar protección sin bypass. Solo después, permitir una prueba de lectura de metadatos del proveedor bajo controles de coste y seguridad.

**D3.4:** conectar en la PWA el adaptador D3.2 al endpoint autorizado y validar listas, series y EPG, sin activar reproducción real.

**Fase posterior separada:** estudiar URLs de medios compatibles con el navegador y Google Cast. Una pasarela de catálogo no resuelve HTTP mixed content ni el acceso remoto del receptor.

## 8. Batería de aceptación D3.3 antes de uso real

| Prueba | Resultado que debemos exigir |
| --- | --- |
| Acceso anónimo | 401/403, sin upstream |
| Usuario no autorizado | 403, sin upstream |
| Sesión expirada | 401/403, sin upstream |
| Tipo/acción/ID inválidos | 400, sin upstream |
| Host/URL libre por cliente | Rechazo 400 |
| Redirección del proveedor | No seguirla |
| JSON enorme / corrupto | 502 controlado, sin fuga |
| Timeout/red | 504/502, sin secretos en error |
| Tasa/concurrencia excesiva | 429/503 |
| Metadatos inesperados con URL/secretos | Excluidos de respuesta |
| Datos eventos 226/330 | Consultados y normalizados de forma separada |
| Herramientas de observabilidad | Ninguna contraseña o URL autenticada |
| Coste y rollback | Límites definidos y parada comprobada |
| Autorización del proveedor | Confirmada |

**Puerta final:** ninguna implementación conectada al proveedor ni despliegue de API sin aprobación explícita de arquitectura, riesgos HTTP, identidad, costes y entorno. El estado actual es **diseño propuesto**, no una autorización tácita.

## 9. Documentación técnica consultada (31/12/2026)

- Cloudflare Workers Fetch: https://developers.cloudflare.com/workers/runtime-apis/fetch/
- Cloudflare Workers secrets: https://developers.cloudflare.com/workers/configuration/secrets/
- Cloudflare Access para Workers: https://developers.cloudflare.com/workers/configuration/cloudflare-access/
- Validar identidad y JWT con Access: https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/
- Workers Static Assets y rutas API: https://developers.cloudflare.com/workers/static-assets/binding/
- Workers límites: https://developers.cloudflare.com/workers/platform/limits/
- Workers precios: https://developers.cloudflare.com/workers/platform/pricing/

## Estado de D3.3-A
El mock exclusivamente local se describe en [d3-3-a-mock-local.md](d3-3-a-mock-local.md). No incorpora proveedor ni backend Cloudflare. Su existencia **no autoriza D3.3-B**.

## D3.3-B — evaluación de conectividad anónima
Se añade [d3-3-b-evaluacion-conectividad.md](d3-3-b-evaluacion-conectividad.md): hipótesis, controles, protocolo anónimo sin reintentos, casos de aceptación, riesgos y autorización requerida. **Solo documentación; no Worker ni peticiones al proveedor**.
