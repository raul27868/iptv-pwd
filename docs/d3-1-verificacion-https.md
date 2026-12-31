# D3.1 — Comprobar HTTPS del proveedor Xtream sin credenciales

**Estado:** utilidad preparada; **sin haber examinado el servidor concreto del usuario**. Versión v0.5.5 (31/12/2026).

## Objetivo

Decidir si existe una dirección HTTPS del servicio Xtream autorizada y alcanzable antes de proyectar una pasarela. La PWA actual usa HTTPS y la API conocida está en HTTP. Para `fetch()` desde la PWA, hacen falta **HTTPS correcto + autorización + cabeceras CORS adecuadas**. Los tres aspectos son diferentes.

## Qué necesitamos del proveedor

- Si ofrece un **hostname HTTPS** oficial (puede diferir del host HTTP).
- Qué puerto HTTPS usa, si no es el 443.
- Si `player_api.php` está disponible por ese HTTPS.
- Si admite llamadas desde un origen web externo (CORS).
- Si los enlaces de **TV/VOD/series** resultantes también son HTTPS o siguen en HTTP, y si permiten acceso directo desde Chromecast.

No introducir usuario/contraseña en ninguna herramienta pública de comprobación HTTPS. Si el proveedor no anuncia un endpoint HTTPS, **no escanear puertos ni probar dominios al azar**; solicitarlo al proveedor.

## Comprobación local en Linux Mint (solo tras recibir URL HTTPS)

Desde `iptv-pwd` actualizado:

```bash
git switch develop
git pull --ff-only
python3 -m unittest -q tests/test_probe_xtream_https.py
python3 scripts/probe_xtream_https.py \
  "https://DOMINIO-OFICIAL:PUERTO" \
  --origin "https://DOMINIO-REAL-DE-TU-PWA.workers.dev"
```

Sustituye los marcadores por la **URL HTTPS de catálogo que facilite el proveedor** y el origen auténtico de Cloudflare. El programa solo realiza **un GET anónimo** a `player_api.php`, sin credenciales, sin redirecciones, con TLS validado, 8 s de timeout y máximo 1024 bytes descartados del cuerpo. No muestra host, URL, cabeceras completas ni datos JSON. Un `401` o `403` puede indicar una puerta de autenticación; **no** confirma que Xtream sea utilizable ni que la cuenta sea válida. Un `200` con tipo JSON tampoco prueba que las categorías se consulten.

## Interpretación del resultado

| Campo | Qué significa |
| --- | --- |
| `endpoint_reachable: true` | TLS y HTTP respondieron; no significa API correcta |
| `http_status: 401/403` | Rechazo o autenticación requerida; puede ser un intermediario |
| `cors: origin_allowed` | Cabecera permite el origen indicado, pero falta comprobar la respuesta autenticada |
| `cors: wildcard` | Cabecera abierta `*`; no valida sesiones con cookies |
| `cors: not_advertised` | No se observó cabecera CORS en la respuesta anónima; las respuestas autenticadas pueden variar |
| `certificate_error` | Certificado no verificable: la PWA no podrá confiar en él sin corrección |
| `tls_error` | Fallo de protocolo o negociación TLS |
| `network_or_dns_error` | No clasifica de forma concluyente la causa |
| `redirect: true` | Se detectó redirección; **no** se siguió para evitar accesos a otros destinos |

**Cuidado:** el código HTTP y CORS sin credenciales son diagnósticos preliminares. La comprobación de autenticación/categorías reales solo podrá hacerse cuando se defina una solución segura, y los medios/Chromecast siguen siendo fases separadas.

## Fuentes externas

- MDN Mixed content: https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Mixed_content
- MDN CORS: https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS
