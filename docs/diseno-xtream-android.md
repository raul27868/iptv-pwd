# Diseño de integración Xtream — IPTV web para Android

**Estado:** propuesta de arquitectura, no implementación · **versión documental:** v0.3.1 · **fecha:** 31/12/2026.

## 1. Objetivo y decisiones firmes

Extender la PWA `raul27868/iptv-pwd` (Chrome Android + Cloudflare HTTPS) con exploración de TV, películas, series y eventos Xtream, reutilizando la semántica y las reglas verificadas en la app Linux `raul27868/IPTV`.

**No confundir** esta aplicación web con una APK nativa. El usuario ha validado HLS, segmento MPEG-TS y Cast con contenidos públicos HTTPS, pero el proveedor Xtream de referencia usa HTTP. No se conectará la cuenta real ni se construirá un proxy sin una decisión explícita de arquitectura y seguridad.

**No fusionar las categorías de eventos 226 y 330**. Son categorías separadas en Linux y se mantienen así. Los identificadores son ejemplos específicos de este proveedor, nunca constantes universales del modelo.

## 2. Inventario verificable de la aplicación Linux

Fuente: `raul27868/IPTV` rama `master`; `README.md`, `XTREAM_PERFILES.md`, `xtream_browser.py`, `xtream_search.py`, `xtream_epg.py`, `events_normalizer.py`, `events_espn.py`, `events_schedule.py`, `events_merge.py`, `event_grid.py`.

| Dominio | Comportamiento Linux | Contrato web propuesto |
| --- | --- | --- |
| Conexión Xtream | Perfil de servidor con categorías TV/VOD/series | Pantalla de conexión, diagnóstico, estados y catálogo; sin persistir secretos por defecto |
| Catálogo | `get_live_categories`, `get_vod_categories`, `get_series_categories`; contenidos por categoría | Carga de categorías al conectar; contenidos *bajo demanda*; caché temporal en memoria por categoría |
| TV | Canales con búsqueda, ficha y EPG corta | Lista compacta de canales, búsqueda, detalle y «Reproducir» solo cuando ruta técnica sea viable |
| VOD | Películas con información detallada | Filtros/categorías, ficha de película y reproductor |
| Series | Series, temporadas y episodios consultados al abrir | Navegación serie -> temporada -> episodio; sin cargar todo de antemano |
| Búsqueda | Búsqueda local en categoría y global incremental | Primero búsqueda por categoría; búsqueda global incremental con indicadores de progreso y cancelación |
| Eventos | Normalización de varios formatos de nombres, horarios y señales | Adaptación de lógica pura a TypeScript con pruebas de paridad basadas en ejemplos anonimizados |
| Parrilla | Hora, Encuentro, Competición, Señales, Observaciones | Agenda vertical táctil; mismo esquema de datos y significado de columnas |
| Google Cast | Selección de reproductor y distintas rutas de emisión | Mantener integración Web Sender validada; prueba real por cada familia de formato/origen |

Las operaciones de API son **lecturas compatibles Xtream** y pueden variar según el proveedor. En TV `get_live_streams&category_id=…`; VOD `get_vod_streams&category_id=…` y `get_vod_info`; series `get_series&category_id=…` y `get_series_info`. La EPG corta puede faltar o ser inexacta. No asumir buscador global remoto universal.

## 3. Pantallas adaptadas a Android

1. **Inicio**: acceso rápido a TV, Películas, Series y Eventos; estado de la conexión y botón Cast.
2. **TV**: selector de categoría -> lista de canales con nombre y búsqueda -> detalle de canal -> reproducir/enviar.
3. **Películas**: categorías -> lista -> ficha (metadatos) -> reproducir.
4. **Series**: categorías -> lista -> temporadas -> episodios -> reproducir.
5. **Eventos**: categoría 226 *o* 330 -> día, búsqueda, país, competición, deporte -> fichas ordenadas por hora -> señales disponibles -> seleccionar y reproducir.
6. **Ajustes**: conexión, preferencias horarias, diagnóstico, actualización manual y privacidad.

Patrón móvil: navegación inferior o menú, listas verticales, filtros en panel desplegable, controles grandes para uso táctil; no intentar replicar el `Treeview` de Tkinter. El contenido debe poder consultarse sin abrir el reproductor.

## 4. Contrato de la parrilla heredado de Linux

- Categorías 226/330 **se consultan y normalizan de forma independiente**, sin integración entre ellas.
- Etiquetas: `Hora`, `Encuentro`, `Competición`, `Señales`, `Observaciones`.
- `Observaciones` muestra **«Hora de emisión probable»** solo cuando la fecha es inferida; queda en blanco para fecha declarada o corroborada.
- La agenda **no es una EPG con duración**: no inventar inicio fiable, fin, resultado ni indicador de «En directo».
- `added` es fecha de alta de la entrada, **no** fecha confirmada de emisión.
- Hora de visualización predeterminada `Europe/Madrid`; zonas de origen configurables de los formatos anteriores: fecha completa `UTC`, hora compacta `America/New_York`. Estas zonas son hipótesis, no datos confirmados por proveedor.
- Para nombres ESPN con `EST`/`EDT` explícitos, respetar desplazamiento fijo correspondiente. Fecha mes/día sin año: inferencia condicionada por `added` (máximo 60 días), con advertencia.
- No fusionar señales de eventos con horas distintas; conservar `stream_id`, procedencia, idioma y calidad (si no se indica, **«Calidad no indicada»**).
- Filtros por día, país, competición, deporte y texto; «Incluir registros antiguos» opcional; detalle con alternativas de emisión.
- Aprovechar estructura exportada `iptv-events-v3`, **sin URL con credenciales**, como contrato de pruebas.

## 5. Arquitectura: tres problemas diferentes

```text
                      Chrome Android · PWA HTTPS
                                |
                   [A] catálogo y metadatos Xtream
                                |
       ¿Endpoint HTTPS real? --sí--> API HTTPS del proveedor
                 |
                 no
                 v
     Evaluar alternativas con consentimiento y seguridad
     (p. ej. intermediario limitado para metadatos)
                                |
                   categorías / TV / VOD / series
                                |
                   [B] reproducción local
                    HLS/MPEG-TS del proveedor
                                |
          ¿URL de medios HTTPS y compatible? -> reproductor web
                 |
                 no -> bloqueo mixto/códec/red: investigar por separado
                                |
                   [C] Chromecast
             receptor obtiene el contenido
                  desde su propia red
               ¿URL accesible/compatible para TV?
```

### A. Catálogo HTTP

Una PWA HTTPS no puede consultar por `fetch` una API HTTP pública del proveedor mediante la ruta directa actual: hay restricciones de *mixed content* y potencialmente CORS. Las cabeceras CORS del proveedor no eliminan la política de contenido mixto. En el host probado: HTTP:80 responde `401` sin credenciales; HTTPS:80 falla por TLS; HTTPS:443 rechaza conexión. Aún podría existir **otro endpoint/puerto HTTPS**.

**Orden de decisión:**
1. Preguntar al proveedor o verificar contractualmente un endpoint HTTPS válido y sus formatos multimedia, sin enviar credenciales a sitios de terceros.
2. Si no existe, diseñar una pasarela HTTPS **solo de catálogo** de acceso restringido, *no un proxy abierto*: autenticación propia, allowlist fija del origen y rutas, límites de tiempo/tamaño, rate limit, cero caché de respuestas sensibles y ausencia de registro de credenciales. **Advertencia:** el tramo al servidor Xtream continuaría siendo HTTP en claro; HTTPS entre navegador y pasarela no corrige ese riesgo. Requiere aceptación explícita del usuario antes de implementar o enviar credenciales.
3. Considerar cliente nativo Android si el proveedor requiere medios HTTP incompatibles con la web, o un servicio propio de acceso fiable y autorizado. No asumir que una pasarela de catálogo arregla reproducción o Cast.

Las consultas Xtream suelen incorporar usuario y contraseña en query strings; pueden quedar visibles para proveedor e intermediarios. No guardar en `localStorage`, URL de navegación, Git, Analytics, consola ni capturas. No dar por resuelto el problema por cifrar solo una de las conexiones.

### B. Vídeo local

- La POC demuestra HLS HTTPS con `hls.js` y un segmento .ts HTTPS con `mpegts.js`; no demuestra emisiones del servidor HTTP.
- Detectar por cada entrada contenedor real, códec, respuesta HTTP, redirecciones, CORS y permisos del navegador, **sin mostrar URL autenticada**.
- Una petición `fetch` a vídeo HTTP desde PWA HTTPS también puede ser bloqueada. Los medios HTML pueden además sufrir autoactualización de HTTP a HTTPS. No planear una ruta como si ya funcionara.
- Si se necesita un relé/transcodificación de vídeo, es un proyecto aparte con recursos, costes, seguridad y autorización del servicio; **no** incorporarlo por defecto a Cloudflare Workers.

### C. Google Cast

La POC confirma Web Sender desde Android hacia un receptor con **HLS HTTPS público**. En Cast el receptor descarga por sí mismo la URL del medio: debe poder resolverla y acceder a ella, autenticarse si procede y soportar el formato/códec. La aceptación de `loadMedia` no garantiza imagen/sonido; verificarlo en TV. No trasladar sin prueba URLs HTTP Xtream ni exponer credenciales en la URL Cast. Linux Mint Cast no es requisito para esta aplicación.

## 6. Modelo de datos inicial (sin secretos)

```text
Category { id, name, kind: tv|vod|series|events }
Channel  { streamId, categoryId, name, icon?, epgRef? }
Movie    { streamId, categoryId, name, extension?, metadata? }
Series   { seriesId, categoryId, name, seasons? }
Episode  { episodeId, season, episode, title, extension? }
Event    { categoryId, localDate?, localTime?, match, competition?,
           country?, sport?, signals[], observations?, confidence, warnings[] }
Signal   { streamId, language?, quality?, sourceVariants? }
```

El `categoryId` debe formar parte de la identidad de un evento; no unir las categorías por defecto. Los enlaces de reproducción se construyen **solo al iniciar**, sin persistirlos ni exportarlos.

## 7. Implementación incremental y condiciones de aceptación

| Fase | Entregable | Validación necesaria |
| --- | --- | --- |
| D0 | Diseño y cierre POC (este documento) | Confirmar alcance y seguridad |
| D1 | UI móvil con datos sintéticos/anónimos | Navegación TV/VOD/series/eventos sin conexión real |
| D2 | Adaptar normalizador y parrilla de Linux a TypeScript | Pruebas de paridad: formatos, zonas, categorías separadas, confianza |
| D3 | Decisión de acceso API Xtream HTTP | Protocolo viable y riesgo aceptado antes de usar credenciales |
| D4 | Catálogo real leído por categorías | Número de categorías, carga selectiva, fallos y tiempos |
| D5 | Reproducción real local | Imagen y sonido por formato en Android |
| D6 | Cast de contenido del proveedor | Imagen y sonido en TV; identificar bloqueos de red/códec/autorización |

**No pasar D4/D5/D6 por válidos apoyándose en el éxito HLS/Cast de contenidos públicos.** Los posibles fallos del acceso real deben registrarse por separado.

## 8. Prioridades y decisiones fuera de alcance por ahora

- Primera entrega: TV y eventos (parrilla) con datos ficticios; estructura lista para VOD y series. La selección final de prioridad sigue siendo del usuario.
- Sin migrar código Python de interfaz Tkinter: reutilizar reglas y ejemplos como especificaciones y pruebas.
- Sin backend, almacenamiento permanente de credenciales, scraping de guías, proxy de streaming ni APK Android a menos que se decida expresamente.
- Sin cambios en `main`; toda experimentación en `develop`, con versión visible única por cambio.
