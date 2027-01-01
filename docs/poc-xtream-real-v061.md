# POC Xtream real basada en v0.6.1

Rama: poc-xtream-real-v061. Commit base: 5735b758. Versión visible: v0.6.1-poc.6.

## Objetivo y límites
Consultar exclusivamente metadatos de TV, películas, series y episodios mediante Chrome Android → HTTPS Worker aislado → HTTP proveedor autorizado. NO incluye reproducción Xtream, proxy multimedia, Cast del proveedor ni transcodificación. Las categorías 226 y 330 siguen independientes. La PWA anterior, main y develop se mantienen intactos.

Las contraseñas se cifran opcionalmente en Android con AES-GCM/PBKDF2 (frase de 12+ caracteres; solo blob en localStorage). La frase no sale del dispositivo. Tras desbloquear, las credenciales se envían por HTTPS al Worker, pero el GET HTTP al proveedor lleva usuario y contraseña SIN CIFRAR en el querystring. Existe riesgo de interceptación, logs del proveedor y compromiso del navegador. La bóveda no equivale a Android Keystore. No introducir datos reales hasta autorización explícita del operador y acceso autorizado al catálogo.

## Barreras de v0.6.1-poc.2
- Worker separado: `iptv-xtream-v061-poc`, archivo `wrangler.poc.jsonc`; previews desactivadas, sin rutas ni dominios alternativos.
- Access específico del Worker/hostname (NO una política para todos los Workers), permitir exclusivamente la cuenta/correo autorizado, sin bypass; firma RS256. El Worker comprueba HTTPS, hostname exacto, JWT de aplicación firmado (`Cf-Access-Jwt-Assertion`, emisor del equipo, audiencia, correo, tiempo y firma RS256 con JWKS HTTPS). No confía en cabeceras de identidad sin firma. Static Assets no propaga `ctx.access`, por lo que todas las rutas pasan primero por la verificación JWT. Fuente: https://developers.cloudflare.com/workers/configuration/cloudflare-access/ y https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/
- POST mismo origen con clave privada independiente; no aceptar host/acción libre, IDs no válidos, redirecciones upstream ni cuerpos de solicitud mayores de 4096 bytes. Solo origen HTTP fijado por el operador: sin ruta, parámetros, credenciales ni destinos privados literales. Esto no valida por sí solo DNS del proveedor; usar exclusivamente el host legítimo conocido.
- La API está deshabilitada si falta `POC_ENABLED=YES`, inicio UTC válido, cualquier configuración de Access, secreto Xtream o binding de cuota.
- Una ventana fija de **30 min** desde `POC_STARTED_AT` (UTC ISO canónico). Una reserva global atómica por consulta autorizada, previa al fetch: **10 en cualquier intervalo deslizante de 60 s** y **100 en toda la POC**. Se cuentan también intentos fallidos y reservas sin fetch; no se reintenta automáticamente. Se revalida el tiempo antes de enviar y se limita el timeout al menor entre 25 s y tiempo restante; no garantiza cancelar upstream si ya recibió la petición.
- Durable Object SQLite singleton: `POC_QUOTA` / `PocQuota`, migración `quota-v1`. Persiste únicamente inicio y marcas temporales, no credenciales, correos, URLs ni catálogo. No hay reset automático al desplegar, reiniciar, apagar o cambiar el inicio una vez admitida una consulta. Una segunda campaña requerirá otro diseño y aprobación. Fallo de binding, estado inconsistente o reserva no disponible implica 503 sin fetch.
- Observabilidad deshabilitada en config. No compartir logs, capturas de Network, JWT, IDs de cuenta, correo, rutas autenticadas ni secretos. Consultar solo resultados agregados no sensibles.
- Workers Free: límite compartido de cuenta 100.000 invocaciones/día y CPU 10 ms/invocación; la cuota de 100 limita intentos al proveedor, NO todas las invocaciones de Cloudflare (JWT, assets, rechazos, etc.) ni otros Workers. Durable Objects SQLite está disponible en Free con sus propios límites. No contratar Paid ni cambiar límites/controles de toda la cuenta. Las listas grandes pueden exceder límites CPU/memoria/plazo; pendiente medir. Fuente: https://developers.cloudflare.com/workers/platform/limits/ y https://developers.cloudflare.com/durable-objects/platform/limits/

## Validación offline (Linux Mint)
1. Verificar repo, rama `poc-xtream-real-v061`, HEAD y cambios locales antes de actualizar; no borrar archivos no versionados.
2. `npm test` (incluye pruebas sintéticas JWT, cuota y seguridad).
3. `npm run build`.
4. `npx wrangler deploy --dry-run --config wrangler.poc.jsonc`.
5. Revisar binding `env.POC_QUOTA`, migración SQLite y `env.ASSETS`; no se publica nada.

## Preparación Cloudflare (no ejecutar sin aprobación de despliegue)
1. Preparar únicamente el Worker de laboratorio. No usar `npm run deploy` ni cambios en el Worker previo. Primer despliegue **sin secretos, sin acceso Xtream y con API apagada**: la aplicación debe bloquear incluso los assets hasta configurar Access. Confirmar destino antes del comando `npx wrangler deploy --config wrangler.poc.jsonc`.
2. En Workers & Pages, seleccionar SOLO `iptv-xtream-v061-poc`. Configurar Access para el Worker/hostname y en Zero Trust ajustar política Allow al único correo autorizado (no Everyone, bypass ni service tokens). Confirmar que URLs preview están deshabilitadas. Obtener el hostname exacto y el team name y AUD de esa aplicación.
3. Configurar exclusivamente estos valores en el Worker de laboratorio mediante secretos (no escribir en Git ni chat; la creación de secretos puede generar y desplegar versiones, por tanto requiere aprobación):
   - `POC_HOSTNAME`: hostname real sin esquema (formato iptv-xtream-v061-poc.<subdominio>.workers.dev).
   - `POC_ACCESS_TEAM`: team name, sin dominio/scheme.
   - `POC_ACCESS_AUD`: audience tag exacto de la aplicación.
   - `POC_ACCESS_EMAIL`: correo del único usuario permitido.
   - `POC_ENABLED`: NO, o ausente.
4. Antes de configurar credenciales o activar: verificar con navegador privado **sin iniciar sesión** que el acceso resulta bloqueado/redirige a Access, con sesión del usuario que carga la etiqueta v0.6.1-poc.6 y que la API está apagada sin enviar credenciales. Si el JWT no llega a través del router Static Assets, la aplicación queda bloqueada; resolver antes de continuar. No desactivar verificación para evitarlo.
5. Conservar evidencia agregada del coste/uso del plan Free; comprobar que no se ha cambiado el Worker previo.

## Activación real (requiere autorización separada; no ejecutar ahora)
Únicamente tras superar los controles reales anteriores, confirmar riesgo HTTP y autorización del proveedor. Configurar `XTREAM_ORIGIN` (URL base HTTP oficial sin ruta ni usuario/contraseña) y `POC_ACCESS_KEY` (aleatoria 32+ caracteres, distinta a Xtream). Usar secretos del Worker POC mediante `npx wrangler secret put <NOMBRE> --config wrangler.poc.jsonc` e introducir valores en el prompt local; nunca compartirlos. No usar npm run deploy. Mantener `POC_ENABLED=NO` durante la preparación. Acordar instante UTC de inicio `POC_STARTED_AT` de formato 2026-12-31T12:00:00.000Z (ejemplo ficticio), no futuro, y finalmente habilitar `POC_ENABLED=YES` en la versión específica. El tiempo de preparación reduce la ventana disponible; no cambiar el inicio tras la primera reserva. Si finaliza/cuota agotada, no renovar automáticamente.
Desde Chrome Android autenticado por Access, abrir Xtream REAL, introducir credenciales y clave POC y pulsar Conectar. Primero se comprueba `player_api.php` sin acción (solo se devuelve autenticado sí/no, con el criterio `user_info.auth=1` usado en Linux). Solo tras confirmación se carga el catálogo TV y sus contenidos, y se habilita el acceso a VOD y Series. La autenticación y el catálogo se muestran por separado. La autenticación consume una reserva de la cuota, igual que cada consulta al catálogo. Probar categorías, contenidos y fichas sin reproducción. Evitar navegación repetitiva; 429 indica que se ha alcanzado la cuota o tasa. Si Access caduca, recargar y autenticar de nuevo. No compartir contraseña ni contenido privado.

## Apagado y evidencia
Al terminar o ante fallo, cambiar `POC_ENABLED` a NO en el Worker POC (o deshabilitar su hostname), verificar que la API rechaza peticiones, no introducir nuevas credenciales. La ventana y cuota son defensas adicionales, no sustituyen apagar. No borrar Worker/DO sin autorización; eliminarlo destruiría estado. No cambiar main, develop ni el Worker de la PWA existente.

Estado: v0.6.1-poc.2 fue desplegada apagada y se verificó la autenticación externa de Access con política individual. No está confirmada la configuración de los cuatro valores Access ni se ha probado el proveedor desde el Worker. v0.6.1-poc.3 añade autenticación explícita: 49/49 pruebas Node sintéticas aprobadas, pendiente build/dry-run en Linux Mint y autorización para desplegar esta nueva versión. La consulta real sigue pendiente de autorización; no se han usado credenciales Xtream.

Revisión v0.6.1-poc.4: corrección TS18047 de referencia DOM no nula dentro de closures. Las 49 pruebas de poc.3 pasaron en Linux Mint; su build fue bloqueado por este error. Revalidar compilación de poc.4 antes de desplegar.

Revisión v0.6.1-poc.5: poc.4 compiló y se desplegó con API apagada; los siete secretos de configuración se crearon. El usuario recibió access_unavailable tras autenticación Access; el endpoint de certificados responde HTTP 200 desde Linux, lo que no prueba acceso/validación desde Worker. Se distinguen fases fetch/HTTP/lectura/importación RSA/verificación, con errores enumerados sin datos privados, y se especifica metadata JWK RS256. 50/50 pruebas Node offline; faltan build/dry-run y validación real de Access. No activar Xtream hasta que la interfaz privada cargue correctamente.

Revisión v0.6.1-poc.6: el usuario confirmó `access_keys_fetch_error`. Se añade una alternativa temporal a la descarga desde el Worker: `POC_ACCESS_JWKS` contiene exclusivamente las claves públicas RSA obtenidas mediante HTTPS desde el equipo Access configurado, con emisor y fecha de descarga; caduca a las 2 h. La firma JWT, kid, emisor, audiencia, correo y tiempos siguen validándose. Si el snapshot está presente y no es válido, está vencido o no contiene el kid, se rechaza el acceso; no se recurre a keys del cliente ni se deshabilita la verificación. Si no está presente, se conserva la descarga HTTPS original. Cloudflare recomienda renovar claves por rotación, por lo que este modo es excepcional y solo para la POC, no una solución permanente. No cambia la ventana/quota Xtream ni permite su activación.

Tras autorizar el despliegue correctivo apagado:
```bash
git pull --ff-only origin poc-xtream-real-v061 &&
npm test && npm run build &&
npx wrangler deploy --config wrangler.poc.jsonc
```
Después, desde Linux, sustituir TEAM por el nombre del equipo ya configurado:
```bash
snapshot=$(python3 scripts/prepare_poc_access_keys.py TEAM) &&
printf '%s\n' "$snapshot" | npx wrangler secret bulk --config wrangler.poc.jsonc
unset snapshot
```
El script comprueba TLS, no sigue redirecciones, limita tamaño y selecciona únicamente los parámetros públicos RSA; actualiza solo `POC_ACCESS_JWKS` y `POC_ENABLED=NO`, sin guardar archivos ni credenciales. Volver a abrir la PWA; aún no iniciar Xtream. Si caduca, renovar solo mediante nueva descarga y autorización del operador, no prolongar la ventana Xtream. No publicar el contenido del secret.

## Cierre de la prueba de conexión (2027-01-01)
El usuario confirmó la carga de la GUI y la conexión autenticada con obtención de categorías reales. Queda validado el circuito de metadatos PWA–Worker–Xtream por el usuario; no la reproducción del proveedor ni el catálogo exhaustivo de películas y series. La POC mantiene su ventana de 30 min y máximo de 100 intentos, y se cierra con `POC_ENABLED=NO` al terminar.

## Siguiente versión funcional (propuesta v0.7.0; pendiente decisión)
- Priorizar Xtream REAL como pantalla inicial, simplificar interfaz, conservar TV/VOD/Series, fichas/episodios y buscador; integrar la parrilla real de 226 y 330 por separado. Verificar cada tipo con el usuario.
- Recordar credenciales exclusivamente cifradas en el Android (bóveda existente, frase local, opción de borrar); comprobar reapertura y desbloqueo en el mismo navegador o PWA instalada. Sin contraseña legible persistente ni caché de URLs autenticadas. La eliminación de datos del sitio puede borrar la bóveda.
- Preparar una campaña independiente de siete días con límites propuestos de 200 consultas de metadatos por día UTC, 1.400 totales, 10/min deslizante. Conservar el histórico de la POC, interruptor, host/origen fijados, Access y validación JWT. Sin renovación automática; requiere aprobación del operador y validación offline. No utilizar estos límites como garantía de coste o capacidad del plan Free.
- Resolver antes del piloto semanal la dependencia de claves Access de 2 h. Propuesta: JWT verificado con un snapshot HTTPS recién obtenido y caducidad máxima de siete días para este piloto, con bloqueo ante key ID desconocido, expiración o configuración inválida, y política Access del correo específico siempre aplicada en el perímetro. Intentar recuperar dinámicamente claves del endpoint oficial con caducidad breve; si el fallo de red persiste, renovación manual excepcional ante rotación. El snapshot de siete días implica un riesgo residual de revocación/rotación que requiere decisión; no debilitar la comprobación de firma. Una sesión Access de hasta siete días se configura solo en la política/aplicación POC si está disponible; no afecta al resto de la cuenta.
- Reproducción es una decisión previa: el proveedor usa HTTP y la PWA HTTPS; no se ha validado una reproducción web directa. Opción recomendada: entregar el stream autorizado a un reproductor nativo Android (p. ej., VLC, sujeto a prueba con Chrome y app instalada). La URL de reproducción suele contener credenciales, debe tratarse como sensible, no persistirse, copiarse a logs ni pasar por Cloudflare como vídeo. La entrega local e implicaciones de exposición al reproductor requieren aprobación explícita. Si se exige reproducción integrada, priorizar APK nativa o un endpoint HTTPS legítimo confirmado; no introducir proxy multimedia en Cloudflare.
- No modificar Workers ajenos, cambiar plan, fusionar ni desplegar sin confirmación. Pruebas previas: regresión, acceso no autorizado, reloj/cuotas, persistencia de bóveda, catálogo/tipos, apertura de reproductor con datos sintéticos, build y dry-run; después pruebas reales autorizadas.
