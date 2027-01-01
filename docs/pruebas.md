# Registro de pruebas — IPTV PWA

Este documento combina los planes históricos de pruebas con los resultados comunicados posteriormente. **Para el estado actual ver [cierre-poc.md](cierre-poc.md)**; las tablas antiguas «Pendiente» son registros originales, no el estado vigente.

## Hito 0
| Prueba | Resultado | Evidencia no sensible |
| --- | --- | --- |
| Node y npm compatibles | Pendiente | `node -v`, `npm -v` |
| `npm run typecheck` | Pendiente | Mensaje terminal |
| `npm run build` | Pendiente | Mensaje terminal |
| `npm run dev` en PC | Pendiente | URL localhost y pantalla |
| Navegación tres pestañas | Pendiente | Observación visual |
| Cloudflare HTTPS en móvil | Pendiente | URL pública sin datos sensibles |
| Contexto seguro en HTTPS | Pendiente | Indicador «Sí» |

## Hitos 1–3 (NO implementados)
| Prueba | Resultado |
| --- | --- |
| Xtream acceso API | Implementado; pendiente de prueba real |
| CORS, contenido mixto, autenticación | Implementado parcialmente; pendiente de prueba real |
| HLS público y HLS Xtream | Sin probar |
| MPEG-TS directo | Sin probar |
| Chromecast real | Sin probar |

**No copiar en este documento contraseñas, URL con credenciales, tokens, capturas con datos privados ni listas IPTV.**

## Hito 1 — prueba desde Chrome PC y POCO
1. Abrir la URL HTTPS publicada (no localhost). Introducir URL base del servidor **sin parámetros**, usuario y contraseña; nunca enviar credenciales por el chat.
2. Si el servidor es HTTP, confirmar que se indica «Contenido mixto» y que no se envía la solicitud.
3. Si es HTTPS, pulsar «Probar conexión». Documentar resumen, estados y número de categorías; **no copiar URLs ni cabeceras que contengan credenciales**.
4. Repetir desde Chrome PC y POCO. Comprobar «Borrar datos» y que recargar elimina credenciales.
5. Ante error genérico, inspeccionar consola de Chrome localmente para distinguir CORS, certificado, DNS, conexión o redirección. No subir capturas sensibles.

## Hito 2 — HLS público, pendientes de ejecución real
| Navegador | Carga del manifiesto | Imagen | Sonido | Pausar/reanudar | Detener | Resultado |
| --- | --- | --- | --- | --- | --- | --- |
| Chrome PC | Pendiente | Pendiente | Pendiente | Pendiente | Pendiente | Pendiente |
| Chrome POCO X3 NFC | Pendiente | Pendiente | Pendiente | Pendiente | Pendiente | Pendiente |

Pasos: abrir Cloudflare HTTPS, pestaña Vídeo, pulsar «Cargar HLS» y después Play. Verificar que se ve vídeo y se oye audio (revisar volumen y silencio); pausar y reanudar; detener; comprobar otra vez. Si falla, copiar solo la categoría y detalle del error, no URL con secretos. La prueba HLS pública no valida el servidor Xtream HTTP del usuario. El reproductor se destruye al abandonar la pestaña.

## Hito 2B — MPEG-TS directo (pendiente de validación)
Fuente: DataBrighten muestra CC0 de 10 s H.264/AAC, URL HTTPS pública sin manifiesto HLS. Abrir la PWA HTTPS desde Chrome Linux Mint y Chrome POCO, pestaña Vídeo, pulsar «Cargar MPEG-TS» y luego Play. Confirmar imagen, sonido, pausa y fin, botón «Detener TS»; repetir tras recargar. Si aparece «Error mpegts.js», registrar categoría y mensaje, sin URLs privadas. Si el navegador no puede descargar por CORS o red, marcar **inconcluso sobre el códec**. Este archivo finito NO valida MPEG-TS en directo ni el servidor Xtream HTTP.

| Navegador | Carga fichero | Imagen | Sonido | Estado |
| --- | --- | --- | --- | --- |
| Chrome Linux Mint | Pendiente | Pendiente | Pendiente | Pendiente |
| Chrome POCO X3 NFC | Pendiente | Pendiente | Pendiente | Pendiente |

## Hito 2B revisión v0.2.1 (tras error NetworkError Exception)
- La referencia externa DataBrighten produjo NetworkError/Exception, sin evidencia suficiente para diferenciar CORS de otra falla de red.
- Para aislar la fuente, se usa un segmento .ts de Mux, descubierto al consultar la playlist de referencia que ya funcionaba en HLS. La reproducción de ese segmento utiliza **mpegts.js directamente**, no hls.js ni su playlist.
- En Linux Mint y Android: verificar versión visible `v0.2.1`, pulsar «Cargar MPEG-TS» y luego Play. Registrar reproducción con imagen y sonido. El segmento puede durar unos segundos. Un fallo en la búsqueda de segmento o NetworkError sigue siendo inconcluso sobre el códec.
- La verificación de una emisión IPTV MPEG-TS continua sigue pendiente.

## Hito 2B — resultado comunicado por usuario (31-12-2026)
- Tras cambiar a la fuente MPEG-TS obtenida de Mux en v0.2.1, el usuario confirmó que **funciona**, sin detallar separadamente ambos dispositivos. No inferir compatibilidad con IPTV HTTP ni streaming TS continuo.

## Hito 3 — Google Cast v0.3.0 (pendiente de prueba física)
1. Confirmar que Cloudflare publica el commit Hito 3 y la etiqueta visible `v0.3.0`.
2. Abrir la PWA HTTPS desde Chrome compatible con Cast en Linux Mint o POCO; ambos en la misma red que el receptor Cast.
3. Entrar en pestaña Chromecast: comprobar «SDK Cast preparado» y aparición del icono nativo Cast. Si no aparece, anotar navegador, mensaje y si hay dispositivos compatibles en la red.
4. Seleccionar receptor; comprobar «Receptor conectado». Pulsar «Enviar HLS a la TV»; confirmar visualmente imagen, sonido y respuesta a la selección.
5. Pulsar «Desconectar»; comprobar que termina la sesión. Repetir desde el segundo dispositivo.
6. No introducir credenciales Xtream. Un resultado «HLS aceptado por el receptor» solo confirma aceptación de la solicitud; no reproducción real de audio/vídeo.

## Resumen actualizado 31/12/2026 — POC multimedia cerrada
- HLS público HTTPS: usuario confirmó reproducción en Android y Linux Mint.
- MPEG-TS: primera fuente falló por NetworkError; revisión v0.2.1 con segmento TS de Mux: usuario confirmó funcionamiento («Ahora sí»), sin especificar dispositivos individualmente.
- Cast: versión v0.3.0; usuario confirmó funcionamiento desde Android. Linux Mint mostró «SDK Cast no disponible»; no es requisito.
- Xtream: proveedor HTTP:80 accesible con 401 sin credenciales; no disponible HTTPS en puertos 80/443 probados; integración real pendiente.
- Cierre documentado en [cierre-poc.md](cierre-poc.md). Diseño del siguiente ciclo en [diseno-xtream-android.md](diseno-xtream-android.md).

## D1 v0.4.0 — pruebas manuales pendientes
1. Confirmar commit y etiqueta visual `v0.4.0` en la PWA Cloudflare.
2. Abrir **Explorar** en Chrome Android. Cambiar TV / Películas / Series / Eventos; comprobar las categorías y la búsqueda (incluido cero resultados y teclado móvil).
3. En Series abrir una ficha, alternar temporadas y tocar episodio: aparece aviso demo, no reproducción privada.
4. En Eventos seleccionar categoría 226, comprobar dos ejemplos y «Hora de emisión probable» solo en el caso previsto. Cambiar a categoría 330 y comprobar que son eventos distintos, no fusionados.
5. En TV y Películas seleccionar elementos y verificar ficha. Tocar señales demo: no se abre URL privada ni se inicia vídeo.
6. Volver a Xtream, Vídeo y Chromecast; comprobar que no se han perdido las pruebas de laboratorio. No introducir contraseñas en D1.
7. Repetir navegación en Linux Mint. Cloudflare confirma build; la prueba en dispositivos corresponde al usuario.

### Revisión v0.4.1
Se corrige el tipo nullable de la posición del cursor del campo de búsqueda. Etiqueta visible actual: `v0.4.1`.

## D2 v0.5.0 — agenda con datos sintéticos, pendiente de validación
1. Verificar versión v0.5.0. Explorar → Eventos → 226: debe haber evento fechado agrupando dos señales + dos variantes compactas; evento adicional con «Hora de emisión probable». Cambiar a 330: hockey, fútbol con español, golf, dardos y deporte sin identificar, sin mezclar categoría 226.
2. Cambiar Día, País, Competición, Deporte y usar búsqueda. Verificar que la agenda queda sin resultados cuando no hay coincidencias.
3. En 330 comprobar que el horario EST 18:30 se convierte a Madrid 00:30 **del día siguiente** en diciembre.
4. Cambiar zona de visualización; debe cambiar fecha/hora de presentación, conservando la identidad de la señal. Orígenes configurables son hipótesis para los otros formatos, no afectan EST explícito.
5. Abrir detalle y señales: «Calidad no indicada» cuando falta calidad. Pulsar señal no debe abrir stream real.
6. Ejecutar \`npm run typecheck\` y \`npm run build\` en Cloudflare; después confirmar navegación Android. Paridad de pruebas automatizadas Python/TS será ampliada antes de catálogo real.

### Corrección D2 v0.5.1
Se corrige el escape de las plantillas HTML de la agenda, se elimina una función no utilizada y se añaden 6 pruebas de regresión (con `npm test`). Versionado visible `v0.5.1`. No afirmar paridad total con Python ni despliegue exitoso hasta ejecutar el build.

### Revisión D2 v0.5.2
Corrección del estrechamiento de nulabilidad del nodo DOM de la agenda: se guarda una referencia no nula antes de entrar en funciones anidadas. Sin cambios funcionales intencionales; compilación Cloudflare y pruebas pendientes de ejecutar.

### Revisión D2 v0.5.3 — ampliación de paridad con Linux
- El usuario confirmó que `v0.5.2` compila en Cloudflare y la interfaz es correcta en Android.
- Añadidas 6 comprobaciones automáticas sobre fechas antiguas, ancla local de `added`, alias, independencia de registros no interpretables, EST/EDT y competencia sin país inequívoco.
- Esta revisión exige `npm test && npm run build` antes de validar Android; no se presupone que pasen.

## Cierre D2 confirmado por el usuario — 31/12/2026
- `v0.5.3`: Cloudflare rama `develop`, build `Ready` (comunicado por el usuario).
- Linux Mint: `npm test` → **12 tests, 12 pass, 0 fail**, duración 315,7208 ms; registro compartido por el usuario.
- D2: cierre de la primera adaptación funcional, sin atribuir paridad exhaustiva con Python ni acceso Xtream real.
- Paso siguiente: arquitectura D3 documentada en [d3-arquitectura-xtream.md](d3-arquitectura-xtream.md), **sin usar credenciales reales ni implementar pasarela**.

## D3.1 v0.5.5 — preparación de diagnóstico de HTTPS
- Compilación Cloudflare de v0.5.4 confirmada por el usuario.
- Añadidos `scripts/probe_xtream_https.py` y cuatro tests unitarios Python sin red en `tests/test_probe_xtream_https.py`; deben ejecutarse localmente.
- **No** se ha probado aún el endpoint HTTPS oficial del proveedor ni autorizado acceso con credenciales.
- Guía: [d3-1-verificacion-https.md](d3-1-verificacion-https.md).

## D3.1 — cierre provisional
- Resultado comunicado por el usuario: `endpoint_reachable=false`, `error_category=tls_error` para el endpoint HTTPS probado. No se prevé habilitación HTTPS. No supone comprobación de todos los endpoints posibles.

## D3.2 v0.6.0 — pruebas pendientes
- Ejecutar `npm test` (12 pruebas D2 + 9 nuevas de catálogo) y `npm run build`; el build de Cloudflare no ejecuta necesariamente `npm test`.
- Android: TV, Películas y Series muestran categorías y contenido ficticio, búsqueda y temporadas; Eventos mantiene categorías 226/330 separadas y la parrilla D2.
- Sin peticiones al proveedor, backend, credenciales ni reproducción Xtream real. D3.3 requiere decisión de seguridad.

## POC v0.6.1-poc.2 — controles preventivos
- Pruebas automáticas Node offline: regresión catálogo/eventos, bóveda, bloqueo de origen/host/Access, JWT RS256 firmado con claves sintéticas, autorización sin fetch, reserva previa, límites de cuota y ventana; Durable Object con storage simulado.
- Validación del runtime real SQLite/Access y publicación: pendiente; ningún secreto, proveedor ni despliegue utilizado. Ejecutar `npm test`, `npm run build`, `npx wrangler deploy --dry-run --config wrangler.poc.jsonc` desde el checkout real antes de autorizar siquiera un despliegue apagado.

## POC v0.6.1-poc.3 — autenticación explícita y catálogo
- 49/49 pruebas Node offline aprobadas: 43 regresión previa + 6 nuevas (login sin action, auth aceptada/rechazada, respuesta inválida, controles de cuota, secuencia cliente login → categorías → items y no sesión si login falla).
- v0.6.1-poc.2 desplegada apagada; usuario confirmó bloqueo de acceso inicial y autenticación de Cloudflare Access. No confirma todavía JWT interno, cuota real ni conexión HTTP del proveedor.
- v0.6.1-poc.3 pendiente de build/dry-run Linux Mint, despliegue autorizado y prueba manual real. No reproducir vídeo ni consultas autenticadas sin autorización separada.

## POC v0.6.1-poc.6 — snapshot de claves públicas
- 51/51 pruebas Node offline; firma real de fixture RSA, rechazo de firma falsa, claims incorrectos, kid desconocido, ausencia de JWT, snapshot inválido/duplicado/caducado o futuro, cero fetch de claves y API apagada. Dos pruebas Python del preparador (sin llamadas de red).
- Pendientes compilación/despliegue autorizado, descarga real desde Linux y comprobación de Access. No se ha consultado al proveedor Xtream.

## POC v0.6.1-poc.6 — primera validación real (2027-01-01)
- El operador confirmó que, tras configurar el snapshot de claves públicas y activar la ventana experimental autorizada, la interfaz cargó, la autenticación Xtream funcionó y se obtuvieron categorías reales del proveedor.
- Evidencia manual comunicada por el operador, no auditoría independiente: no se registran credenciales, IDs de catálogo, nombres ni URLs de reproducción. No se dispone de recuentos por tipo, evidencia de fichas de películas/series, reproducción de vídeo ni Cast del proveedor.
- El nuevo objetivo solicitado es una versión funcional Android con disponibilidad mínima de una semana; no prolongar la campaña de 30 min ni resetear su Durable Object. La activación siguiente, sus límites y el método de reproducción se deciden por separado.

## v0.7.0 — piloto funcional semanal (preparado, no desplegado)
- 60/60 pruebas Node offline (51 de regresión + 9 semanales) y 3/3 pruebas Python del preparador HTTPS sin red. Cubren ventana exacta de siete días, 200/día UTC, 1.400 totales, cuota deslizante, estado persistente simulado sin reset, aislamiento del interruptor y cuota anteriores, login con origen fijo, extensiones/IDs y categoría estricta, intent VLC escapado y paquete fijo sin fallback, eventos separados, caché en memoria y snapshot RSA semanal (caducidad, rotación, firma, identidad).
- Intento de instalación de dependencias offline: ENOTCACHED (zod no disponible). No se pudo ejecutar typecheck/build en este entorno (tsc no instalado); Chromium local tampoco tiene binario, por lo que su prueba DOM no se ejecutó. No declarar compilación ni prueba visual en esta fase.
- Pendientes scripts locales npm test/build/dry-run, despliegue autorizado apagado, política Access, activación por separado y comprobaciones manuales de acceso, catálogo, VLC, bóveda e instalación en Android. Sin nueva llamada real al proveedor hasta autorización.

## v0.7.0 — validación manual real (2027-01-01)
- El operador ejecutó 60/60 pruebas Node en Linux Mint, `npm run build` OK (TypeScript y Vite) y `wrangler deploy --dry-run --config wrangler.poc.jsonc` OK. Bindings POC_QUOTA, ASSETS y POC_MODE=weekly-v1. Aviso de tamaño JS no bloqueante. Versión desplegada y accesible confirmada por el operador.
- Confirmó «Funciona la reproducción en Android con VLC» y, tras probar Cast desde VLC sobre la misma red Wi-Fi, «Perfecto. Funciona». Evidencia manual del circuito PWA–VLC Android–TV; no implica que todos los contenidos o códecs, ni Cast directo desde la pestaña de laboratorio, estén validados.
- No se guardan secretos, URLs autenticadas, catálogo privado, ni capturas. No se ha medido duración, calidad, consumo del móvil ni permanencia de siete días. Pendientes pruebas diferenciadas TV/VOD/series, parrillas 226/330, bóveda al cerrar/reabrir y continuidad durante la semana. No reiniciar campaña, ampliar cuotas, cambiar configuración ni desplegar de nuevo por esta actualización de documentación.
