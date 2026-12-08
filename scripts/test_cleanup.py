import unittest
from datetime import datetime, timezone
from cleanup import prune

class ExpirationTests(unittest.TestCase):
    def setUp(self):
        self.row = {"id":"abcdefghijklmnop","original_url":"https://example.com","created_at":"2026-01-01T00:00:00Z","validity_hours":1,"expires_at":"2026-01-01T01:00:00Z"}
        self.db = {"version":1,"urls":[self.row]}
    def test_before_expiry(self):
        self.assertEqual(len(prune(self.db, datetime(2026,1,1,0,59,tzinfo=timezone.utc))["urls"]),1)
    def test_exact_expiry(self):
        self.assertEqual(prune(self.db, datetime(2026,1,1,1,tzinfo=timezone.utc))["urls"],[])
    def test_after_expiry(self):
        self.assertEqual(prune(self.db, datetime(2026,1,2,tzinfo=timezone.utc))["urls"],[])
    def test_invalid_record(self):
        self.row["validity_hours"]=2
        with self.assertRaises(ValueError):
            prune(self.db,datetime.now(timezone.utc))
    def test_duplicate(self):
        self.db["urls"].append(self.row.copy())
        with self.assertRaises(ValueError):
            prune(self.db,datetime.now(timezone.utc))

if __name__ == "__main__":
    unittest.main()
