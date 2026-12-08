# URL Shortner / ShortLink

A GitHub-only personal temporary URL shortener. Public visitors can open links; creators need repository write authorization. No paid backend or third-party service.

## Initial setup
1. Repository Settings → Pages → Build and deployment → Source → GitHub Actions.
2. Actions → Publish URL shortener → Run workflow on main (if the initial deployment has not succeeded).
3. Open https://dng0101.github.io/url-shortner/.
4. Create a fine-grained personal access token at https://github.com/settings/personal-access-tokens/new. Select only DNG0101/url-shortner, set a short token expiration and grant Contents: Read and write. Metadata read is implicit. Do not grant Workflows or other permissions.
5. Open GitHub authorization on the shortener, enter the token, paste your URL, select the validity hours and click Shorten URL. The token stays in tab memory only; reload or Forget token clears it. Never share the token or commit it. Inspect the deployed source before entering credentials.

## Storage and expiration
- Canonical database: data/urls.json on main. Records contain a cryptographically random 96-bit code, original URL, UTC creation and expiry timestamps and selected validity hours.
- GitHub Contents API writes use the current blob SHA, retry conflicts and preserve concurrent changes. Creation also prunes expired records. Maximum JSON size: 900 KB; validity: 1–8760 whole hours.
- Public redirect URL format: https://dng0101.github.io/url-shortner/#CODE. The fragment avoids Pages path routing issues.
- The redirect reads the current public repository JSON via raw.githubusercontent.com, checks expiry against the visitor's browser clock and redirects using location.replace. HTTP/HTTPS only; no credentials embedded in destinations.
- GitHub Actions attempts cleanup every 5 minutes and can also be started manually. Scheduled runs may be delayed; public repository inactivity can disable schedules. Cleanup uses current runner UTC, re-fetches main before each attempt, never force-pushes and avoids empty commits.
- Pages deployment is separate from database writes. Raw GitHub caching can delay new-link visibility; the UI reports whether public visibility was confirmed.
- Run cleanup tests locally: python3 -m unittest discover -s scripts -p 'test_*.py'.

## Limits and privacy
This is not a server-side HTTP 301/302 redirect service. Browser JavaScript and an honest browser clock are required. Expiry blocks normal redirect use, not access to previously copied destinations. JSON is public, and deleted records can remain in Git history or caches. Do not store secrets, private URLs, or sensitive query parameters. Random code reuse is extremely unlikely, not mathematically impossible after deletion. Anonymous creation without credentials is not supported. No click analytics or external services. GitHub free-plan limits, terms and scheduling apply.
