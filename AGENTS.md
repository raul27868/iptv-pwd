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

- D3.3-A v0.6.2: pasarela mock solo local en `scripts/mock-catalog-gateway.mjs` y `scripts/mock-catalog-server.mjs`. No importar a `src/`, no subir a Workers, no conectar Xtream ni poner secretos de proveedor. El token de laboratorio es efímero y NO sustituye Cloudflare Access.

- D3.3-B v0.6.3: prototipo *no desplegable todavía* en `scripts/d3-3-b/worker.mjs`. No apuntar la configuración Wrangler de PWA a este código; no conectar Xtream real sin destino aprobado, Access Worker-level y control de un solo uso verificado. Solo tests con fetch simulado.

- D3.3-B.1 v0.6.4: worker aislado de comprobación Access en `scripts/d3-3-b1`, sin `fetch`, sin origen Xtream y con rutas externas deshabilitadas. Nunca desplegarlo con `wrangler deploy` sin aprobación explícita, comprobación previa de Access y revisión de rutas/preview. No cambiar `wrangler.jsonc` de PWA.

- D3.3-H v0.6.5: prueba `scripts/probe_xtream_http_local.py` SOLO en Linux Mint, nunca en Cloudflare. Usuario introduce host y, opcionalmente con `--authenticated`, credenciales mediante getpass en su propio terminal. No registrar ni compartir credenciales, URL autenticada, capturas de red ni respuestas reales. HTTP permanece sin cifrar. No confundir con prueba de CORS ni con autorización a despliegue de pasarela.
