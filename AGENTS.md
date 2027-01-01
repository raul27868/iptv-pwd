# Instrucciones para Codex — IPTV PWA

## Objetivo
Evaluar la viabilidad de una aplicación web progresiva IPTV antes de decidir abandonar la APK nativa. Leer README.md y docs/pruebas.md.

## Límites
- Trabajar únicamente en `develop` o ramas derivadas. **Nunca modificar ni fusionar `main` sin confirmación.**
- Hito 0 completado a nivel de repositorio y HTTPS móvil. Hito 1: prueba Xtream implementada, NO validada frente a servidor real. NO afirmar éxito Xtream, HLS, MPEG-TS o Cast sin evidencia.
- Implementar incrementalmente y verificar por separado: Xtream (CORS/HTTPS), HLS, TS directo, Cast.
- No introducir backend o Worker API, proxy de vídeo, transcodificación, retransmisión, M3U importación, DRM bypass o almacenamiento persistente sin autorización.
- No construir un producto final antes de validar los experimentos.

## Código y herramientas
- Vite + TypeScript sin framework UI para minimizar dependencias.
- Mantener accesibilidad, navegación por teclado y diseño adaptable a móvil.
- No cambiar de stack ni actualizar dependencias sin explicar el motivo.
- En cada tarea: cambios mínimos, pruebas concretas y estado real de ejecución.
- Comandos de validación: `npm run typecheck`, `npm run build`, `npm run dev`.
- Probar HTTPS en Cloudflare; localhost no representa CORS/contenido mixto de producción.
- Registrar evidencia sin secretos y problemas observados en docs/pruebas.md.

## Seguridad
- Repositorio público: nunca subir credenciales Xtream, tokens Cast, URLs autenticadas, listas privadas ni capturas sensibles.
- No incluir credenciales en el código, variables VITE_*, informes de error, consola ni URL de navegación. La API Xtream requiere querystrings con credenciales en solicitudes fetch; no guardar ni registrar esas URLs, y avisar de su exposición potencial en la capa de red.
- Si una API Xtream usa querystrings con credenciales, evaluar riesgos y evitar imprimir la URL.
- No usar un proxy abierto ni eludir controles de acceso o CORS sin analizar implicaciones.
- Cloudflare aloja solo los assets web; no retransmitir IPTV por Cloudflare.

## Criterios de aceptación — Hito 0
- Web responsive con pestañas Xtream, Vídeo y Cast, estados «Sin probar».
- `npm run typecheck` y `npm run build` ejecutados y resultados documentados.
- Despliegue HTTPS verificado por usuario (no por suposición).
- No hay llamadas externas a servidores Xtream ni reproducción en este hito.

## Hito 2
- HLS público HTTPS con hls.js; no añadir todavía MPEG-TS directo, Xtream HLS ni Cast.
- Detener y destruir el reproductor al cambiar de pestaña; no dejar flujos en segundo plano.
- Los eventos `playing` son indicadores técnicos, pero la verificación de imagen y sonido es manual.
- Reconocer que la app nativa Linux reproduce correctamente HTTP; el problema de la PWA es la política HTTPS del navegador, no la existencia del flujo.

- Hito 2B: mantener HLS intacto; MPEG-TS utiliza solo muestra CC0 HTTPS. El fallo CORS/red del host de prueba es distinto de incompatibilidad MPEG-TS/códec. No integrar Xtream HTTP en el reproductor sin autorización.

- **Versionado visible obligatorio**: en TODO commit de cambios de aplicación, incrementar `APP_VERSION` mostrado en `<span class="version">` de `src/main.ts` y sincronizar `package.json` para que cada despliegue pueda identificarse visualmente. No reutilizar versiones.

- Hito 3: Google Cast Web Sender con receptor predeterminado y solo HLS público HTTPS, sin proxy ni credenciales. Confirmar manualmente imagen/sonido en el televisor; respuesta loadMedia no lo demuestra. Mantener versión visible única por cambio.

## Cierre POC y adaptación Android (31/12/2026)
- La POC de reproducción HLS HTTPS, segmento MPEG-TS HTTPS y Cast en Android fue validada manualmente por el usuario. No inferir Xtream real, streaming TS continuo o Cast del proveedor.
- Fuentes de requisitos: `docs/cierre-poc.md`, `docs/diseno-xtream-android.md`, aplicación Linux `raul27868/IPTV` en `master`.
- Mantener las categorías deportivas 226 y 330 independientes. En la parrilla conservar Hora, Encuentro, Competición, Señales y Observaciones, incluida «Hora de emisión probable» para inferencias.
- No ejecutar consultas autenticadas HTTP desde una pasarela, ni incorporar proxy de vídeo, sin decisión explícita sobre seguridad y arquitectura.

- D1 v0.4.0: la pestaña Explorar usa **solo datos sintéticos locales**, sin fetch, sin credenciales, sin playback Xtream. Mantener categorías 226/330 independientes. En D2 portar reglas reales de Linux con pruebas de paridad.

- D2 v0.5.0: motor de eventos \`src/event-schedule.ts\` y agenda \`src/event-agenda.ts\`; solo fixtures anonimizados en \`src/event-samples.ts\`. Es un port inicial conservador, NO paridad total de Python. Mantener separación 226/330; no fabricar duración, horario real ni estado «En directo».

- D2 v0.5.3: preservar las pruebas de paridad del motor de eventos con `npm test`; no declarar paridad total mientras persistan divergencias (DST ambiguo, difusa SequenceMatcher, enriquecimiento exhaustivo).

- D2 v0.5.3 validado por el usuario en Cloudflare (build Ready) y en Linux Mint (`npm test`, 12/12). Primera adaptación cerrada, sin equivalencia Python completa.
- D3: revisar `docs/d3-arquitectura-xtream.md`. No implementar ni desplegar una pasarela HTTP/HTTPS, ni conectar con credenciales reales, hasta autorización explícita y revisión de seguridad. D3.2 puede usar únicamente fixtures sintéticos.

- D3.1 v0.5.5: `scripts/probe_xtream_https.py` realiza un GET **anónimo**, solo a un endpoint HTTPS explícito, sin mostrar el host ni seguir redirects. Nunca incorporar usuarios, passwords, URLs autenticadas, escaneo de puertos ni logs de cuerpos HTTP.

- D3.1 cerrado provisionalmente: `endpoint_reachable=false`, `tls_error` para el endpoint probado. No inferir inexistencia universal de HTTPS.
- D3.2 v0.6.0: adaptador y fixtures sintéticos (`src/catalog-adapter.ts`, `src/catalog-fixtures.ts`); no introducir URL autenticada, fetch Xtream, credenciales ni backend hasta aprobación explícita en D3.3.

- POC v0.6.1-poc.1: rama poc-xtream-real-v061 creada desde commit 5735b758. Worker aislado wrangler.poc.jsonc. No fusionar a develop/main ni guardar credenciales/host real en Git. La conexión HTTP del proveedor no está cifrada. Sin vídeo/streaming, sin rate limit global; proteger clave POC y no usar como servicio multiusuario.

- POC v0.6.1-poc.2: rama aislada; Access RS256 validado en todas las rutas (Static Assets no propaga ctx.access), hostname fijo, previews desactivadas, API fail-closed, ventana UTC 30 min y Durable Object SQLite singleton con 10 admisiones/60 s y máximo 100 total, sin reset. No configurar secretos ni desplegar (ni siquiera apagado) sin aprobación separada; activar Xtream HTTP requiere autorización adicional. No alterar otros Workers ni cambiar el plan Free. Ver docs/poc-xtream-real-v061.md.

- POC v0.6.1-poc.3: autenticación explícita `player_api.php` sin acción (auth=1), misma semántica que el diagnóstico Linux de v0.6.5; solo después catálogo. No devolver user_info/server_info, ni almacenar credenciales en el Worker. Misma rama/controles, no añadir infraestructura ni reproducción hasta validar la conexión con autorización. No confundir las pruebas sintéticas con funcionamiento real.

- v0.7.0 (aprobación del operador 2027-01-01): preparar piloto semanal aislado en poc-xtream-real-v061 después de validar conexión/categorías reales en v0.6.1-poc.6. Conservar Worker existente, Access individual, firma JWT, clave POC y host/origen fijados; mantener Free. Modo weekly-v1 con interruptor/inicio propios y objeto de cuota identificado de manera fija distinto de la POC anterior: 7 días, 200 intentos por día UTC, 1.400 totales, 10/60 s deslizante. No renovar ni resetear campaña. El único traslado de URL HTTP autenticada permitido es por gesto expreso a la app VLC local Android; generar en memoria, paquete fijo, sin fallback, sin proxy multimedia, URLs en logs, HTML ni almacenamiento. Advertir que Android/VLC pueden conservar datos de reproducción. Bóveda local cifrada v1 compatible; parrillas 226/330 independientes. Snapshot público semanal máximo 7 días (riesgo de rotación/revocación residual, política Access perimetral permanece). El despliegue apagado y la activación semanal son autorizaciones independientes. No declarar reproducción o persistencia real validada hasta pruebas manuales Android.
