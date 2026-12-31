# POC Xtream real basada en v0.6.1

Rama: poc-xtream-real-v061. Commit base: 5735b758. Versión visible: v0.6.1-poc.1.

## Objetivo
Consultar el catálogo REAL de TV, películas, series y episodios desde Chrome Android mediante la PWA HTTPS y un Cloudflare Worker de metadatos de solo lectura. NO incluye reproducción Xtream ni Chromecast del proveedor; las pestañas multimedia originales no cambian. Las categorías de TV 226 y 330 son independientes.

## Credenciales
Las cookies NO cifran por sí mismas las contraseñas. La opción Guardar cifrado utiliza Web Crypto AES-GCM, sal e IV aleatorios y una clave PBKDF2 derivada de una frase de desbloqueo de 12+ caracteres. Solo se almacena el paquete cifrado en localStorage del origen Android. La frase de desbloqueo jamás sale del dispositivo. Tras desbloquear, las credenciales se envían por HTTPS al Worker en POST JSON; el Worker no las guarda y las usa en el GET HTTP al proveedor, donde viajan SIN CIFRAR y son susceptibles de interceptación. Esta bóveda web no equivale a Android Keystore y no protege de JavaScript malicioso del mismo origen.

## Aislamiento
Se usa wrangler.poc.jsonc, nombre iptv-xtream-v061-poc, diferente del Worker actual. El wrangler.jsonc existente no se modifica. Ni main ni develop se modifican. Se conserva el catálogo ficticio en Explorar. La pestaña nueva es Xtream REAL.

## Validación Linux Mint antes de desplegar
1. cd ~/Documentos/iptv-pwd
2. git status --short  (debe estar limpio)
3. git fetch origin
4. git switch poc-xtream-real-v061
5. npm install
6. npm test
7. npm run build
8. npx wrangler deploy --dry-run --config wrangler.poc.jsonc

El dry-run no publica nada. No usar npm run deploy: podría desplegar la PWA antigua con otro destino.

## Secretos del Worker POC (nunca Git ni chat)
XTREAM_ORIGIN: URL base HTTP del proveedor, sin ruta ni usuario o contraseña. Ejemplo: http://host-oficial:puerto
POC_ACCESS_KEY: clave aleatoria de 32 o más caracteres, distinta de las credenciales Xtream. Generar en terminal local con python3 -c 'import secrets; print(secrets.token_urlsafe(32))'. No compartir la clave.
POC_ENABLED: introducir YES para activar y NO para suspender.

Desde terminal autorizada, ejecutar por separado:
npx wrangler secret put XTREAM_ORIGIN --config wrangler.poc.jsonc
npx wrangler secret put POC_ACCESS_KEY --config wrangler.poc.jsonc
npx wrangler secret put POC_ENABLED --config wrangler.poc.jsonc

ATENCIÓN: el comando de creación de secretos puede crear el Worker de laboratorio. Comprueba el nombre y la configuración antes de introducir credenciales; los secretos se gestionan solo en ese Worker.

Después de revisar permisos, límites de consumo, riesgo HTTP y la autorización del proveedor:
npx wrangler deploy --config wrangler.poc.jsonc

El Worker se podrá alcanzar por una URL HTTPS independiente que indicará Wrangler. Abrirla desde Chrome Android, entrar en Xtream REAL, introducir credenciales Xtream y clave POC. El host está fijado como secreto del Worker: no se pide en Android. Elegir TV/VOD/Series, cargar categorías y elementos y ver fichas. Para guardar en Android, introducir frase y pulsar Guardar cifrado; luego Desbloquear. Borrar credenciales quita el almacenamiento local de esta POC.

## Limitaciones importantes
El control es una clave privada POC compartida, no identificación personal de Cloudflare Access. Mantener la clave secreta y robusta. No hay rate limiting global compartido entre instancias; evitar exposición prolongada y no utilizar como servicio público. No hay vídeos, URLs de streaming, proxy HLS/TS, cache ni transcodificación. El catálogo grande puede exceder 16 MiB y devolver error genérico; la POC no garantiza listas ilimitadas. Sin comprobar conectividad Cloudflare->proveedor, ni CORS del proveedor desde el navegador (la API es mismo origen).

## Apagado
Cambiar el secreto POC_ENABLED por NO para impedir peticiones. Eliminar el Worker de laboratorio desde Cloudflare Dashboard para detener la POC. La PWA antigua sigue intacta.

Estado: código preparado, pendiente de validación local y conexión real de Cloudflare; sin credenciales enviadas desde esta conversación.
