# ShortLink — anonymous temporary URLs

GitHub Pages hosts the site, GitHub JSON is the only persistent link database, and a small Cloudflare Worker provides anonymous creation and server-clock expiry checks. This is a deliberate exception to GitHub-only hosting. No visitor login, token, or account is needed. Cloudflare and GitHub free limits apply; this is for modest usage, not a high-volume commercial shortener.

## One-time owner setup

1. In repository Settings → Pages, select GitHub Actions as the publishing source.
2. Create a fine-grained GitHub token restricted to DNG0101/url-shortner with Contents: Read and write only, set an expiration, and keep it private. Do not grant Workflows or other permissions.
3. Sign in to a free Cloudflare account and register a workers.dev subdomain if prompted. In a local clone of this repository with Node.js installed, run:
   - `npx wrangler@4 login`
   - `npx wrangler@4 deploy`
   - `npx wrangler@4 secret put GITHUB_TOKEN` (paste the GitHub token only at the private prompt)
   The wrangler.json file declares all three rate limiting bindings. Stay on the Free plan. Never commit credentials.
4. Verify `https://YOUR-WORKER.workers.dev/health` (use the actual URL printed by Wrangler) returns configured:true. The health check verifies bindings exist, not GitHub permissions.
5. In GitHub repository Settings → Secrets and variables → Actions → Variables, create the **repository variable SHORTLINK_API_URL** with the actual HTTPS Worker origin, e.g. https://url-shortner-api.YOUR-SUBDOMAIN.workers.dev (no path). It is public, not a credential. Alternatively set assets/config.js to the same origin and commit.
6. Run Publish URL shortener from the Actions tab. Open https://dng0101.github.io/url-shortner/ and test creating a harmless example.com link. No authorization field appears.
7. Rotate the Worker secret when the GitHub token expires. Redeploy the Worker after backend code changes using the same Wrangler deploy command.

## Behavior
- Anonymous POST /api/links accepts URL and validity hours (1–8760), validates, generates a 96-bit random code, stores the UTC creation and expiry times in data/urls.json using the GitHub Contents API with blob SHA conflict retries, and returns success only after confirmed storage.
- Generated share URLs use https://dng0101.github.io/url-shortner/#CODE. GitHub Pages uses the Worker GET /api/links/CODE for server-clock expiry validation and redirects in the browser. Before backend configuration, existing links still use the old public JSON and browser-clock fallback; creation is disabled.
- GitHub Actions prunes expired records approximately every five minutes (not guaranteed), and creation also prunes them. No separate database. The Worker caps new JSON snapshots at 250 KB to limit CPU and API usage; existing records are not truncated.
- Per-IP create limit 5/minute, per-location aggregate create limit 10/minute, read limit 60/minute/IP. Cloudflare limits are approximate and local to a location, not a global anti-abuse guarantee. CORS restricts browser access to the official Pages origin but is not authentication. Monitor usage, abuse, and token expiration; disable the Worker if needed.
- Public URLs and old Git history are visible. Expiration blocks normal redirects, not access to a destination already known. Do not shorten confidential URLs or URLs containing secrets. No URL preview or server-side fetching of user destinations. No guarantee that destinations are safe.
- API and repository limits mean this is a small-scale service. Network errors or rate limits can delay or prevent creation; uncertain write results may leave an orphaned record until expiry.
- Tests: `node --test worker/index.test.mjs` and `python3 -m unittest discover -s scripts -p 'test_*.py'`.
