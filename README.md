# IPTV PWA — prueba de viabilidad

Laboratorio web mínimo para decidir si una **PWA** puede sustituir a la APK Android en las funciones críticas: acceso a Xtream, reproducción HLS/MPEG-TS y Google Cast.

**Estado al 31/12/2026:** POC multimedia completada en Android: HLS HTTPS, segmento MPEG-TS HTTPS y Google Cast confirmados por el usuario. Acceso Xtream HTTP real aún no resuelto. Documentación consolidada en [cierre POC](docs/cierre-poc.md) y [diseño Xtream Android](docs/diseno-xtream-android.md).

## Alcance del experimento
1. Probar acceso a la API Xtream *desde el navegador publicado en HTTPS*, registrando errores de CORS, HTTP/HTTPS, autenticación y red.
2. Probar un HLS público autorizado y uno Xtream; después un MPEG-TS directo, distinguiendo red, formato y códec.
3. Probar Google Cast desde Chrome Android, con receptor físico y flujo compatible.

**Fuera del alcance:** proxy de vídeo en Cloudflare, retransmisión, transcodificación FFmpeg, importación M3U, listas reales en Git y producto IPTV final.

## Hito 0 — entregado
- Pantalla responsive de laboratorio con tres pestañas: Xtream, Vídeo y Cast.
- Estados explícitos «Sin probar», sin credenciales ni URLs de proveedor en esta versión.
- Comprobaciones locales inocuas del contexto del navegador: HTTPS, secure context y conectividad indicada por navegador.
- Proyecto TypeScript + Vite; configuración de Cloudflare Workers Static Assets.
- Sin backend, sin datos persistentes, sin service worker ni instalación PWA validada todavía.

## Desarrollo en Linux Mint (VSCode + Codex)
Requiere Node.js compatible con Vite (recomendamos Node 22 LTS reciente).

```bash
git clone -b develop https://github.com/raul27868/iptv-pwd.git
cd iptv-pwd
node --version
npm --version
npm install
npm run typecheck
npm run build
npm run dev
```

Abrir la URL de localhost que indique Vite (normalmente http://localhost:5173). Ya existe formulario de diagnóstico Xtream; no introducir credenciales del proveedor HTTP en la PWA HTTPS hasta decidir la arquitectura de acceso.

## Despliegue de prueba en Cloudflare
La configuración `wrangler.jsonc` sirve únicamente los archivos compilados `dist/`; **no existe Worker de API ni proxy de streaming**.

En Cloudflare Dashboard: **Workers & Pages → Create → Import a repository** (la nomenclatura puede variar), autorizar GitHub y elegir `raul27868/iptv-pwd`. Configurar rama de producción **develop**, build command **npm run build**, deploy command **npx wrangler deploy**, root directory del repositorio. Guardar y desplegar. Confirmar la URL real `*.workers.dev` mostrada en Cloudflare; no suponer una URL. Si Cloudflare ofrece otra interfaz para Builds, consultar documentación actual.

Alternativa mediante CLI, autenticándose voluntariamente desde el propio equipo: `npx wrangler login`, `npm run build`, `npx wrangler deploy`. No copiar tokens a Git.

**Advertencia:** la rama de despliegue `develop` es independiente de GitHub `main`; no se fusiona nada a `main`.

## Pruebas iniciales — Hito 0
1. `npm run typecheck` y `npm run build` sin errores.
2. `npm run dev`: verificar pestañas, diseño móvil y etiquetas «Sin probar».
3. En HTTPS publicado: comprobar que la URL carga y el diagnóstico de navegador muestra «HTTPS» y «Contexto seguro: Sí».
4. Verificar que la consola no emite errores propios de la aplicación.
5. Confirmar que no hay solicitudes a proveedores IPTV ni credenciales almacenadas.

La instalación como PWA y el acceso Xtream real siguen pendientes; HLS HTTPS, un segmento MPEG-TS HTTPS y Cast desde Android ya se probaron. Ver `docs/pruebas.md` y `docs/cierre-poc.md`.

## Seguridad
Repositorio **público**. No añadir credenciales, tokens, URLs privadas con usuario/contraseña, capturas que los contengan ni archivos `.env`. No registrar credenciales en logs ni consultas. Evitar pasarlas como querystring donde puedan quedar en historial. Usar únicamente contenidos y servidores autorizados.

## Ramas
- `main`: rama original, sin alterar durante la POC.
- `develop`: trabajo experimental y despliegue provisional.
- Integrar en `main` solo tras validación y autorización explícita.

## Hito 1 — diagnóstico Xtream
Introducir URL base HTTPS, usuario y contraseña en la pestaña Xtream y pulsar «Probar conexión». La aplicación consulta `player_api.php` para `user_info.auth` y después `action=get_live_categories`. Solo muestra resultado resumido y número de categorías; no enumera canales ni guarda credenciales. Si la PWA HTTPS recibe una URL HTTP, no envía ninguna solicitud y comunica riesgo de contenido mixto.

**Limitación importante:** errores CORS, DNS, TLS o desconexión pueden resultar indistinguibles para JavaScript (`TypeError`); la clasificación definitiva exige inspeccionar la consola del navegador o contrastar desde terminal sin compartir credenciales. El proveedor puede registrar la URL de Xtream con credenciales. No compartir pestaña Network ni capturas sensibles.

## Hito 2 — HLS de referencia
La pestaña Vídeo utiliza hls.js y el HLS de prueba público de Mux, exclusivamente HTTPS. Pulsar «Cargar HLS» y después Play en el control del vídeo. Comprobar imagen y sonido en ordenador y POCO; «Detener y liberar» destruye la instancia.

**Importante:** una reproducción correcta no demuestra compatibilidad del servidor Xtream del usuario. La app Linux reproduce correctamente los flujos HTTP de ese proveedor; la PWA publicada con HTTPS está sometida a restricciones de contenido mixto y del navegador. La prueba HLS no usa el servidor privado ni sus credenciales. El HLS puede contener segmentos MPEG-TS; esto no equivale a probar un flujo MPEG-TS directo. Cloudflare solo aloja recursos estáticos, no actúa como proxy.

## Hito 2B — MPEG-TS directo
La pestaña Vídeo mantiene HLS y añade `mpegts.js` para cargar un archivo **MPEG-TS directo** (no playlist HLS) de 10 s con vídeo H.264 y audio AAC. Muestra pública CC0 de DataBrighten: https://databrighten.com/sample-files/ts/. El archivo se solicita directamente desde el navegador, sin pasar por Cloudflare; por tanto, un fallo CORS del host de referencia no demuestra incompatibilidad del códec. No se han probado flujos Xtream HTTP ni directos en vivo. Ver `docs/pruebas.md`.

### Revisión v0.2.1
Se añade una versión visible única por cambio y se cambia la fuente MPEG-TS: tras `NetworkError · Exception` del fichero externo, ahora se descubre un segmento .ts dentro del HLS público de Mux ya validado. La playlist solo se usa como índice del fichero de referencia; la reproducción del .ts se realiza directamente con `mpegts.js`. Los fragmentos pueden durar pocos segundos y esto no prueba emisión IPTV continua.

## Hito 3 — Google Cast (v0.3.0)
La pestaña Chromecast carga bajo demanda el SDK oficial Google Cast Web Sender y presenta el lanzador nativo. Usa el **Default Media Receiver** sin registrar una aplicación propia; con un receptor seleccionado, «Enviar HLS a la TV» carga el mismo HLS HTTPS público de Mux validado en Hito 2. «Desconectar» finaliza la sesión. La aceptación de la solicitud por el SDK **no equivale** a comprobar imagen y sonido, que deben verificarse físicamente. El receptor descarga directamente el contenido, sin retransmisión del navegador. La prueba no utiliza Xtream HTTP ni credenciales.

La prueba exige Chrome compatible con Cast, origen HTTPS y un dispositivo Cast accesible en la red. No confundir la posibilidad de reproducir MPEG-TS en el navegador con que el Default Media Receiver admita TS directo. Fuentes: https://developers.google.com/cast/docs/web_sender/integrate y https://developers.google.com/cast/docs/web_sender.

## Cierre POC y siguiente etapa — v0.3.1
La POC multimedia ha sido validada por el usuario en Android; Cast desde Linux Mint se excluye por no ser necesario. La app Linux en `raul27868/IPTV` es la referencia funcional para catálogo Xtream (TV, VOD, series), EPG y parrilla, preservando la separación de las categorías deportivas 226 y 330. La PWA sigue sin acceso directo al proveedor HTTP y no se implementará una pasarela sin decidir antes seguridad y arquitectura.

Documentos oficiales de esta etapa: [Cierre y evidencia de POC](docs/cierre-poc.md) y [Diseño de integración Xtream en Android](docs/diseno-xtream-android.md).

## D1 — Explorador táctil Xtream v0.4.0 (datos ficticios)
Nueva pestaña **Explorar** como inicio de la PWA. Navegación independiente TV, Películas, Series y Eventos; selector de categorías, búsqueda inmediata, fichas, temporadas/episodios y alternativas de emisión de demostración. Las categorías de eventos 226 y 330 siguen separadas. La navegación muestra ejemplos sintéticos, **no** consulta Xtream, no carga URLs privadas ni inicia reproducción real; las pestañas de diagnóstico Xtream, Vídeo y Chromecast se mantienen disponibles. Próxima fase D2: normalizador de eventos en TypeScript, paridad con los algoritmos Linux. Ver `docs/pruebas.md`.

## D2 — Parrilla de eventos (v0.5.0)
Port inicial de las reglas \`events_normalizer.py\`, \`events_espn.py\`, \`events_schedule.py\`, \`events_merge.py\` y \`event_grid.py\` de \`raul27868/IPTV\` a TypeScript. La pestaña Explorar → Eventos muestra una agenda real calculada a partir de **datos sintéticos**. Incluye nombres con fecha completa, formato compacto y ESPN EST/EDT; conversión IANA por \`Intl\`; agrupación de señales, cruce conservador entre formatos de la misma categoría, confianza de fechas, filtros de día, país, competición, deporte y búsqueda, con alternativas no reproducibles. 226 y 330 no se fusionan.

**Límites:** paridad parcial inicial: no implementa similitud difusa SequenceMatcher de Python, ni la advertencia automática de fecha muy anterior a \`added\` en la versión inicial; no interpreta horarios DST ambiguos; no conecta Xtream ni aplica EPG. Comparar y reforzar con tests de paridad antes de utilizar catálogos reales.

### Revisión D2 v0.5.3 — compatibilidad con reglas de Linux
Se incorporan advertencias de fechas muy anteriores a `added`, anclaje de días compactos en su propia zona horaria, alias explícitos de equipos, controles de compatibilidad por país y preservación de registros no interpretables como entradas independientes. Se añaden seis casos de regresión basados en las pruebas Python de `raul27868/IPTV`. Las verificaciones de zona horaria con DST ambiguo y similitud difusa de Python siguen abiertas; no se declara equivalencia completa.

### Revisión v0.5.4 — Cierre D2 y diseño D3
El usuario confirmó Cloudflare `Ready` y **12/12 pruebas automáticas aprobadas** en Linux Mint para D2 v0.5.3. Se cierra la primera adaptación funcional de la parrilla; no se declara equivalencia total con Python. El diseño de integración del proveedor HTTP (D3) se documenta en [docs/d3-arquitectura-xtream.md](docs/d3-arquitectura-xtream.md). **No se ha desplegado ningún proxy ni se han utilizado credenciales reales.** La etiqueta visible de documentación pasa a `v0.5.4`.

### D3.1 v0.5.5 — diagnóstico HTTPS anónimo
Se añade [guía de verificación](docs/d3-1-verificacion-https.md) y `scripts/probe_xtream_https.py` para comprobar **solo un endpoint HTTPS oficial conocido**, sin usuario/contraseña ni enumeración de puertos. Ejecutar localmente tras conocer la dirección real facilitada por el proveedor. No se ha habilitado backend, pasarela ni acceso Xtream real.

## D3.2 — Adaptador de catálogo (v0.6.0)
D3.1 queda cerrado provisionalmente por fallo TLS del endpoint HTTPS probado; el proveedor no tiene prevista su habilitación, según el usuario. La pestaña Explorar utiliza ahora `src/catalog-adapter.ts` para convertir respuestas Xtream totalmente ficticias (`src/catalog-fixtures.ts`) en categorías, TV, VOD y series con temporadas/episodios. La parrilla 226 y 330 sigue independiente. Nueve nuevas pruebas de catálogo (`npm test`). Sin credenciales, pasarela, API real ni reproducción del proveedor.

## POC Xtream real basada en v0.6.1
Rama independiente poc-xtream-real-v061: añade pestaña de catálogo real con Worker mismo origen y credenciales opcionalmente cifradas en Android. Sin reproducción Xtream. Consultar docs/poc-xtream-real-v061.md; no modificar despliegue actual.

### Revisión v0.6.1-poc.2 — controles preventivos
Cloudflare Access (JWT RS256 validado también en Worker), hostname exclusivo, sin previews, API apagada por defecto, cuota global persistente (10 admisiones/60 s, 100 totales, ventana 30 min). Durable Object SQLite separado compatible con Workers Free; limita consultas al proveedor, no todas las invocaciones de la cuenta. No se ha desplegado; primero validar offline y pedir aprobación de despliegue apagado; activación autenticada HTTP necesita autorización adicional. Ver [guía operativa POC](docs/poc-xtream-real-v061.md).

### Revisión v0.6.1-poc.3 — conexión Xtream explícita
La acción Conectar verifica primero la autenticación contra `player_api.php` sin acción, con el mismo criterio de la prueba HTTP Linux Mint v0.6.5 (auth=1). El Worker solo devuelve el resultado de autenticación; únicamente después se consultan categorías, contenidos y fichas. Sin nueva infraestructura; mismas barreras Access, cuota, ventana e interruptor. POC aún sin validación real de conexión desde Cloudflare; sin reproducción ni proxy de vídeo.

### Revisión v0.6.1-poc.4 — compilación
Corrección de referencia DOM no nula en funciones internas de Xtream REAL (TS18047). Sin cambio de flujo ni infraestructura; pendiente comprobar build/dry-run.

### Revisión v0.6.1-poc.5 — diagnóstico Access
Diagnóstico de fallo de claves públicas y verificación RSA por etapas (sin token, correo ni detalles privados), invocación explícita de fetch del runtime y metadata JWK RS256. La API permanece apagada durante la validación; ningún control se omite.

### Revisión v0.6.1-poc.6 — claves públicas Access temporales
Alternativa de laboratorio para el fallo de descarga desde el Worker: el operador obtiene las claves públicas del endpoint HTTPS oficial y configura un snapshot con validez máxima de 2 h. Permanece la validación completa de la firma y los claims del JWT, sin fallback inseguro ni cambios en la cuota. Consultar [la guía operativa](docs/poc-xtream-real-v061.md). API apagada hasta comprobar Access.

### v0.7.0 — piloto funcional semanal Android
El operador confirmó autenticación Xtream real y obtención de categorías en v0.6.1-poc.6. La nueva versión prepara TV/VOD/Series reales, fichas, episodios, parrillas 226/330 separadas y apertura por gesto en VLC Android. Se conserva la bóveda cifrada v1 y se solicita almacenamiento persistente local cuando el navegador lo permite. Manifiesto para acceso desde pantalla de inicio; sin caché offline de credenciales ni medios.
Modo semanal separado de la prueba de 30 minutos, con 200 admisiones/día UTC, 1.400 totales, 10/60 s. API apagada hasta activación explícita. Sin streaming por Cloudflare. Véase [guía del piloto semanal](docs/piloto-semanal-v070.md). El 1/1/2027 el operador confirmó acceso a v0.7.0, reproducción real en VLC Android y envío a la televisión con Cast desde VLC. Build y dry-run también confirmados. Pendientes: verificación específica TV/VOD/series/parrilla por separado, instalación/recuperación de la bóveda y continuidad semanal. No se ha validado Cast directo desde la pestaña experimental.
