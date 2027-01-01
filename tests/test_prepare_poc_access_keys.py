import json
import unittest

from scripts.prepare_poc_access_keys import prepare


class PublicKeysTest(unittest.TestCase):
    def setUp(self):
        self.key = {"kid": "fixture-key", "kty": "RSA", "n": "AQAB", "e": "AQAB"}

    def payload(self, keys, team="fixture-team"):
        return prepare(team, json.dumps({"keys": keys}).encode(), 1234)

    def test_public_fields_and_disabled(self):
        payload = self.payload([{**self.key, "unused": "fixture"}])
        self.assertEqual(payload["POC_ENABLED"], "NO")
        self.assertEqual(set(payload), {"POC_ENABLED", "POC_ACCESS_JWKS"})
        bundle = json.loads(payload["POC_ACCESS_JWKS"])
        self.assertEqual(bundle["issuer"], "https://fixture-team.cloudflareaccess.com")
        self.assertEqual(bundle["fetched_at"], 1234)
        self.assertEqual(bundle["keys"], [{**self.key, "alg": "RS256", "use": "sig"}])

    def test_reject_invalid(self):
        for keys in ([], [self.key, self.key], [{**self.key, "n": "!"}], [{"kty": "EC"}]):
            with self.subTest(keys=keys), self.assertRaises(ValueError):
                self.payload(keys)
        with self.assertRaises(ValueError):
            self.payload([self.key], "wrong.example")
        with self.assertRaises(ValueError):
            self.payload([{**self.key, "n": "A" * 8000}])


if __name__ == "__main__":
    unittest.main()
