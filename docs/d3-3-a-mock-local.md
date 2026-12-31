# D3.3-A — Pasarela de catálogo exclusivamente local, con fixtures

**Estado:** prototipo experimental sin proveedor, sin credenciales Xtream, sin Cloudflare Worker desplegado. Rama `develop`. Versión de aplicación prevista `v0.6.2`.

## Alcance

- Módulo `scripts/mock-catalog-gateway.mjs`: recibe objetos Request estándar, valida token de laboratorio, método, rutas, parámetros e IDs; transforma fixtures de D3.2 y devuelve JSON limitado.
- Servidor opcional `scripts/mock-catalog-server.mjs`: escucha **solo en 127.0.0.1:8789**, genera token aleatorio efímero para usar en el terminal, sin cabeceras CORS.
- NO hay `fetch`, URL de Xtream, proveedor, persistencia de credenciales, Cloudflare Access, Worker ni streaming.
- Este token local de laboratorio NO equivale a una autenticación Cloudflare Access real. No llevarlo a producción.
- No se incluyen EPG ni detalle VOD ficticios que no existan en los fixtures: reciben `404`. Eventos 226/330 permanecen como categorías lógicas separadas en el frontend D2 y no se simulan en el catálogo TV.

## Uso Linux Mint

```bash
git switch develop
git pull --ff-only
npm test
npm run build
npm run mock:catalog
```

La última orden imprime un token **de demostración que dura únicamente mientras corre el proceso**. En otra terminal, sustituye `TOKEN` por el que ves, sin escribir nunca tu clave Xtream:

```bash
curl -i 'http://127.0.0.1:8789/api/v1/categories?kind=tv'
curl -i -H 'Authorization: Bearer TOKEN' 'http://127.0.0.1:8789/api/v1/categories?kind=tv'
curl -i -H 'Authorization: Bearer TOKEN' 'http://127.0.0.1:8789/api/v1/items?kind=series&category_id=30'
curl -i -H 'Authorization: Bearer TOKEN' 'http://127.0.0.1:8789/api/v1/details?kind=series&id=3001'
```

La primera debe responder `401`, las tres siguientes `200` con `mode:synthetic`. Detén servidor con `Ctrl+C`. El comando `npm run build` solo prepara **assets estáticos** como antes: no integra el mock en Cloudflare.

## Limitaciones deliberadas

- Rate limit simple **solo en memoria**, por proceso/usuario local: 30/min; no es un sistema distribuido.
- No implementa autenticación Access/JWT, cookies, protección multiusuario, límites globales compartidos, upstream real, cancelación, concurrencia ni gestión de secretos reales.
- No implementa streaming, cabeceras upstream, timeout remoto, redirecciones ni análisis de respuestas HTTP maliciosas, porque **no realiza ninguna petición remota**.
- Solo debe usarse en `127.0.0.1`; no abrir puertos del router, no vincular a `0.0.0.0`, no publicarlo en una URL HTTPS ni pasarlo a `wrangler`.
- El token de demostración se imprime para pruebas manuales y no debe reutilizarse como credencial persistente.

## Criterios de validación

- Tests Node: rechazo sin token y con token erróneo; rutas y métodos no permitidos; parámetros e IDs inválidos; categorías, fichas y episodios correctos; aislamiento entre categorías; límites; ausencia de datos sensibles.
- Prueba manual con `curl` en Linux Mint contra loopback.
- `npm run build` y PWA previa intactos; `wrangler.jsonc` sin cambios.

**D3.3-B no está autorizado ni implementado.** Cualquier comprobación de conexión al proveedor desde un backend será otra fase, con aprobación expresa.
