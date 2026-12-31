# Registro de pruebas — IPTV PWA

No se han realizado todavía pruebas desde un ordenador o teléfono reales en esta versión. Completar solo tras ejecutar cada comprobación.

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
