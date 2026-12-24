# Deployment

The monitor is a static site on GitHub Pages at `https://macro-monitor.jakepercy.com`. A merge to `main` deploys it: `.github/workflows/pages.yml` builds `dist/`, verifies it and publishes it. Nothing is uploaded by hand.

## Build and check locally

Requirements: Node.js 20 or newer. No packages to install.

```text
npm run verify
```

This regenerates `dist/` from `src/`, runs the tests, checks routes, head tags, icons, fonts, the base path and JavaScript syntax, renders every page in Node to check the narrative against the data, checks every figure and direction word on the pages against the calculation (`npm run check-claims`), and runs the stale-wording lint. It warns if the observations are newer than the edition's review date; do not merge an edition while that warning is present.

To look at the result as GitHub Pages will serve it, including the 404 page:

```text
npm run preview
```

Then open http://localhost:4173/. A local build has no approval date, so its pages read "Drafted by Claude · not yet approved for publication".

## Publish

1. An edition arrives as a pull request from an `edition/N` branch (see `docs/AUTOMATION.md`). `.github/workflows/ci.yml` runs `npm run verify` on it and fails an edition branch that changes anything outside the edition files.
2. The owner reads the edition and merges the pull request into `main`.
3. `pages.yml` runs on the push to `main`. It sets `APPROVED_AT` to the date the edition's content (`src/data.json`, `src/scripts/monitor.js`) last changed on `main`'s first-parent history, which is the merge date, runs `npm run verify` with it, and deploys `dist/` with GitHub's own Pages actions. Every page's stamp then reads "Drafted by Claude · approved for publication by Jake Percy on" that date.
4. If verify fails, nothing is deployed and the live site stays as it was.

Merge with GitHub's merge-commit, squash or rebase button: each records the merge time as the commit date. A fast-forward pushed from a local clone would carry the branch's own commit date instead.

One-time repository settings: Pages source "GitHub Actions"; custom domain `macro-monitor.jakepercy.com`, with a DNS `CNAME` record `macro-monitor` pointing to `jakeperc.github.io`; "Enforce HTTPS" on.

## Search engines and link previews

- Every route has its own title, description, canonical URL and Open Graph and Twitter tags, filled at build time.
- `dist/sitemap.xml` lists the five routes, and `dist/robots.txt` allows all crawlers and names the sitemap. The build writes `robots.txt` only when the site sits at a host's root (`basePath` is `/`).
- The social image is `og-image.png` (1200 by 630), redrawn each edition by `npm run og`. Its URL carries `?e=<edition>` because link previews are cached by URL.

## Addresses and caching

`site.config.json` holds `siteUrl` and `basePath` (the monitor's own address), `hubUrl` (the author's site, whose `llms.txt` the monitor's `llms.txt` links) and `assetVersion`. Scripts and the stylesheet carry `?v=<assetVersion>`, so bump it whenever JS or CSS changes. For a temporary build under a path, `BASE_PATH=/some-path/ npm run verify` overrides the config without editing it.
