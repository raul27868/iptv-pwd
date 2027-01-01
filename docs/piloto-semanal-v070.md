# IPTV Web v0.7.0 — piloto privado semanal

Rama `poc-xtream-real-v061`. La conexión real de metadatos de v0.6.1-poc.6 fue confirmada por el usuario el 1/1/2027. Arquitectura v0.7.0 aprobada: catálogo real, parrilla deportiva y VLC Android. El operador confirmó compilación, dry-run, acceso a v0.7.0, reproducción real en VLC Android y Cast a TV desde VLC el 1/1/2027. Pendiente verificar por separado tipos de catálogo, parrillas, instalación, desbloqueo y disponibilidad durante los siete días.

## Qué cambia
- Pantalla IPTV inicial, TV/Películas/Series, búsqueda en categoría completa con páginas de 100 elementos, fichas/episodios, botón Actualizar catálogo. Caché efímera en memoria de metadatos (2 min, máximo 8 consultas pequeñas (no se conservan resultados de más de 2.000 filas/episodios), se elimina al cerrar la sesión local).
- La categoría 226 o 330 muestra su parrilla real según las reglas existentes (incluidas las fuentes horarias configurables, observación de fecha probable y señales separadas entre categorías). Alternativa Ver lista completa; si una categoría supera 3.000 señales, la parrilla limita la normalización para proteger la capacidad del móvil e indica ese límite. No inventa EPG, duración o estado En directo.
- El login protegido devuelve el origen HTTP fijo configurado y el fin de ventana, no información del servidor proporcionada por el upstream ni credenciales. IDs numéricos y extensiones permitidas (ts/m3u8/mp4/mkv/avi). El navegador construye solo en memoria el intent del contenido seleccionado siguiendo el formato de la aplicación Linux. Paquete VLC oficial Android (`org.videolan.vlc`), ACTION_VIEW y MIME vídeo; no fallback a navegador, ni URL en enlaces HTML, portapapeles, almacenamiento o logs de la PWA. La entrega a VLC requiere un toque. No se garantiza el comportamiento de cada versión de Chrome/VLC; VLC/Android pueden conservar URL/historial y el HTTP del proveedor permanece sin cifrar. El Worker no lleva tráfico multimedia y sus cuotas no controlan reproducción directa ya entregada a VLC.
- Bóveda AES-GCM/PBKDF2 v1 compatible, guardada solo si el usuario elige Guardar cifrado; al recargar o reabrir requiere frase local, Desbloquear y conectar. Se solicita almacenamiento persistente al navegador (no garantizado; borrar datos del sitio borra la bóveda). Cerrar sesión local elimina credenciales desbloqueadas y caché en memoria sin borrar la bóveda; Borrar credenciales la elimina. No se guarda frase, URL de vídeo ni contraseña en claro. Manifiesto con iconos de la app; añadir a pantalla de inicio en Chrome Android. No service worker/caché offline de datos privados; requiere red.
- El mismo Worker experimental `iptv-xtream-v061-poc` usa `POC_MODE=weekly-v1` fijo en configuración. `POC_WEEK_ENABLED` y `POC_WEEK_STARTED_AT` son independientes de los de la POC anterior. Nueva identidad fija de Durable Object `weekly-experiment-v1` en la clase SQLite existente, conserva la instancia `single-experiment-v1` y su histórico. 7 días exactos desde el inicio UTC, 200 intentos de metadatos por día UTC, 1.400 totales, 10 en cualquier intervalo deslizante de 60 s. No cambia el acceso autorizado ni renueva por sí solo. Fallos consumen cuota, sin reintentos automáticos. Una segunda activación con inicio cambiado tras una reserva queda bloqueada.
- Access individual, JWT RS256 con audiencia/emisor/correo/tiempos y firma. `POC_WEEK_ACCESS_JWKS` distinto del snapshot de 2 h de la POC, válido máximo siete días desde su descarga HTTPS. Si el kid rota y no figura en el snapshot, se intenta obtener claves del endpoint fijo HTTPS; si no funciona, bloqueo hasta nueva descarga autorizada. No se aceptan claves de cliente ni snapshots inválidos/caducados. Aun con Access perimetral activo, ampliar un snapshot implica riesgo residual de rotación/revocación. No instalar nuevas políticas globales ni cambiar plan Free; límites de cuenta compartidos.

## 1. Validación local (no publica ni habilita)
```bash
git status --short --branch
git pull --ff-only origin poc-xtream-real-v061 &&
npm test &&
python3 -m unittest discover -s tests -p test_prepare_poc_access_keys.py &&
npm run build &&
npx wrangler deploy --dry-run --config wrangler.poc.jsonc
```
Confirmar versión v0.7.0, binding POC_QUOTA/ASSETS y modo weekly-v1. No ejecutar el resto sin autorización.

## 2. Despliegue inicial apagado (aprobación separada)
Desde Linux, TEAM es el nombre de equipo Access ya configurado. No mostrar resultado del preparador en pantalla ni datos privados.
```bash
snapshot=$(python3 scripts/prepare_poc_access_keys.py TEAM --weekly) &&
printf '%s\n' "$snapshot" | npx wrangler secret bulk --config wrangler.poc.jsonc &&
npx wrangler deploy --config wrangler.poc.jsonc
unset snapshot
```
Esta preparación actualiza solo las claves públicas semanales y deja los dos interruptores NO. Mantener todos los demás secretos existentes. Confirmar que la PWA abre con v0.7.0, se bloquea para no autorizados y no conecta con Xtream apagado. Si la interfaz permite sesión de Access de siete días, configurarla solo en esta aplicación/política individual; si no, aceptar reautenticación cuando expire. No modificar la duración global de la cuenta.

## 3. Activación única de la campaña (otra aprobación)
Con la app privada comprobada y autorización del operador, obtener snapshot fresco y fijar simultáneamente inicio (igual a fecha de descarga HTTPS), claves y habilitación. Es una nueva campaña independiente; no ejecutar antes ni repetir tras haber consumido cuota.
```bash
snapshot=$(python3 scripts/prepare_poc_access_keys.py TEAM --activate-weekly) &&
printf '%s\n' "$snapshot" | npx wrangler secret bulk --config wrangler.poc.jsonc
unset snapshot
```
No usar `POC_ENABLED=YES`, que pertenece a la campaña anterior. La fecha UTC se genera automáticamente en el equipo. Si hay una rotación durante la semana, con aprobación del operador se puede refrescar solo el snapshot mediante `--refresh-weekly` (mismo comando bulk, no cambia inicio ni interruptores).

## 4. Comprobaciones Android
En Chrome autenticado, abrir la PWA; añadir acceso a pantalla de inicio, comprobar versión. Conectar con el mismo usuario, contraseña y clave POC; guardar cifrado con frase local. Cerrar y volver a abrir (no modo incógnito), desbloquear con frase local. Verificar TV y selecciona un canal autorizado; pulsar Reproducir en VLC, comprobar imagen/sonido y volver a la PWA. Repetir con una película, una serie/episodio y una señal de 226 o 330. No compartir capturas con credenciales, URL o catálogo privado. Verificar recuperación otro día y fin de ventana; cuentas de otras aplicaciones sin cambio. No declarar éxito de todos los medios ni siete días sin evidencia. Para Cast, usar la función de emisión inalámbrica de VLC Android (móvil y receptor Google Cast en la misma red Wi-Fi), no la pestaña de laboratorio de la PWA. El operador ha confirmado que la reproducción y este Cast funcionan con contenido real; no repetir la prueba salvo regresión o contenido diferente.

## 5. Apagado
Si falla o finaliza el piloto:
```bash
printf 'NO\n' | npx wrangler secret put POC_WEEK_ENABLED --config wrangler.poc.jsonc
```
La expiración de ventana bloquea peticiones nuevas aunque el interruptor permanezca en YES. No borrar el objeto ni cambiar el inicio para recuperar cuota. Detener VLC aparte: la API no corta una reproducción HTTP ya iniciada. No fusionar a main/develop sin aprobación.
