#!/usr/bin/env python3
"""D3.1: prueba anónima de una base HTTPS Xtream, sin secretos ni URLs en la salida."""
from __future__ import annotations

import argparse
import json
import ssl
import urllib.error
import urllib.parse
import urllib.request

ALLOWED_STATUS = {200, 400, 401, 403, 404, 405, 429, 500, 502, 503}
MAX_READ = 1024
TIMEOUT = 8


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def build_target(raw: str) -> str:
    parsed = urllib.parse.urlsplit(raw)
    if parsed.scheme != "https" or not parsed.hostname:
        raise ValueError("Indica una URL base HTTPS válida.")
    if parsed.username or parsed.password or parsed.query or parsed.fragment:
        raise ValueError("La URL no debe incluir credenciales, parámetros ni fragmentos.")
    try:
        port = parsed.port
    except ValueError as ex:
        raise ValueError("Puerto no válido.") from ex
    if port is not None and not 1 <= port <= 65535:
        raise ValueError("Puerto no válido.")
    path = parsed.path.rstrip("/")
    if path.endswith("/player_api.php"):
        path = path[: -len("/player_api.php")]
    base = urllib.parse.urlunsplit(("https", parsed.netloc, path + "/", "", ""))
    return urllib.parse.urljoin(base, "player_api.php")


def classify(status: int, content_type: str, cors: str | None, origin: str) -> dict:
    response = {
        "http_status": status,
        "endpoint_reachable": True,
        "auth_required_or_denied": status in {401, 403},
        "cors": "not_advertised",
        "api_without_credentials": "not_verified",
    }
    if cors == "*":
        response["cors"] = "wildcard"
    elif cors == origin:
        response["cors"] = "origin_allowed"
    elif cors:
        response["cors"] = "other_origin"
    if status == 200 and "json" in content_type.lower():
        response["api_without_credentials"] = "json_content_type_only"
    elif status in {401, 403}:
        response["api_without_credentials"] = "authentication_gate"
    return response


def probe(url: str, origin: str) -> dict:
    target = build_target(url)
    parsed_origin = urllib.parse.urlsplit(origin)
    if parsed_origin.scheme != "https" or not parsed_origin.hostname or parsed_origin.path not in ("", "/") or parsed_origin.query or parsed_origin.fragment or parsed_origin.username or parsed_origin.password:
        raise ValueError("El origen de la PWA debe tener formato https://dominio, sin ruta ni credenciales.")
    origin = origin.rstrip("/")
    opener = urllib.request.build_opener(
        urllib.request.HTTPSHandler(context=ssl.create_default_context()), NoRedirect()
    )
    req = urllib.request.Request(
        target,
        headers={"Origin": origin, "Accept": "application/json"},
        method="GET",
    )
    try:
        try:
            response = opener.open(req, timeout=TIMEOUT)
        except urllib.error.HTTPError as ex:
            response = ex
        with response:
            status = response.status
            headers = response.headers
            # Descarga limitada y descartada para detectar respuesta no vacía, sin mostrar contenido.
            sample = response.read(MAX_READ)
            result = classify(status, headers.get("Content-Type", ""), headers.get("Access-Control-Allow-Origin"), origin)
            result["body_received"] = bool(sample)
            result["redirect"] = 300 <= status < 400
            return result
    except (urllib.error.URLError, TimeoutError, OSError, ssl.SSLError) as ex:
        reason = getattr(ex, "reason", ex)
        if isinstance(reason, ssl.SSLCertVerificationError):
            category = "certificate_error"
        elif isinstance(reason, ssl.SSLError):
            category = "tls_error"
        elif isinstance(reason, TimeoutError):
            category = "timeout"
        elif isinstance(reason, ConnectionRefusedError):
            category = "connection_refused"
        else:
            category = "network_or_dns_error"
        return {"endpoint_reachable": False, "error_category": category}


def main() -> int:
    parser = argparse.ArgumentParser(description="Diagnóstico D3.1 de Xtream HTTPS sin credenciales.")
    parser.add_argument("base_url", help="URL base HTTPS, sin usuario, contraseña ni querystring")
    parser.add_argument("--origin", required=True, help="Origen HTTPS real de la PWA, sin ruta")
    args = parser.parse_args()
    try:
        result = probe(args.base_url, args.origin)
    except ValueError as ex:
        parser.error(str(ex))
    print(json.dumps(result, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
