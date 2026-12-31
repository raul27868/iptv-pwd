import unittest
from scripts.probe_xtream_https import build_target, classify


class ProbeHTTPSFormatTests(unittest.TestCase):
    def test_base_url(self):
        self.assertEqual(build_target("https://example.org:8443"), "https://example.org:8443/player_api.php")
        self.assertEqual(build_target("https://example.org/iptv/player_api.php"), "https://example.org/iptv/player_api.php")

    def test_reject_secrets_and_insecure(self):
        for url in (
            "http://example.org", "https://user:pass@example.org",
            "https://example.org?username=secret", "https://example.org/#private",
            "https://example.org:99999"
        ):
            with self.subTest(url=url):
                with self.assertRaises(ValueError):
                    build_target(url)

    def test_auth_gate_is_not_a_successful_catalog(self):
        result = classify(401, "application/json", "https://app.example.org", "https://app.example.org")
        self.assertTrue(result["endpoint_reachable"])
        self.assertTrue(result["auth_required_or_denied"])
        self.assertEqual(result["api_without_credentials"], "authentication_gate")
        self.assertEqual(result["cors"], "origin_allowed")

    def test_https_with_no_cors_is_not_browser_compatible(self):
        result = classify(200, "application/json", None, "https://app.example.org")
        self.assertEqual(result["cors"], "not_advertised")
        self.assertEqual(result["api_without_credentials"], "json_content_type_only")


if __name__ == "__main__":
    unittest.main()
