# ShortLink — strictly GitHub only

No external backend, no visitor login, no personal access token, no external API or paid service. GitHub Pages hosts the website. GitHub Actions handles deployment and cleanup of the existing repository JSON database.

## Setup
1. In GitHub repository Settings → Pages → Build and deployment, choose GitHub Actions as Source.
2. In Actions, run Publish URL shortener on main if necessary.
3. Open https://dng0101.github.io/url-shortner/ and enter a URL and validity (1–8760 whole hours).

## Anonymous links
The browser encodes a UTC expiry timestamp and the normalized destination into the URL fragment, using native DEFLATE compression when it reduces size and uncompressed base64url otherwise. Modern browsers can decode and redirect without any credentials or network database lookup. The UI shows actual length before and after. Some links are longer than their original destinations; these are self-contained share links, not guaranteed Bitly-style aliases. The expiry is evaluated against the reader's browser clock and is not signed or enforced by a server. It can be altered by editing/re-encoding the link. No sensitive URLs should be used.

New anonymous records cannot be written to GitHub automatically: the Pages host is static and GitHub write operations require credentials. Users may download the generated record as JSON. No external database, browser token, local storage, or hidden credential is used.

## Existing GitHub JSON
The pre-existing data/urls.json remains unchanged by the migration. Existing 16-character codes continue to resolve against that public GitHub file and expire according to their stored timestamps. The cleanup workflow prunes expired existing records approximately every five minutes, subject to GitHub scheduling. Removing entries from current JSON does not erase previous Git history. New self-contained links have no repository record for cleanup.

## Validation
Run node --test scripts/test_codec.mjs and python3 -m unittest discover -s scripts -p 'test_*.py'. Pages builds validate these before deployment. GitHub's free usage limits and terms apply.
