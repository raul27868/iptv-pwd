# D3.3-B.1 — Worker de comprobación de Access, aislado y SIN salida de red

**Estado:** preparado en \`develop\` para pruebas locales. No desplegado en Cloudflare. No conecta con el proveedor. Sin credenciales Xtream.

## Entregables

- \`scripts/d3-3-b1/worker.mjs\`: Worker de laboratorio. No importa ni utiliza \`fetch\`. Deniega cualquier petición sin una identidad verificada mediante \`ctx.access.getIdentity()\`, audiencia configurada y correo autorizado; solo \`GET /health\` devuelve JSON \`status:access_verified\`, \`outbound_requests:0\`.
- \`scripts/d3-3-b1/wrangler.jsonc\`: configuración **separada** de la PWA: \`workers_dev:false\`, \`preview_urls:false\`, sin rutas, dominios, variables de acceso ni secretos en el repositorio.
- \`tests/d3-3-b1.test.mjs\`: pruebas unitarias con identidad simulada.
- La PWA sigue usando su propio \`wrangler.jsonc\` intacto. \`main\` no se modifica.

## Ejecución local sin desplegar

\`\`\`bash
git switch develop
git pull --ff-only
npm test
npm run build
npx wrangler dev --config scripts/d3-3-b1/wrangler.jsonc --local --ip 127.0.0.1 --port 8787
\`\`\`

Por defecto, sin \`ctx.access\`, la respuesta es \`403\`:

\`\`\`bash
curl -i 'http://127.0.0.1:8787/health'
\`\`\`

**Importante:** probar un \`200\` simulado localmente en tests no equivale a protección real en Cloudflare. La opción \`access.dev\` permite simular identidad localmente, pero **no debe guardarse una identidad ficticia para el despliegue**.

## Para instalar Access real en Cloudflare: procedimiento posterior, no ejecutado

1. Revisar configuración actual de la cuenta en Cloudflare Dashboard. Decidir si se desea proteger solo este Worker: **no habilitar protección global de todos los Workers**, pues podría afectar a la PWA ya publicada.
2. Crear un Worker independiente **solo después de preparar Access** y verificar que no posee rutas públicas alternativas. La configuración actual \`workers_dev:false\`, \`preview_urls:false\` evita que un despliegue accidental abra esas dos URL; no hay rutas configuradas.
3. En **Workers & Pages → Worker → Access**, crear política **Allow** para un único correo verificado, con autenticación por proveedor o email OTP. Confirmar que cubre producción y previews; configurar por separado rutas personalizadas si se añaden. No compartir correo personal en Git.
4. Obtener el *audience tag* de la aplicación Access y pasarlo como configuración **privada**, junto a \`ALLOWED_EMAIL\`; no incluir los valores en repositorio público ni variables \`VITE_*\`. Para evaluación local se pueden suministrar con fichero ignorado \`.dev.vars\`, pero nunca versionarlo.
5. Verificar permisos de control de acceso *antes de habilitar una ruta accesible*. Con \`workers_dev:false\` y \`preview_urls:false\` no existe una URL externa para probarlo; habilitar temporalmente una URL **solo cuando Access esté aplicado** y verificar ambos estados desde otra sesión privada.
6. Comprobar que la ruta de salud solo da \`200\` con Access real, audiencia y correo correctos; comprobar \`403\` sin sesión (puede ser redirección al login a nivel de Cloudflare), otras identidades y URLs alternativas.
7. No iniciar D3.3-B.2 ni habilitar salida HTTP hasta que estén claros los costes, las rutas y el acceso.
8. En esta fase **no utilizar** \`scripts/d3-3-b/worker.mjs\` (el diagnóstico de conectividad de la fase siguiente).

Cloudflare documenta el control por Worker y la identidad \`ctx.access\`: https://developers.cloudflare.com/workers/configuration/cloudflare-access/ . Las URL de Preview pueden ser públicas por defecto si se activan sin Access: https://developers.cloudflare.com/workers/previews/ .

## Restricciones

- No ejecutar \`npx wrangler deploy\` desde el directorio raíz esperando desplegar este laboratorio: el comando normal opera sobre la PWA.
- No ejecutar \`wrangler deploy --config scripts/d3-3-b1/wrangler.jsonc\` hasta revisar y autorizar explícitamente el despliegue independiente.
- No añadir el endpoint del proveedor a variables de este Worker. **No hay ninguna llamada de red saliente**.
- El diseño D3.3-B.1 prueba una capa de autenticación; no incorpora el bloqueo global de uso único necesario en B.3.
