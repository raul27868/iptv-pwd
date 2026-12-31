# Cierre de la prueba de concepto IPTV PWA — 31/12/2026

**Versión de documentación:** v0.3.1 · **última versión funcional reportada por el usuario:** v0.3.0 · **estado:** POC multimedia cerrada, integración Xtream real pendiente.

## Propósito y alcance

Probar si una PWA HTTPS desplegada con Cloudflare Workers Static Assets puede servir como aplicación móvil IPTV: abrirla en Android, reproducir multimedia HLS/MPEG-TS y usar Google Cast sin instalar APK.

Repositorio PWA: `raul27868/iptv-pwd`; rama experimental `develop`. Rama `main` no fusionada. Aplicación Linux de referencia: `raul27868/IPTV` (rama `master`).

## Evidencia comunicada durante las pruebas

| Prueba | Resultado observado / comunicado | Límite |
| --- | --- | --- |
| Interfaz PWA en HTTPS desde Cloudflare | Funciona en Android y Linux Mint | No equivale a PWA instalable/offline; no validado service worker |
| HLS HTTPS de muestra Mux con hls.js | El usuario confirmó reproducción en Android y Linux Mint | No comprueba HLS Xtream HTTP |
| MPEG-TS directo con mpegts.js | Primera fuente: `NetworkError · Exception`. Tras sustituirla por un segmento .ts descubierto en Mux, el usuario confirmó «Ahora sí» | No confirmó por separado imagen/sonido en cada dispositivo; un segmento corto no valida emisiones TS continuas |
| Google Cast desde Android (v0.3.0) | El usuario confirmó que funciona desde Android | La captura inicial mostraba SDK listo y lanzador; la posterior confirmación valida el caso real probado, no todos los códecs/receptores |
| Google Cast desde Linux Mint | Mostró «SDK Cast no disponible» | El usuario decidió que no es requisito; no bloquea la POC |
| API Xtream HTTP desde HTTPS | Bloqueada por contenido mixto; no se enviaron credenciales en el diagnóstico HTTP | No implica que el proveedor o la app Linux estén averiados |
| Host Xtream: HTTP puerto 80 | `HTTP 401` sin credenciales: servidor accesible, exige autorización | No demuestra autenticación con credenciales |
| Mismo host: HTTPS puerto 80 | Fallo TLS `wrong version number` | Puerto 80 no sirve HTTPS |
| Mismo host: HTTPS puerto 443 | Conexión rechazada `curl (7)` | No se ha descartado un puerto HTTPS alternativo |
| App Linux con Xtream HTTP | Usuario confirma funcionamiento normal | Cliente nativo no sufre las mismas restricciones de mixed content que una página HTTPS |

**Conclusión:** viable como interfaz y reproductor multimedia web Android con Cast de vídeo HTTPS. **Todavía no viable como sustituto completo de la app IPTV Linux para este proveedor HTTP**, hasta resolver acceso al catálogo y, de forma separada, acceso a cada medio desde navegador y receptor.

## Arquitectura comprobada

```text
GitHub develop -> Cloudflare Workers Static Assets (HTTPS)
                     |
                     +-- Chrome Android -> hls.js -> HLS HTTPS público
                     +-- Chrome Android -> mpegts.js -> segmento TS HTTPS público
                     +-- Chrome Android -> Web Sender SDK -> Chromecast
                                                      |
                                                      +-> obtiene vídeo HTTPS directamente
```

Cloudflare **solo sirve estáticos**: no hay backend Xtream, proxy de vídeo, credenciales alojadas, conversión FFmpeg ni retransmisión.

## Criterios de cierre

- Cumplidos: prueba de interfaz móvil, reproducción de vídeo de referencia HLS, reproducción de segmento TS y Cast en Android.
- Fuera de alcance de esta POC: cuenta Xtream real en HTTPS, TV/VOD/series privados, EPG real, parrilla de eventos, flujo TS directo en vivo, compatibilidad del Chromecast con medios HTTP del proveedor, perfiles persistentes y modo instalable/offline.
- Prioridad aprobada por el usuario: cerrar esta POC y diseñar integración Xtream tomando como referencia el proyecto Linux. No gastar más esfuerzo en Cast desde Linux Mint.

## Decisiones de trabajo

1. Mantener `main` intacta hasta validación y autorización explícita.
2. Versionado visible distinto por cada cambio que se publique, sincronizado con `package.json`.
3. Separar exploración de catálogo, reproducción local y envío a Cast: **son tres rutas de red diferentes**.
4. No incorporar contraseñas, M3U privadas, URLs Xtream autenticadas ni tokens en Git, logs, documentos o capturas.
5. Documento de diseño siguiente: [diseno-xtream-android.md](diseno-xtream-android.md).
