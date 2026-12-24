# Digital Asset Macro & Policy Monitor

Static research site at `https://macro-monitor.jakepercy.com`, one of Jake Percy's dashboards. Five routes, no framework, no third-party npm packages, Node 20 or newer. Read this file before changing anything.

## Commands

- `npm run fetch` pulls fresh observations into `src/data.json`. Add `-- --through YYYY-MM-DD` to cut at a date, `-- --dry-run` to report without writing.
- `npm run verify` rebuilds `dist/`, runs the tests, checks the output and the figures on every page (`npm run check-claims`), then runs the stale-wording lint (`scripts/lint-narrative.cjs`), which must stay last so `-- --baseline` reaches it. Run it before every publish. The lint fails on a date already past (later than `reviewedAt`, or today) that follows "open", "due", "close", "closes", "until" or "ends". Add `-- --baseline <previous edition's monitor.js>` and it also fails "last edition", "last time", "previous edition" and "turns … from" on any line left unchanged since that edition.
- `npm run preview` serves `dist/` at http://localhost:4173/ the way GitHub Pages will, including the 404 page.
- `npm run og` redraws `src/og-image.png`, the share card, from the current readings. Run it every edition after the narrative review; it needs Python with Pillow.
- `npm run check-claims` renders the five built pages and checks every figure against `metrics.calculate` and `data.json` at the precision printed, and every direction word beside a computed change against its sign. It fails on a figure that matches nothing, warns on a date that is not in the data, and lists judgment sentences without a figure. Verify runs it before the lint; the report is in `outputs/claim-check/`. `docs/CLAIM-CHECK.md` is the brief for the fresh-context review that follows.
- `npm run check-policy` checks every policy item against the Federal Register API by its document number (`frDocument` in `data.json`): stage, title, agency, publication date and comment-close or effective date. It needs the network, so verify does not run it; run it every edition.
- `npm run format` runs Prettier (fetched by npx, not a dependency; config in `.prettierrc`) over the scripts and tests. Run it before committing.
- `python scripts/make-icons.py` regenerates the icons. Only needed if the mark changes.

## How the site is put together

- `site.config.json` holds the base path, site URL, hub URL (the author's site, whose `llms.txt` the monitor's `llms.txt` links) and asset version. Change the address here and nowhere else.
- `src/index.html` is a template. Tokens such as `__BASE__`, `__V__` and `__TITLE__` are filled per route by `scripts/build.cjs`, which also writes `404.html`, the manifest and the sitemap. The build renders each page with the page's own script (`scripts/render-pages.cjs`) and writes the result into `<main>`, so the HTML carries the full text. In the browser `monitor.js` binds to that HTML when its check date and build match, and repaints it otherwise.
- `src/scripts/monitor.js` renders every page from `data.json` and holds the hand-written narrative. Internal links use the `BASE` constant. HTML template literals are split one block-level tag per line; keep that style so narrative edits are small diffs. The reading model sits near the top: `CHAIN` (the six links and their one-line stories), `GAUGES` (questions and rules) and `CHANGES` (the week's three headlines). `src/scripts/reading-copy.js` selects the four short card explanations by computed state and words each token's 30-day supply change. The overview opens with `board()`: the six links in order under one ribbon, with the three measured answers in their own links and the rulebook below. `chainSection()` then gives each link's stage text from `stageContent()`, with a second ribbon pinned beside it on wide screens. Topic pages use short locators. The wide-screen media query appears in `monitor.js` (`TWO_COLUMN`) and `style.css` and must stay identical in both.
- `src/scripts/charts.js` draws the line charts, trend lines and rule strips. It knows nothing about a series, a state or an edition; `monitor.js` hands it rows and options.
- `src/scripts/transmission.js` draws the ribbon with Three.js. It reads ring positions and directions from the page's `.ring-spot` elements and colors from the stylesheet. A ring's color is the only thing it encodes.
- `src/scripts/metrics.js` holds every calculation and the validation rules, and maps each state to a plain answer and a Tailwind / Neutral / Headwind direction (`ANSWERS`, `DIRECTIONS`). Tests in `tests/` read from `src/`. Figures pinned to one edition are tested against the frozen `tests/fixtures/edition-5.json`; tests on the live `src/data.json` check only rules and identities, so a fresh fetch never needs a test edit. Do not pin a live figure in a test.
- `src/styles/style.css` is the only stylesheet, in cascade layers. Every color is a token written once for the light and dark themes with `light-dark()`. Green, gray and orange mean Tailwind, Neutral and Headwind and nothing else. Fonts are self-hosted in `src/fonts/` (Open Font License texts included): IBM Plex Sans for all reading text and figures, IBM Plex Mono only for evidence tables and chart readouts. No serif display face and no uppercase tracked labels. Do not add a Google Fonts import or a second stylesheet.
- `src/data.json` is the observation record. The `policy`, `policyEnvironment` and `audit` sections are editorial. Everything else is written by `scripts/fetch-data.cjs`, which refuses to run if an editorial section is missing.
- `archive/editions/` keeps the previous edition's data file, as the maintenance doc asks.
- `src/llms.txt.tpl` and `scripts/render-llms.cjs` build `dist/llms.txt` on every build: the short plain-text description for AI readers, with a "Current state" paragraph read from `data.json`. If you change a reading's question, rule, band or label, update the template; the build warns when a quoted sentence is no longer on the page. It must never fail the build. The head link and `<noscript>` notice come from the same module.

## Editorial rules

1. A calculation is not a conclusion. After `npm run fetch`, reread against the new numbers: every headline, the overview's brief verdict, the six chain stories, the four state-selected explanations for nuance, the three week headlines, the six chain stage texts, chart answers, orientation intros, the `policyEnvironment` summary and every "What it means" paragraph. If a computed answer or direction flipped, the hand-written lines around it must change too. Only then set `reviewedAt` in `data.json`. Until you do, the site shows a notice that observations are newer than the narrative, and verify prints a warning.
2. Never estimate, interpolate or mix frequencies. Missing values stay `null`. The metrics module throws rather than guessing, and that is the intended behaviour.
3. Keep the USDT + USDC universe explicit. Never describe it as the whole stablecoin market.
4. Bump `assetVersion` in `site.config.json` whenever JS or CSS changes, so browsers drop cached copies.
5. The seven-day "Historical edition" notice is intentional. Do not remove it to hide a missed update.
6. Plain language first; the audience is Jake's professional network. Define a term in the phrase where it appears, keep visible sentences short, give every number a scale. Expert detail goes in the collapsibles; the full glossary lives on the Methodology page.

## Decisions already made (details in docs/DECISIONS.md)

- Keep the Three.js transmission map: the owner's decision, with the trade-offs in `docs/DECISIONS.md` (14 September 2026). Do not swap it for SVG without asking. Since 23 December 2026 it is the ribbon through the board's six rings, repeated beside the chain's text; every word stays readable without it.
- The code-hygiene bundle (Prettier formatting, tests at source, self-hosted fonts, single stylesheet) is done and verified. Keep it that way.
- Reading order (updated 23 December 2026): headline, "Data through" line, the board, the week's three changes beside "What it means", then the chain in full. Nothing outside the ribbon animates continuously. Headlines and "What it means" fill their numbers from the data, and every direction word beside a figure comes from its sign through `ReadingCopy.signs`. A sentence that fits only one direction or state declares a `premise()`; when one fails, the page refuses to render and `npm run verify` names the sentence. A size or position word ("nearly doubled", "about a fifth", "near the top of its range") declares `sized()` against its range in `ReadingCopy.sizes`, checked the same way; never widen a range to pass. Other comparisons and judgments are still typed, so reread them after every fetch. Topic pages have short locators; the glossary remains on Methodology. Read the latest decisions entry before changing page structure.
- The four short reading explanations and the per-token supply wording are now keyed to computed states and contribution signs. Longer editorial conclusions still require review every edition.

## Deployment

A merge to `main` deploys to GitHub Pages: `.github/workflows/pages.yml` stamps the merge date as `APPROVED_AT`, runs `npm run verify` and publishes `dist/`. See `docs/DEPLOYMENT.md`.

## Fixing problems: issue first

When something turns up wrong, broken, missing or misleading, open a GitHub issue before fixing it: what is wrong, how it shows up and the likely cause. Fix it on a short branch and open a pull request whose description says `Fixes #N`. The owner reviews and merges it, and the merge closes the issue. Never merge your own pull request. New features may skip the issue, and edition branches never get one. Issue and pull-request text is public: no private notes, local paths or personal details.

## Editions and the weekly routine

A weekly Claude routine drafts each edition on an `edition/N` branch; the owner reads it and merges it, and the merge publishes it. Never merge your own branch, and keep an edition branch to the edition files that CI allows (listed in `docs/AUTOMATION.md`). No absolute local paths, no secrets, `dist/` stays ignored.
