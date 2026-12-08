# ShortLink — strictly GitHub only

No external backend, no visitor login, no personal access token, no external API or paid service. GitHub Pages hosts the website. GitHub Actions handles deployment and cleanup of the repository JSON database.

## Setup
1. In GitHub repository Settings → Pages → Build and deployment, choose GitHub Actions as Source or Deploy from a branch → main / (root).
2. In Actions, run Publish URL shortener on main if necessary.
3. Open https://dng0101.github.io/url-shortner/ and follow the compact creation workflow.

## True compact links (primary mode)
Use Actions → Create compact short URL → Run workflow (main). Enter a public HTTP(S) destination and validity hours. The run creates an 8-character random identifier, writes the mapping to data/urls.json and prints the full short URL in the run summary only after confirming the remote record. GitHub account/repository write authorization is required to start this workflow; recipients never authenticate. No personal access token is entered in the site. The raw public GitHub JSON may be cached temporarily. Code collisions with existing records are rejected; reuse of a deleted code remains theoretically possible. Existing 16-character aliases still work. Cleanup prunes both code lengths. Active repository-backed links automatically navigate in the normal browser after URL validation and the expiry check; no destination confirmation screen is required. This is ordinary browser navigation, not a remote or isolated browser, and it respects network policy.
 
## Retired anonymous links
The variable-length self-contained link generator and its destination confirmation page have been removed. Old encoded links no longer resolve; recreate them as compact repository-backed links. Anonymous persistent writes to GitHub still require authorization; recipients of stored links do not need to sign in.

## Existing GitHub JSON
The pre-existing data/urls.json remains unchanged by the migration. Existing 16-character codes and new 8-character compact codes continue to resolve against that public GitHub file and expire according to their stored timestamps. The cleanup workflow prunes expired existing records approximately every five minutes, subject to GitHub scheduling. Removing entries from current JSON does not erase previous Git history. 

## Connectivity and network security
The website uses HTTPS GitHub Pages and same-origin scripts and styles. Existing repository-backed links read the public raw GitHub JSON and may fail if that endpoint is restricted. This is not a way to bypass firewalls or URL filtering. A destination may still be blocked by your organization; request an authorized review or allowlisting from its network administrator. Do not disable TLS verification, browser security, or network protection. If Pages is set to branch publishing, GitHub supports main / (root) for these static files; choose GitHub Actions instead to use the included deployment workflow. Repository-backed aliases use normal direct navigation; retired self-contained links show an unsupported-link error. GitHub Pages cannot provide a remote isolated browser or bypass network restrictions.

## Validation
Run node --test scripts/test_codec.mjs and python3 -m unittest discover -s scripts -p 'test_*.py'. Pages builds validate these before deployment. GitHub's free usage limits and terms apply.
