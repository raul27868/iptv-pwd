"""Pruebas sin Internet de D3.3-H. Solo datos sintéticos."""
import importlib.util
import io
import json
import pathlib
import unittest
import urllib.error

FILE = pathlib.Path(__file__).resolve().parents[1] / "scripts" / "probe_xtream_http_local.py"
spec = importlib.util.spec_from_file_location("probe_xtream_http_local", FILE)
probe = importlib.util.module_from_spec(spec)
spec.loader.exec_module(probe)


class Response:
    def __init__(self, value, status=200):
        self.body = io.BytesIO(value)
        self.status = status

    def read(self, n):
        return self.body.read(n)

    def __enter__(self):
        return self

    def __exit__(self, *_):
        self.body.close()


class FakeOpener:
    def __init__(self, replies):
        self.replies = iter(replies)
        self.requests = []

    def open(self, request, timeout):
        self.requests.append(request)
        result = next(self.replies)
        if isinstance(result, Exception):
            raise result
        return result


class Tests(unittest.TestCase):
    def test_base_rejects_secrets_paths_https(self):
        for value in ("https://example.org", "http://user:pass@example.org",
                      "http://example.org/player_api.php", "http://example.org/?password=x",
                      "http://example.org/#secret", ""):
            with self.subTest(value=value), self.assertRaises(ValueError):
                probe.normalize_http_base(value)

    def test_base_accepts_http_and_port(self):
        self.assertEqual(probe.normalize_http_base("http://example.org:8080/"),
                         "http://example.org:8080")

    def test_anonymous_get_without_credentials(self):
        f = FakeOpener([Response(b"ignored", status=401)])
        r = probe.diagnose("http://example.org", opener=f)
        self.assertEqual(r["anonymous"]["http_status"], 401)
        self.assertFalse(r["authentication_tested"])
        self.assertEqual(len(f.requests), 1)
        self.assertNotIn("username", f.requests[0].full_url)

    def test_http_error_is_classified_without_url(self):
        err = urllib.error.HTTPError(
            "http://example.org/player_api.php?password=PRIVATE",
            401, "Unauthorized", {}, None,
        )
        f = FakeOpener([err])
        r = probe.diagnose("http://example.org", opener=f)
        self.assertEqual(r["anonymous"]["http_status"], 401)
        self.assertNotIn("PRIVATE", json.dumps(r))

    def test_authenticated_categories_counts_only(self):
        f = FakeOpener([
            Response(b"no auth"),
            Response(json.dumps({"user_info": {"auth": 1, "username": "PRIVATE"}}).encode()),
            Response(b'[{"category_name":"secret"}]'),
            Response(b'[]'),
            Response(b'[{},{}]'),
        ])
        report = probe.diagnose("http://example.org", user="PRIVATE", password="PWORD", opener=f)
        self.assertTrue(report["login"]["authenticated"])
        self.assertEqual(report["categories"]["tv"]["category_count"], 1)
        self.assertEqual(report["categories"]["series"]["category_count"], 2)
        text = json.dumps(report)
        self.assertNotIn("PRIVATE", text)
        self.assertNotIn("PWORD", text)
        self.assertNotIn("example.org", text)
        self.assertEqual(len(f.requests), 5)

    def test_not_authenticated_no_categories_requested(self):
        f = FakeOpener([Response(b"anon"), Response(b'{"user_info":{"auth":0}}')])
        report = probe.diagnose("http://example.org", user="u", password="p", opener=f)
        self.assertEqual(report["categories"], {})
        self.assertEqual(len(f.requests), 2)

    def test_invalid_json_and_size_are_bounded(self):
        f = FakeOpener([Response(b"anon"), Response(b"not-json")])
        r = probe.diagnose("http://example.org", user="u", password="p", opener=f)
        self.assertEqual(r["login"]["error_category"], "invalid_json")
        big = FakeOpener([Response(b"anon"), Response(b"X"*(probe.MAX_BYTES+1))])
        r = probe.diagnose("http://example.org", user="u", password="p", opener=big)
        self.assertEqual(r["login"]["error_category"], "response_too_large")

    def test_no_follow_redirect_configured(self):
        handlers = probe._opener().handlers
        self.assertTrue(any(isinstance(h, probe._NoRedirect) for h in handlers))
        self.assertTrue(any(isinstance(h, __import__("urllib").request.ProxyHandler) for h in handlers))


if __name__ == "__main__":
    unittest.main()
