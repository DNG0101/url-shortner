"""Create compact links from authenticated GitHub Actions; never fetch destinations."""
import json
import os
import re
import secrets
from datetime import datetime, timedelta, timezone
from urllib.parse import urlsplit
from cleanup import DB, prune, timestamp

BASE = "https://dng0101.github.io/url-shortner/#"
MAX_BYTES = 900000

def validate_url(value):
    if not isinstance(value, str) or not 1 <= len(value.encode("utf-8")) <= 4096 or any(c.isspace() or ord(c) < 32 or ord(c) == 127 for c in value) or "\\" in value:
        raise ValueError("Enter an absolute URL without whitespace or backslashes.")
    parsed = urlsplit(value)
    if parsed.scheme.lower() not in ("http", "https") or not parsed.hostname or parsed.username is not None or parsed.password is not None:
        raise ValueError("Only HTTP(S) URLs without credentials are allowed.")
    _ = parsed.port
    if parsed.hostname.lower().rstrip(".") == "dng0101.github.io" and (parsed.path == "/url-shortner" or parsed.path.startswith("/url-shortner/")):
        raise ValueError("Do not shorten this shortener's own links.")
    return value

def make_record(url, hours, code, created):
    url = validate_url(url)
    if not isinstance(hours, str) or not re.fullmatch(r"[0-9]{1,4}", hours) or not 1 <= int(hours) <= 8760:
        raise ValueError("Enter whole validity hours between 1 and 8760.")
    if not re.fullmatch(r"[A-Za-z0-9_-]{8}", code):
        raise ValueError("Invalid compact identifier.")
    created = timestamp(created)
    return {"id": code, "original_url": url, "created_at": created.isoformat(), "validity_hours": int(hours), "expires_at": (created + timedelta(hours=int(hours))).isoformat()}

def insert(db, record, now):
    updated = prune(db, now)
    for old in db["urls"]:
        if old["id"] == record["id"]:
            if old == record and timestamp(old["expires_at"]) > now:
                return updated
            raise ValueError("Compact identifier already used. Run again.")
    if timestamp(record["expires_at"]) <= now:
        raise ValueError("Requested link has already expired.")
    updated["urls"].append(record)
    return updated

def main():
    record = make_record(os.environ["LINK_URL"], os.environ["LINK_HOURS"], os.environ["LINK_CODE"], os.environ["LINK_CREATED"])
    db = json.loads(DB.read_text(encoding="utf-8"))
    updated = insert(db, record, datetime.now(timezone.utc))
    content = json.dumps(updated, ensure_ascii=False, indent=2) + "\n"
    if len(content.encode("utf-8")) > MAX_BYTES:
        raise ValueError("JSON database is full.")
    tmp = DB.with_suffix(".tmp")
    tmp.write_text(content, encoding="utf-8")
    os.replace(tmp, DB)

if __name__ == "__main__":
    main()
