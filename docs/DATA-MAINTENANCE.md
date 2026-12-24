# Maintaining an edition

This monitor is published in dated editions, not as a live feed. `src/data.json` is the authoritative observation record, and the narrative in `src/scripts/monitor.js` is written to match it. Claude drafts each edition; Jake Percy reads it and approves it before publication. Refreshing the data is automated; rereading the narrative is not, and must never be skipped.

## Sources

All free, no API key:

- FRED CSV exports for reserve balances (WRESBAL), Treasury cash (WTREGEN), financial conditions (NFCI) and the 10-year real yield (DFII10). Release dates are read from each series page.
- DefiLlama daily circulating supply for USDT (id 1) and USDC (id 2).
- CoinGecko daily BTC and ETH prices at 00:00 UTC, with the live intraday point discarded.
- SEC, Treasury, Federal Register and Congress.gov records for the policy section, checked each edition.

## Refreshing observations

```text
npm run fetch
```

The script retrieves 36 months of each FRED series, 365 matched days of stablecoin supply and 90 daily prices, validates them with the same rules the site uses, prints the three computed states, and writes `src/data.json`. It carries the editorial `policy`, `policyEnvironment` and `audit` sections over unchanged, stops if any of them is missing, and leaves `reviewedAt` alone. Archived editions from before 15 September 2026 have no `policyEnvironment`; add one manually before restoring such an edition.

Useful variants:

- `npm run fetch -- --dry-run` reports without writing.
- `npm run fetch -- --through 2026-09-13` drops observations after a date. Use it to rebuild an earlier edition or to extend history without moving the narrative's reference date.

What the script will not do, by design: interpolate a missing date, mix weekly levels with weekly averages, use an intraday price as a close, sum chain-level stablecoin totals, or describe the two-token universe as the whole market. If a source is unreachable or changes format it stops with an error rather than guessing.

Two details worth knowing:

- DefiLlama's value for the current day is a live snapshot that settles to whole units later. Differences are cents on hundreds of billions, but it is why an exact re-fetch may differ in the last decimals.
- FRED marks holidays with `.`; these become `null` and appear as gaps in the charts. A trailing `.` is dropped so the latest point is always a real observation.

## Edition workflow

1. Copy the current `src/data.json` to `archive/editions/<reviewedAt>.json`.
2. Run `npm run fetch`.
3. Reread every conclusion in `src/scripts/monitor.js` against the new numbers: the page headlines and orientation intros, the overview's brief verdict, the six `CHAIN` stories, the three `CHANGES` headlines and their order, the six chain stage texts (`stageContent()`), each chart card's answer and why line, and every "What it means" and "What would change our view". Check the four state-selected explanations and the per-token supply wording from `src/scripts/reading-copy.js` for nuance. Answers, directions, number lines and those short explanations update themselves; longer conclusions do not. Rewrite what the evidence no longer supports.
4. Check the policy items. Each carries its Federal Register document number (`frDocument`); `npm run check-policy` reads each one from the Federal Register API and confirms the stage, title, agency, publication date and comment-close or effective date, and lists the context documents the Policy page links. sec.gov refuses scripts (HTTP 403), so for SEC items the Federal Register is the record checked, and the page says so. The Federal Register can lag an agency's own release by days; an item without a number yet is reported as not checked. Update stages, deadlines and text as needed, and set `policyEnvironment` (state Improving, Unchanged or Deteriorating; confidence; one-line summary) to match.
5. Increment `edition`, set `reviewedAt`, add a line to `audit.changes`. Bump `assetVersion` in `site.config.json` if JS or CSS changed.
6. Run `npm run og` to redraw the share card for the new edition (needs Python with Pillow). Verify warns if you skip it.
7. Run `npm run verify -- --baseline <previous monitor.js>` (for example a copy of `git show origin/main:src/scripts/monitor.js`). It must pass without the "observations newer than narrative" warning. It fails if a sentence no longer fits the data (it names the sentence), if a date after "open", "due", "close", "until" or "ends" has passed, or if a line that says "last edition", "last time" or "turns … from" was left unchanged. The build also writes `dist/llms.txt` with a stamped current state (edition, check date, the four readings, the policy items); if it warns that `src/llms.txt.tpl` quotes a sentence no longer on the page, update the template.
8. Preview both desktop and phone widths, then push the edition branch for review; the merge publishes it (see `docs/DEPLOYMENT.md`).

Directional bands are documented on the Methodology page and implemented in `src/scripts/metrics.js`. They are editorial conventions, not fitted or backtested forecasts, and are not to be tuned to make a week look better.
