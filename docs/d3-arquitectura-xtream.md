# D3 — Arquitectura de integración Xtream con un proveedor HTTP

**Estado:** D3.1 cerrado provisionalmente, D3.2 implementado con datos ficticios. Sin pasarela ni credenciales. **Versión documental:** v0.6.0. **Fecha:** 31/12/2026.

## 1. Punto de partida confirmado

- POC Android: HLS HTTPS, un segmento MPEG-TS HTTPS, Google Cast desde Android (contenidos públicos de referencia).
- D1/D2: UI de exploración y agenda sintética. D2 v0.5.3: `npm test` con 12/12 casos correctos en Linux Mint (confirmado por el usuario) y compilación Cloudflare `Ready`.
- El proveedor Xtream utilizado en Linux responde por HTTP. HTTPS en los puertos 80 y 443 probados no funciona. **No se ha descartado un puerto, hostname o endpoint HTTPS alternativo ofrecido por el proveedor.**
- La PWA se sirve por HTTPS desde Cloudflare. Un `fetch` del navegador a `http://` es contenido mixto bloqueable; permitir CORS no arregla ese bloqueo. Fuente: https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Mixed_content
- Cloudflare actualmente solo sirve assets estáticos; no hay API autenticada ni pasarela.

## 2. Tres recorridos que deben validarse por separado

1. **Catálogo/metadatos**: navegador → interfaz HTTPS → API Xtream (categorías TV/VOD/series, contenidos, EPG).
2. **Reproducción local**: navegador → URL de medios (HLS/MPEG-TS), requiere HTTP(S), CORS y códecs compatibles. Puede fallar aunque el catálogo funcione.
3. **Chromecast**: Cast Web Sender entrega referencia de contenido → receptor descarga directamente el medio desde su red. Acceso, credenciales, códecs y protocolo del receptor son distintos del navegador.

Nunca considerar el acceso al catálogo como prueba de reproducción ni viceversa.

## 3. Alternativas de arquitectura

| Opción | Catálogo en Android | Complejidad | Problemas no resueltos | Decisión |
| --- | --- | --- | --- | --- |
| A. Solicitar endpoint **HTTPS** oficial | Acceso directo si CORS/autenticación permiten | Baja | Los enlaces multimedia podrían seguir en HTTP o sin CORS | **Primera opción a verificar** |
| B. Pasarela **solo de catálogo** de acceso restringido | Browser HTTPS → backend HTTPS → Xtream HTTP | Media | La segunda conexión permanece en HTTP en claro; reproducción y Cast no quedan resueltos | **Diseñar únicamente si falla A y se acepta riesgo** |
| C. Servidor propio de catálogo + medios, si está autorizado | Potencialmente, con relé/transcodificación por separado | Alta, coste y mantenimiento elevados | Riesgos contractuales, exposición de credenciales, banda/ancho de canal, compatibilidad y costes | **No implementar ahora** |
| D. Aplicación nativa Android / envoltorio con capa nativa real | Sin restricción web de mixed content para sus peticiones nativas | Media/alta | Hay que revalidar Cast, reproductor y plataforma; una WebView por sí sola no convierte HTTP en seguro | Alternativa si A/B no bastan |

**Recomendación de diseño:** primero A. Si no existe HTTPS compatible, preparar una evaluación de B usando **fixtures sintéticos**, sin utilizar credenciales reales ni exponer nuevas APIs a Internet.

## 4. Contrato API mínimo propuesto (solo metadatos)

En la aplicación Linux, el explorador usa acciones de lectura del `player_api.php`: categorías `get_live_categories`, `get_vod_categories`, `get_series_categories`; elementos `get_live_streams`, `get_vod_streams`, `get_series` filtrados por `category_id`; información `get_vod_info`, `get_series_info`, `get_short_epg` cuando el proveedor lo admita.

Para una pasarela futura no exponer `url`, `host`, `path`, `action` o `category_id` arbitrarios. Diseñar rutas tipadas de solo lectura y validar tipos/límites:

```text
GET /api/v1/categories?kind=tv|vod|series
GET /api/v1/items?kind=tv|vod|series&category_id=<id-validado>
GET /api/v1/details?kind=vod|series&id=<id-validado>
GET /api/v1/epg?stream_id=<id-validado>
```

Esto es **un contrato propuesto, no endpoints ya disponibles**. El backend debe devolver JSON reducido, controlar paginación/límites y nunca devolver URL de reproducción autenticada por defecto. El frontend debe seguir en modo demo hasta que se determine un diseño de sesiones seguro.

## 5. Seguridad de una posible pasarela

- **Autenticación/autorizar al cliente** antes de consultar Xtream: no ofrecer proxy abierto accesible al público; no usar como única defensa un token incrustado en JavaScript público.
- **Destino fijo/allowlist** y operaciones de solo lectura; impedir SSRF, DNS a redes privadas, redirecciones arbitrarias, puertos seleccionables por el cliente y reutilización como túnel.
- **Credenciales Xtream**: no enviarlas en el chat, código, commits, URL pública, Analytics, consola ni logs. Si un servicio autorizado necesitara guardarlas, utilizar almacenamiento de secretos gestionado y controlar el ciclo de vida; no incluirlas en caché de CDN. Cloudflare documenta el uso de secrets en Workers: https://developers.cloudflare.com/workers/configuration/secrets/
- **HTTP hacia el proveedor**: el salto servidor→Xtream permanece sin TLS. La pasarela no convierte la conexión de origen en confidencial; requiere evaluación y aceptación explícitas.
- Reducir respuestas, timeouts, límites de tamaño y tasa, gestión de errores sin datos sensibles, `Cache-Control: no-store`, CSRF y política de origen cuando corresponda.
- La mera posibilidad técnica de `fetch()` en Cloudflare no significa que el proveedor, sus términos y la red permitan esta integración.

## 6. Secuencia de D3

**D3.1 — Investigación sin secretos.** Obtener del proveedor información sobre HTTPS, endpoints, puertos y formatos de medios; comprobar si un endpoint certificado/compatible responde. No probar credenciales reales por pasarelas de terceros.

**D3.2 — Contrato y simulador local.** Implementar un adaptador tipado de catálogo con datos falsos; normalizar categorías, canales, series y películas; estados de carga/error y pruebas de mapeo, sin red.

**D3.3 — Decisión de conectividad.** Elegir A o evaluar B, con criterios de seguridad, coste, privacidad y autorizaciones. No implementar ni desplegar B hasta aprobación explícita.

**D3.4 — Integración real de catálogo.** Solo tras D3.3 y con credenciales en flujo seguro, comprobar lectura de TV/VOD/series/EPG desde Android y tiempos de respuesta. Reproducción del proveedor y Cast son fases posteriores.

## 7. Puerta de salida de D3

No dar D3 por completado hasta registrar: endpoint o pasarela aceptada, pruebas de seguridad y autenticación, categorías reales visibles en Android, respuesta ante fallos de red, ausencia de secretos en registros y una lista explícita de problemas pendientes para reproducción/cast. Mantener `main` intacta y versión visible distinta por despliegue.

## D3.1 — herramienta sin secretos (v0.5.5)
Se incorpora una comprobación anónima y limitada de un **endpoint HTTPS proporcionado por el proveedor**: `scripts/probe_xtream_https.py`. No enumera puertos, no prueba servidores automáticamente, no sigue redirecciones ni introduce credenciales. Uso, interpretación y limitaciones en [d3-1-verificacion-https.md](d3-1-verificacion-https.md). La existencia de HTTPS/CORS autenticado y los medios siguen pendientes de verificación.

## D3.1 — cierre provisional (31/12/2026)
El usuario obtuvo `endpoint_reachable=false`, `error_category=tls_error` para el endpoint HTTPS probado. Estado: **HTTPS no operativo en el endpoint probado**. No se prevé que el proveedor habilite HTTPS, según el usuario. Esto no descarta cualquier otro endpoint posible.

## D3.2 — contrato y simulador (v0.6.0)
`src/catalog-adapter.ts` normaliza categorías, canales, películas, series y episodios a partir de respuestas `player_api.php` de demostración en `src/catalog-fixtures.ts`. Solo se conservan campos permitidos, nunca URL de vídeo ni contraseñas. `src/catalog-explorer.ts` consume resultados normalizados y mantiene eventos 226 y 330 separados. No hay acceso real al proveedor, pasarela ni reproducción Xtream. La decisión D3.3 sigue pendiente.

## D3.3 — diseño exclusivamente documental (31/12/2026)
La comparación de alternativas, el diseño propuesto de API restringida, matriz de riesgos, secretos, autenticación, aceptación y puertas de autorización se documentan en [d3-3-diseno-pasarela.md](d3-3-diseno-pasarela.md). **No existe un backend implementado o desplegado** ni se han introducido credenciales. Preferencia provisional por Cloudflare Workers para un prototipo monousuario, sujeta a verificación técnica y aceptación expresa del tramo HTTP inseguro.
