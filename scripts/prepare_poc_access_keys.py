#!/usr/bin/env python3
"""Read only public Access keys from the team's HTTPS endpoint; emit Wrangler bulk JSON."""
import argparse
import json
import re
import sys
import time
from urllib.request import build_opener, HTTPRedirectHandler, Request

LIMIT = 256 * 1024
TEAM = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?")
B64URL = re.compile(r"[A-Za-z0-9_-]+")


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def prepare(team, raw, fetched_at):
    if not TEAM.fullmatch(team) or len(raw) > LIMIT:
        raise ValueError("configuration")
    data = json.loads(raw)
    keys = data["keys"]
    if not isinstance(keys, list) or not 1 <= len(keys) <= 32:
        raise ValueError("keys")
    selected = []
    for key in keys:
        if not isinstance(key, dict):
            raise ValueError("key")
        if key.get("kty") != "RSA" or key.get("alg", "RS256") != "RS256" or key.get("use", "sig") != "sig":
            continue
        kid, n, e = (key.get(field) for field in ("kid", "n", "e"))
        if not isinstance(kid, str) or not 1 <= len(kid) <= 256:
            raise ValueError("kid")
        if not all(isinstance(v, str) and B64URL.fullmatch(v) and len(v) % 4 != 1 for v in (n, e)):
            raise ValueError("parameters")
        selected.append(dict(kty="RSA", kid=kid, n=n, e=e, alg="RS256", use="sig"))
    if not selected or len({key["kid"] for key in selected}) != len(selected):
        raise ValueError("keys")
    bundle = json.dumps(dict(issuer=f"https://{team}.cloudflareaccess.com",
                             fetched_at=fetched_at, keys=selected), separators=(",", ":"))
    if len(bundle.encode()) > 5120:
        raise ValueError("secret size")
    # Keep the actual Xtream API disabled during the Access check.
    return {"POC_ACCESS_JWKS": bundle, "POC_ENABLED": "NO"}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("team")
    args = parser.parse_args()
    if not TEAM.fullmatch(args.team):
        parser.error("Team name inválido")
    try:
        url = f"https://{args.team}.cloudflareaccess.com/cdn-cgi/access/certs"
        with build_opener(NoRedirect()).open(Request(url, headers={"Accept": "application/json"}), timeout=10) as response:
            if response.status != 200:
                raise ValueError("HTTP")
            raw = response.read(LIMIT + 1)
        payload = prepare(args.team, raw, int(time.time() * 1000))
    except Exception:
        print("No se pudieron preparar las claves públicas HTTPS de Access.", file=sys.stderr)
        return 1
    print(json.dumps(payload))
    return 0


if __name__ == "__main__":
    sys.exit(main())
