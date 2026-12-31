# D3.3-B — Diagnóstico Cloudflare aislado (preparado, no desplegado)

**Estado:** código de laboratorio con denegación por defecto. No hay un Worker publicado ni peticiones anónimas ejecutadas al proveedor. Rama develop.

## Propósito

Preparar el controlador independiente \`scripts/d3-3-b/worker.mjs\` para comprobar una vez la respuesta HTTP sin credenciales de un endpoint conocido \`player_api.php\`. El controlador **no tiene** catálogo, EPG, cuentas Xtream, enlaces multimedia ni proxy de streaming. No modifica \`wrangler.jsonc\` ni la PWA.

## Seguridad aplicada al código

- Cloudflare Access es obligatorio: debe existir \`ctx.access\`, obtenerse una identidad autenticada mediante \`getIdentity()\` y coincidir tanto la audiencia \`ACCESS_AUD\` como el correo exacto \`ALLOWED_EMAIL\`.
- Solo GET \`/run\`, sin ningún parámetro. Todo otro método, ruta, encabezado de identidad falso o query queda rechazado antes de cualquier red.
- Modo remoto DESACTIVADO por defecto: \`ENABLE_REMOTE_DIAGNOSTIC\` debe ser literalmente \`YES\` para consultar.
- \`TARGET_URL\` es un valor **privado del operador**, no aceptado desde navegador. Debe ser URL HTTP sin credenciales, sin query y con ruta exacta \`/player_api.php\`. Debe verificarse además que DNS y la dirección resuelta no apunten a redes internas antes de habilitar pruebas reales (la validación sintáctica sola no previene DNS rebinding/SSRF).
- Una petición, sin reintentos, \`redirect:'manual'\`, timeout 8s; no leer cuerpo de respuesta; solo \`reachable\`, categoría de error, \`http_status\` y tiempo aproximado. No se imprimen URLs ni cuerpo en consola.
- Las pruebas incluyen simulación de \`fetch\` y de \`ctx.access\`, **no dependen de Internet**.
- Aún NO incorpora un bloqueo duradero at-most-once, por lo que un endpoint habilitado podría usarse repetidamente; **imprescindible** implementar y comprobar este control antes de desplegar para la prueba única. No basta con un contador en memoria del Worker.

## Pruebas

\`\`\`bash
git switch develop
git pull --ff-only
npm test
npm run build
\`\`\`

Las pruebas específicas están en \`tests/d3-3-b.test.mjs\`. Deberían añadirse 10 pruebas a las 34 existentes. Nunca usar \`npm run deploy\` para esto.

## Requisitos para autorización del despliegue (no satisfechos aún)

1. Confirmar que el proveedor permite una petición anónima al endpoint conocido.
2. Verificar plan/costes de Workers, que el usuario conoce y acepta las condiciones de Cloudflare Access y el origen de salida HTTP.
3. Preparar un Worker **separado**, con configuración Wrangler independiente; no reutilizar la PWA, no poner variables de acceso personal ni endpoint en Git.
4. Activar Cloudflare Access a **nivel de Worker** para todas las rutas, producción y previews; verificar que \`workers.dev\`, URL de versión y previews no son accesibles anónimamente. No usar política por dominio que permita bypass por un hostname alternativo.
5. Validar que el destino está limitado de verdad, que no apunta a IP privada por resolución DNS, que el proveedor permite ese origen/puerto y que no existe redirección externa.
6. Incorporar un mecanismo de único uso real y global, por ejemplo Durable Object/almacenamiento transaccional, o ejecutar el diagnóstico con acceso totalmente deshabilitado tras comprobación manual; sin ese mecanismo **no se garantiza una consulta única**.
7. Si todos los controles anteriores se cumplen, habilitar por tiempo limitado y solo con autorización explícita, registrar únicamente resultado de conectividad anonimizado, y apagar/revocar diagnóstico inmediatamente.

Cloudflare Access Worker-level y \`ctx.access\`: https://developers.cloudflare.com/workers/configuration/cloudflare-access/
Cloudflare Fetch: https://developers.cloudflare.com/workers/runtime-apis/fetch/

**No existen resultados de conectividad real Cloudflare -> Xtream.**

## D3.3-B.1 — Verificación aislada de Access
Preparado un Worker sin salida de red para estudiar exclusivamente protección de identidad: [d3-3-b1-access-aislado.md](d3-3-b1-access-aislado.md). Este código **no sustituye** el futuro diagnóstico de conectividad ni habilita su despliegue.
