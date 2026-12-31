# D3.3-B — Evaluación y protocolo de conectividad anónima (sin ejecución)

**Estado:** propuesta de prueba pendiente de autorización, 31/12/2026. **No se ha hecho ninguna petición al proveedor ni desplegado ningún Worker.**

## Resultado de D3.3-A

El usuario confirma que las comprobaciones de la pasarela ficticia local resultan correctas. Esta aceptación se limita a ese prototipo: no demuestra conectividad desde Cloudflare ni autenticación real.

## Hipótesis a evaluar

¿Puede un Cloudflare Worker independiente, correctamente protegido, realizar un único GET anónimo al endpoint HTTP autorizado de `player_api.php` del proveedor?

Cloudflare documenta el soporte de peticiones HTTP salientes desde Workers: https://developers.cloudflare.com/workers/runtime-apis/fetch/ . La conectividad efectiva depende de IP/routing, puerto, respuesta y limitaciones del proveedor.

### Requisitos previos (obligatorios)

1. Autorizar explícitamente la prueba **anónima** desde Cloudflare y confirmar que el proveedor permite estas peticiones, sin exceder sus condiciones de acceso.
2. Confirmar dirección/puerto **conocidos** del proveedor y una única ruta fija `player_api.php`. El valor se configurará fuera del repositorio y no se mostrará en respuesta.
3. Definir identidad que pueda activar la prueba y verificar en todas las rutas que el servicio está privado: URL de producción, `workers.dev`, versiones y previews. Cloudflare Access soporta protección de Workers y `ctx.access`, pero hay que configurarlo, probarlo y autorizarlo. https://developers.cloudflare.com/workers/configuration/cloudflare-access/
4. Validar costes/cuotas y establecer límite de ejecución (una sola consulta manual, sin reintentos), ocho segundos máximo de espera, cuerpo máximo 1 KiB **descartado**, sin respuestas del proveedor filtradas al cliente.
5. Confirmar que no se incorporan tokens/contraseñas Xtream, credenciales en querystring, cookies ni `Authorization` al upstream, y no permitir host, puerto, acción ni URL proporcionados por el navegador.
6. No mezclar con el `wrangler.jsonc` que despliega la PWA existente; proyecto/configuración de diagnóstico separado y sin despliegue automático al hacer push en `develop`.

### Flujo esperado (una sola petición)

```text
Operador autorizado
    | HTTPS / autenticación propia (validación estricta, negar por defecto)
    v
Worker de diagnóstico aislado (aún NO existe)
    | GET http://PROVEEDOR:PUERTO/player_api.php
    | sin usuario/contraseña/query, sin redirects y sin reintentos
    v
Proveedor Xtream HTTP
    | HTTP status / error de red (cuerpo descartado)
    v
Respuesta agregada al operador
```

Ejemplo de respuesta **ficticia**:
```json
{"reachable":true,"http_status":401,"elapsed_ms":320,"authentication_tested":false,"catalog_tested":false}
```

Un HTTP 401/403 indica que hubo respuesta HTTP, **no** que una cuenta sea válida ni que el catálogo funcione.

### Controles y matriz de aceptación

| Prueba | Criterio |
| --- | --- |
| Anónimo al Worker | 401/403, **cero peticiones salientes** |
| Autenticado no autorizado | 403, cero peticiones salientes |
| Entrada con `url`, `host`, `port`, `action` | 400, cero peticiones salientes |
| Método diferente al único permitido | 405, cero peticiones salientes |
| Redirección upstream 3xx | no seguir; informar solo `redirect_detected` |
| HTTP 401/403 | `reachable=true`, autenticación no comprobada |
| Timeout a 8 s, conexión rechazada, DNS fallido | categoría genérica sin URL ni cuerpo |
| Respuesta enorme | lectura limitada a 1 KiB, cierre/cancelación del cuerpo |
| Auditoría de logs | sin URL completa, host, user/pass, cabeceras ni cuerpo |
| Repetición/doble clic | una ejecución máxima y límite explícito |
| Recursos y gasto | cuotas revisadas antes de desplegar; sin cron ni reintentos |
| Aislamiento | no alterar PWA, main, Cloudflare actual |

Verificar soporte de `redirect:"error"` y flag de compatibilidad; en caso de dudas usar modo `manual` y tratar 3xx como error, sin seguir. Documentación: https://developers.cloudflare.com/changelog/post/2026-11-28-fetch-redirect-error/ .

### Interpretación

- **200/401/403/404/405 con respuesta HTTP:** hubo conectividad HTTP y no se deduce autorización Xtream.
- **Timeout/connection refused/network error:** conectividad no demostrada; examinar políticas de red, puerto e IP antes de cambiar arquitectura.
- **403 de Cloudflare Access (antes del Worker):** protección efectiva para esa ruta; no es respuesta del proveedor.
- **429:** límite del diagnóstico, no necesariamente del proveedor.

### Decisión futura

Si se obtiene conectividad, **no** activar credenciales. Primero decidir D3.3-C: seguridad, autorización del proveedor, riesgo explícito del tramo HTTP, secretos, coste y controles de uso. Si la conectividad falla, evaluar una ruta alternativa legítima (backend dedicado) antes de intentar cambios en la PWA. El test no prueba medios HLS/MPEG-TS ni Chromecast.

**Puerta actual:** el usuario ha solicitado evaluar D3.3-B, **no** ha autorizado todavía ejecución remota, configuración de Access ni despliegue. Ninguna acción remota se ha realizado.

## Prototipo de código (v0.6.3)
El controlador y sus tests se documentan en [d3-3-b-prototipo-seguro.md](d3-3-b-prototipo-seguro.md). Permanece **desactivado y sin despliegue**; falta control global de uso único y autorización de entorno antes de cualquier solicitud remota.
