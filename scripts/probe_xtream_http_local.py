#!/usr/bin/env python3
"""D3.3-H: diagnóstico Xtream HTTP exclusivo para Linux Mint; no servidor ni proxy.

Las credenciales se solicitan por terminal y se usan solo con --authenticated.
No se imprimen URLs, excepciones de red, nombres de categorías ni cuerpos JSON.
"""
from __future__ import annotations

import argparse
import getpass
import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

MAX_BYTES = 2 * 1024 * 1024
ACTIONS = (
    ("tv", "get_live_categories"),
    ("vod", "get_vod_categories"),
    ("series", "get_series_categories"),
)


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, request, fp, code, msg, headers, newurl):
        return None


def normalize_http_base(raw: str) -> str:
    """Aceptar únicamente origen Xtream HTTP con puerto opcional; sin secretos."""
    if not isinstance(raw, str) or not raw.strip():
        raise ValueError("invalid_server")
    raw = raw.strip()
    if not raw.startswith("http://"):
        raise ValueError("http_required")
    try:
        parts = urllib.parse.urlsplit(raw)
        port = parts.port
    except ValueError:
        raise ValueError("invalid_server") from None
    if (
        parts.scheme != "http"
        or not parts.hostname
        or parts.username is not None
        or parts.password is not None
        or parts.query
        or parts.fragment
        or parts.path not in ("", "/")
        or len(raw) > 400
        or (port is not None and not 1 <= port <= 65535)
        or any(ord(char) < 33 for char in raw)
    ):
        raise ValueError("invalid_server")
    return urllib.parse.urlunsplit(("http", parts.netloc.rstrip("/"), "", "", ""))


def _opener():
    # Sin proxies definidos por el entorno, para medir el acceso DIRECTO desde Linux.
    return urllib.request.build_opener(
        urllib.request.ProxyHandler({}), _NoRedirect()
    )


def call(base, *, user=None, password=None, action=None, opener=None):
    """Una GET, sin redirecciones ni reintentos; no revelar detalles del destino."""
    params = {}
    if user is not None and password is not None:
        params = {"username": user, "password": password}
    if action is not None:
        params["action"] = action
    suffix = "?" + urllib.parse.urlencode(params) if params else ""
    target = base + "/player_api.php" + suffix
    req = urllib.request.Request(
        target,
        headers={
            "Accept": "application/json",
            "User-Agent": "IPTV-Local-HTTP-Diagnostic/1.0",
        },
        method="GET",
    )
    client = opener if opener is not None else _opener()
    try:
        with client.open(req, timeout=8) as response:
            status = response.status
            if user is None:
                # El resultado anónimo solo necesita código de respuesta.
                return {"reachable": True, "http_status": status}
            payload = response.read(MAX_BYTES + 1)
    except urllib.error.HTTPError as error:
        # Puede incluir URL autenticada: no imprimir ni propagar el objeto.
        return {"reachable": True, "http_status": error.code}
    except (urllib.error.URLError, OSError, TimeoutError, ValueError):
        return {"reachable": False, "error_category": "network_error"}
    if len(payload) > MAX_BYTES:
        return {"reachable": True, "http_status": status, "error_category": "response_too_large"}
    try:
        data = json.loads(payload.decode("utf-8-sig"))
    except (UnicodeError, ValueError):
        return {"reachable": True, "http_status": status, "error_category": "invalid_json"}
    if action is None:
        auth = isinstance(data, dict) and isinstance(data.get("user_info"), dict) and str(data["user_info"].get("auth", "0")) == "1"
        return {"reachable": True, "http_status": status, "authenticated": auth}
    if not isinstance(data, list):
        return {"reachable": True, "http_status": status, "error_category": "unexpected_schema"}
    return {
        "reachable": True,
        "http_status": status,
        "available": True,
        "category_count": len(data),
    }


def diagnose(base, *, user=None, password=None, opener=None):
    """Diagnóstico sin secretos; primero anónimo, opcionalmente 4 GET autenticadas."""
    report = {
        "format": "d3-3-h-local-http-v1",
        "mode": "authenticated" if user is not None else "anonymous",
        "anonymous": call(base, opener=opener),
        "authentication_tested": user is not None,
        "categories": {},
        "cors_tested": False,
        "browser_tested": False,
        "cloudflare_tested": False,
    }
    if user is None:
        return report
    login = call(base, user=user, password=password, opener=opener)
    report["login"] = login
    if not login.get("authenticated", False):
        return report
    for name, action in ACTIONS:
        report["categories"][name] = call(
            base, user=user, password=password, action=action, opener=opener
        )
    return report


def main():
    parser = argparse.ArgumentParser(description="Diagnóstico HTTP Xtream local, sin guardar secretos.")
    parser.add_argument("--authenticated", action="store_true", help="Solicita credenciales por getpass para comprobar catálogo.")
    opts = parser.parse_args()
    print("D3.3-H · Solo Linux Mint. No pegues aquí datos en el chat.")
    print("La comunicación HTTP con el proveedor NO está cifrada.")
    try:
        base = normalize_http_base(input("Servidor HTTP base (sin usuario ni contraseña): "))
    except (EOFError, ValueError):
        print(json.dumps({"error": "invalid_server_or_scheme"}))
        return 2
    user = password = None
    if opts.authenticated:
        try:
            user = getpass.getpass("Usuario Xtream (entrada oculta): ")
            password = getpass.getpass("Contraseña Xtream (entrada oculta): ")
        except (EOFError, KeyboardInterrupt):
            print("\nCancelado.")
            return 2
        if not user or not password:
            print(json.dumps({"error": "missing_credentials"}))
            return 2
    try:
        report = diagnose(base, user=user, password=password)
    except KeyboardInterrupt:
        print("\nCancelado.")
        return 130
    finally:
        # No se guardan variables en archivos; el proceso termina tras imprimir.
        user = password = None
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
