# Jake Percy — Digital Asset Macro & Policy Monitor

A five-page research monitor built around clarity through compression. Four directional signals and three prioritized changes lead to dated evidence and explicit decision limits. No composite score, allocation advice or claimed predictive model.

Lives at `https://macro-monitor.jakepercy.com`, one of the dashboards linked from jakepercy.com.

## Editions

The monitor is published in dated editions, not as a live feed: the page does not change between editions, and it shows a stale-edition notice seven days after the date an edition was last checked against its sources. Each edition is drafted by Claude and approved by Jake Percy before publication; every page carries that stamp with the approval date. The current edition's number, check date and every source observation, unit, coverage and retrieval date are in `src/data.json`. No missing values are estimated.

- Macro: four FRED charts with 36 months of history. Reserves and Treasury cash use matched weekly averages; their effects are not counted twice.
- Stablecoins: 365 matched daily USDT and USDC circulating-unit observations at $1 face value. A fixed core-dollar proxy, not the whole stablecoin market.
- Market risk: 90 daily BTC and ETH prices at 00:00 UTC. Intraday observations are excluded. Sample volatility uses 30 daily log returns, annualized by √365, compared with the preceding non-overlapping window. Leverage, depth and counterparty exposure remain unverified.
- Policy: the proposals and final rules that matter most here, with who they affect, their dates and caveats. Enacted law and interpretive guidance are separated from proposals.

## Authorship

Each edition is drafted by Claude, Anthropic's AI model, from data fetched from the cited public sources. Automated checks then test the calculations, that every direction word matches the sign of its figure, and that no dated wording has gone stale. Jake Percy reads every edition and approves it before publication by merging it; each page carries the stamp "Drafted by Claude · approved for publication by Jake Percy on <date>". To report an error, open an issue at https://github.com/jakeperc/macro-monitor/issues.

## Commands

Node.js 20 or newer. No packages to install.

| Command | What it does |
| --- | --- |
| `npm run fetch` | Retrieve fresh observations into `src/data.json` (`-- --through YYYY-MM-DD`, `-- --dry-run`) |
| `npm run verify` | Rebuild `dist/`, run the tests, check the output and the figures on every page, run the stale-wording lint |
| `npm run preview` | Serve `dist/` at http://localhost:4173/ as GitHub Pages will |
| `npm run check-policy` | Check each policy item against the Federal Register API by its document number (needs the network) |
| `npm run check-claims` | Check every figure and direction word on the built pages against the calculation; part of verify (`docs/CLAIM-CHECK.md`) |
| `npm run format` | Format scripts and tests with Prettier (fetched by npx, not a dependency) |

Fetching data does not update the narrative. See `docs/DATA-MAINTENANCE.md` for the review steps that follow every fetch.

## Structure

- `site.config.json`: mount path, site URL, asset version.
- `src/index.html`: page template; tokens are filled per route at build time.
- `src/scripts/monitor.js`: the edition's narrative and the pages' markup.
- `src/scripts/charts.js`: line charts, trend lines and the strips that place a value against its rule.
- `src/scripts/metrics.js`: validated, reproducible calculations.
- `src/scripts/reading-copy.js`: state-selected short explanations and sign-aware wording for each token's 30-day change.
- `src/scripts/transmission.js`: the Three.js ribbon.
- `src/styles/style.css`: the single stylesheet, responsive, light and dark.
- `src/fonts/`: self-hosted IBM Plex Sans and IBM Plex Mono (Latin subsets) with their Open Font License texts.
- `src/data.json`: the authoritative observation record.
- `src/llms.txt.tpl`: the prose of `dist/llms.txt`, the plain-text description for AI readers (see below).
- `src/icons/`, `src/og-image.png`: favicon set (`scripts/make-icons.py`) and share card (`npm run og`).
- `src/vendor/`: pinned Three.js 0.186.0 and its MIT license.
- `scripts/`: fetch, build, llms.txt generator, verify and preview.
- `tests/`: calculation, missing-data, fetch-parser, chart, page-structure and llms.txt checks, run against `src/`. Edition-specific figures are pinned only in `tests/fixtures/edition-5.json`, a frozen copy of edition 5's data.
- `docs/`: data maintenance, deployment, decisions log, automation plan.
- `archive/editions/`: previous editions' data files.
- `dist/`: generated output, not committed.

## Interaction and theme

The overview answers four questions on one board: the six links of the chain in reading order, under a ribbon that threads a ring for each. A measured link shows a plain answer, its figure, a strip that places the figure against the rule, and a trend line. The rulebook reading, marked as our judgment, sits below because it applies to every link. The week's three changes and the implication follow, then every link in full.

A ring's color is its reading's direction, and that is all the ribbon encodes; its twist and motion are illustration, not measured capital flow. A pause control and the reduced-motion preference stop it, and without WebGL plain colored rings take its place. On wide screens a second ribbon stays beside the chain and lights the link being read.

Charts are drawn at their real width, show an exact date and value on hover, touch or arrow keys, and share one time range and crosshair within a group. An axis that does not start at zero says so. The Policy page opens with a calendar of every item.

The theme borrows from banknote engraving: fine line work on paper green, in light and dark. The site follows the reader's system setting, and a header button switches it. One type family, IBM Plex. Green, gray and orange mean Tailwind, Neutral and Headwind and nothing else, always with an arrow and the word.

The site uses no client-side tracker, authentication, API key, paid data service or third-party request of any kind: fonts, scripts and data are all served from the site itself.

## llms.txt for AI readers

Each page's HTML carries its full text, so it can be read without running scripts. `npm run build` also writes `dist/llms.txt`, a short plain-text description of what the monitor shows, how its four signals are read, what not to conclude from them, where the data is and the current state. Every page links it from its head and from its `<noscript>` notice.

- **Where the prose lives:** `src/llms.txt.tpl`. `scripts/render-llms.cjs` fills in what changes between editions from `src/data.json` and `src/scripts/metrics.js`: the "Current state" paragraph (edition, check date, the four readings, the policy items), each signal's state, answer and direction table, and the data schema. The paragraph is dated by the data's latest observation, never by the build, and the three weekly headlines are deliberately not in it.
- **Quote check:** every passage the template quotes from the page (the rules, the limits, the disclaimer) is checked against `src/scripts/monitor.js`, `src/index.html` and `src/data.json`. If the page is reworded, an anchor goes missing or the seven-day window changes, the build warns. Changing a reading's question, rule, band or label means updating the template.
- **It never fails a build:** bad data drops the stamped paragraph and warns, so a scheduled refresh cannot break on it. `npm run verify` fails only if `dist/llms.txt` is missing or a page lacks its link.
- **Contract:** ASCII only, under 10 KB, and an opening blockquote that equals this monitor's entry in the author site's llms index, which that site's own validator checks.

## Deployment

A merge to `main` deploys `dist/` to GitHub Pages; `docs/DEPLOYMENT.md` has the details. A weekly Claude routine drafts each edition on an `edition/N` branch, and the owner approves it by merging; that plan is in `docs/AUTOMATION.md`. Design choices that should not be undone by accident are in `docs/DECISIONS.md`, and `CLAUDE.md` gives future sessions the rules.

## License

Code is under the MIT License; the monitor's text and data are under CC BY 4.0. The bundled IBM Plex fonts (SIL Open Font License) and three.js (MIT) keep their own licenses. See `LICENSE`.
