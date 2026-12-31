# D3.3-H — Prueba HTTP directa desde Linux Mint

**Estado:** script y pruebas sin despliegue. Solo se ejecuta en el Linux Mint del usuario. La PWA sigue en Cloudflare HTTPS sin cambios de conectividad.

## Justificación

La aplicación Linux usa \`xtream_probe.py\`: realiza \`GET http://HOST/player_api.php\` con credenciales en la query, rechaza redirecciones y exporta únicamente estadísticas de categorías. En HTTP **las credenciales no van cifradas**, independientemente de que el cliente sea Python, una app nativa o una futura pasarela. Este experimento acepta ese riesgo de forma expresa y acotada al equipo local; no lo resuelve.

La comprobación Linux NO demuestra que la PWA HTTPS pueda acceder por HTTP (mixed content), que el servidor admita CORS ni que Cloudflare pueda acceder al servidor.

## Uso

Desde el checkout \`iptv-pwd\`:

\`\`\`bash
git switch develop
git pull --ff-only
python3 -m unittest -q tests/test_probe_xtream_http_local.py
npm test
npm run build
python3 scripts/probe_xtream_http_local.py
\`\`\`

El programa pregunta en la terminal por la **URL base HTTP**, sin usuario, contraseña, ruta ni parámetros (por ejemplo \`http://servidor-de-ejemplo:8080\`). En este primer modo hace **una sola solicitud anónima** a \`/player_api.php\` y muestra exclusivamente si hubo respuesta HTTP y el código, o un error genérico. Un \`401\` indica conectividad HTTP y rechazo anónimo, no funcionamiento de la autenticación.

Si quieres comprobar expresamente el catálogo real, **con las mismas precauciones y riesgos HTTP que en Linux**, utiliza:

\`\`\`bash
python3 scripts/probe_xtream_http_local.py --authenticated
\`\`\`

Se solicitarán usuario y contraseña mediante \`getpass\` (sin eco); **no** se pasan por argumentos, repositorio, archivos ni logs propios. Esto hace primero una solicitud anónima, luego \`player_api.php\` de autenticación y, solo si \`user_info.auth=1\`, tres consultas de categorías (TV, VOD, series). **Máximo cinco GET**. Cada respuesta autenticada se limita a 2 MiB y 8 segundos; no se muestran nombres, IDs, cuerpos, URLs autenticadas ni credenciales.

No subas capturas de red ni ejecutes estas pruebas desde redes no confiables. Otros elementos de infraestructura (servidor, proxy intermedio o dispositivo de red) pueden registrar credenciales en query strings; Python no puede evitarlo mientras el proveedor solo sirva HTTP.

## Interpretación de salida

- \`anonymous.reachable=true\` con \`http_status=401/403\`: conexión HTTP alcanzada; servicio deniega cliente anónimo.
- \`login.authenticated=true\`: las credenciales se aceptaron desde Linux, no desde navegador.
- \`categories.tv.category_count=N\`: hay N categorías; no se filtran nombres.
- \`error_category=network_error\`: fallo genérico de red, resolución, conexión o timeout.
- \`cors_tested=false\`, \`browser_tested=false\`, \`cloudflare_tested=false\` son **hechos**, no pendientes ejecutados.

El script desactiva proxies de entorno para comprobar la conexión directa desde Linux y no sigue redirecciones.

## Puertas posteriores

1. Confirmar la conectividad/análisis de esquemas con salida no sensible.
2. **No inferir CORS de una petición Python**: si se decide hacer una prueba de navegador, se diseñará otra acción separada; no introducir credenciales HTTP en la PWA HTTPS.
3. Elegir entre una arquitectura Android nativa (HTTP directo con riesgos aceptados) y PWA + pasarela con protección de acceso, considerando también reproducción y Cast.
4. No incorporar catálogo real a Cloudflare ni exponer nuevas APIs hasta una decisión expresa.

\`wrangler.jsonc\` intacto, \`main\` intacto, sin secretos persistidos. 
