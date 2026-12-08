import unittest
from datetime import datetime, timezone
from create_link import make_record, insert, validate_url
from cleanup import prune

class CompactTests(unittest.TestCase):
    def setUp(self):
        self.now = datetime(2026, 12, 9, tzinfo=timezone.utc)
        self.db = {"version": 1, "urls": []}
        self.record = make_record("https://example.com/" + "abc"*100, "2", "aB2xY7kQ", self.now.isoformat())
    def test_short_code_and_expiry(self):
        db = insert(self.db, self.record, self.now)
        self.assertEqual(len(db["urls"][0]["id"]), 8)
        self.assertEqual(prune(db, datetime(2026, 12, 9, 2, tzinfo=timezone.utc))["urls"], [])
    def test_retry_and_collision(self):
        db = insert(self.db, self.record, self.now)
        self.assertEqual(insert(db, self.record, self.now), db)
        with self.assertRaises(ValueError):
            insert(db, {**self.record, "original_url": "https://example.org/"}, self.now)
    def test_bad_input(self):
        for url in ("javascript:alert(1)", "https://a:b@example.com", "https://dng0101.github.io/url-shortner/#x", "https://example.com/ a"):
            with self.assertRaises(ValueError):
                validate_url(url)
        for hours in ("0", "1.2", "8761"):
            with self.assertRaises(ValueError):
                make_record("https://example.com", hours, "aB2xY7kQ", self.now.isoformat())

if __name__ == "__main__":
    unittest.main()
