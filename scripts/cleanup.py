"""Remove expired records from the current JSON snapshot; fail closed on bad data."""
import json
import os
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path

DB = Path("data/urls.json")
CODE = re.compile(r"(?:[A-Za-z0-9_-]{8}|[A-Za-z0-9_-]{16})")

def timestamp(value):
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        raise ValueError("Timezone missing")
    return parsed

def prune(db, now):
    if not isinstance(db, dict) or db.get("version") != 1 or not isinstance(db.get("urls"), list):
        raise ValueError("Invalid database")
    seen = set()
    kept = []
    for row in db["urls"]:
        key = row["id"]
        hours = row["validity_hours"]
        if not CODE.fullmatch(key) or key in seen or type(hours) is not int or not 1 <= hours <= 8760 or not isinstance(row["original_url"], str):
            raise ValueError("Invalid record")
        seen.add(key)
        created, expires = timestamp(row["created_at"]), timestamp(row["expires_at"])
        if expires != created + timedelta(hours=hours):
            raise ValueError("Invalid expiration")
        if expires > now:
            kept.append(row)
    return {**db, "urls": kept}

def main():
    original = json.loads(DB.read_text(encoding="utf-8"))
    updated = prune(original, datetime.now(timezone.utc))
    removed = len(original["urls"]) - len(updated["urls"])
    if removed:
        tmp = DB.with_suffix(".tmp")
        tmp.write_text(json.dumps(updated, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        os.replace(tmp, DB)
    print(f"Removed {removed} expired records")

if __name__ == "__main__":
    main()
