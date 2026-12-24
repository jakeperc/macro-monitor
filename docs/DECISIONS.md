# Decisions

A log of choices that are not obvious from the code, so that future edits, including automated ones, do not undo them by accident. Newest first.

## 2026-12-23 · Redesign: one board, one ribbon, charts at their real size

**Why.** The owner asked for a full redesign of the layout and theme. The old overview said the same four readings twice (cards, then the chain), the chain's map was a decoration beside them, and charts were scaled drawings whose type shrank with the screen.

**What changed.**

- **The look is security printing.** The monitor reads money and rules, so it borrows from the banknote: fine engraved line work on a paper-green ground. There is a light and a dark theme. The site follows the reader's system setting, and a button in the header switches and remembers the choice. Every color is a token in `style.css`, written once for both themes with `light-dark()`.
- **The overview's board answers the four questions on the chain itself.** Six links, in order, under one ribbon. The three measured readings sit in their own links with a plain answer, the figure, a strip that places the figure against its rule, and a trend line. Two links are watched without a reading and one is not measured; the board says so. The rulebook sits under the board because it applies to every link.
- **The transmission map is now that ribbon.** Still Three.js, still the owner's decision of 14 September. It is drawn from the page: each ring takes its place from a `.ring-spot` element and its color from that link's `data-tone`. **Ring color is the only thing it encodes.** Its twist, width and motion are illustration, and the caption says so. On wide screens a second ribbon stays beside the chain's text and lights the link being read.
- **Charts moved to `charts.js`.** They are drawn at their real pixel width, so type keeps its size on a phone. Gridlines sit on round numbers, a missing value stays a gap, and an axis that does not start at zero says so. Charts in one group share a crosshair and a time range, and a slider makes every observation reachable by keyboard.
- **The Policy page has a calendar** of every item, from publication to its comment deadline or effective date.
- **Each page's text is in its HTML.** `build.cjs` renders the pages with the page's own script and writes them into the files, so nothing shifts when the script arrives and a reader, a crawler or a fetch without scripts gets everything, evidence tables included. In the browser, `monitor.js` binds to that HTML when its check date and build match, and repaints otherwise.
- **Color means direction and nothing else.** Green, gray and orange are Tailwind, Neutral and Headwind, always with an arrow and the word. Blue is for links and data lines. A policy item's status uses neither.

**Must stay true.**

- Do not give the ribbon a second meaning (flow size, strength, probability). It shows direction only.
- Nothing outside the ribbon moves on its own. The ribbon has a pause control, stops off screen, holds still under reduced motion, and is replaced by plain colored rings where WebGL is missing.
- Do not use a direction color for anything that is not a direction.
- The two-column query `(min-width: 1080px) and (min-height: 600px)` must read the same in `monitor.js` and `style.css`.
- Without scripts a page cannot work out its own age. The `<noscript>` notice tells the reader to compare dates; keep it.

**Limits.** On a phone the overview is long, about ten screens, because every link's text stays visible. The ribbon needs about 200 KB of compressed Three.js; it loads after the page and only when it is near the screen.

## 2026-12-07 · Each token's change, not which issuer drove it

**Why.** A pre-publication copy review (issue #1) found that the Stablecoins page described which issuer was behind a change in combined supply, rather than what each token's supply did. The monitor reports supply; it does not rank issuers.

**What changed.**

- The callout is titled "How each token changed". While the larger token's share of a same-direction change prints as 55% or less, it still says the two "contributed about equally" (1 December rule). Above that it states both tokens' 30-day changes ("USDT −$7.1bn and USDC −$2.0bn over 30 days."), never one token's share.
- Stablecoins, What it means 1: the "about four-fifths" sentence is replaced by both tokens' 30-day changes, and its `sized()` range and test are removed. The sentence keeps a premise: both tokens move the same way. The judgment "the move is broad" went with it.
- Stablecoins, What it means 2: the latest week reads as "the two together were broadly flat", with each token's seven-day change in brackets.
- Chain link 4's headline is "Supply of both tokens fell over the month." (sign family `tokens`; same premise).
- The lead, `llms.txt`, the search description and the README describe "each token's 30-day change" rather than issuer attribution. "What supply cannot tell us" says supply does not assess issuers' reserves or redemption terms and lists both issuers' transparency pages, without a caveat on either.
- The footer reads "Drafted by Claude", as the top-line stamp and `llms.txt` already did.
- `scripts/lint-neutral.cjs` fails a sentence that names an issuer or its token and uses a ranking or attribution word ("only", "despite", "drove", "accounts for", "came from", "behind the change", "not a completed audit", and others listed in the file), unless the file allow-lists the sentence with a reason. Verify runs it before the stale-wording lint; the weekly routine runs it again on `last-run.md` before pushing (`docs/AUTOMATION.md`).

**Must stay true.** Describe each token's own change. The lint lives outside the edition allowlist, so an edition cannot add an allow-list entry; a wrong flag is fixed in its own pull request.

## 2026-12-01 · A claim checker reads the pages against the numbers

**Why.** Premises and ranges guard the sentences someone thought to guard. The plan's last check reads the pages as published, lists every number and direction claim, and checks each against the calculation, so a figure typed by hand or left behind by a refresh is caught wherever it is.

**What changed.**

- `scripts/check-claims.cjs` (`npm run check-claims`) renders the five pages from `dist/`, takes the visible text block by block and sentence by sentence, and reads every figure with its sign, unit and printed precision: dollar amounts, percentages, ratios, percentage points, counts and dates.
  - A figure matches when a value from `metrics.calculate` or `data.json` prints the same at that precision; when it is a stated method constant (the 7, 30 and 90-day windows, the 0.5% band, 1.5x and 0.75x, the square root of 365, $1 face value); or when the sentence quotes `data.json` text, such as a policy item's facts.
  - A direction word beside an unsigned computed change ("fell $16.0bn", "2.4% higher", "widened 1.9×") must agree with the change's sign as printed.
  - Errors, which exit 1: a figure that matches nothing, a direction that disagrees, a page that does not render. Warnings: a date that is not a policy date, a source's first, last or release date, the check date, the approval date or a comparison date.
  - Listed for the reviewer: sentences with a size, position, comparison or direction word and no figure.
  - Left out: charts, range buttons and the raw observation tables (code draws them from the series), and numbers written as words.
  - Output: `claims.json`, `claims.md` and the page text in `outputs/claim-check/`, which git ignores.
- **Edition 5:** 281 figures, 0 unmatched, 28 direction words checked and none disagreeing, 9 dates not in the data and 76 judgment sentences listed. The nine dates are all on the Policy page: the note on other open documents (29 and 30 September, 13 October, 30 November twice, 14 December, 10 November, 10 December) and the legal baseline (23 March 2026) cite Federal Register documents that are not policy items in `data.json`.
- **It runs inside `npm run verify`**, before the lint, because it passes cleanly on edition 5. The lint stays last so `npm run verify -- --baseline <file>` still reaches it. CI on an edition pull request therefore fails on an unmatched figure before the owner reads the edition.
- `tests/claims.test.cjs`: edition 5 is clean, with the nine dates named; a tampered figure ($9.1bn to $9.4bn) is unmatched with its sentence; "BTC fell 26.3%" changed to "rose" is a direction error; pages left alone while the reserve data moves leave $16.0bn and $2.964tn unmatched; a page that fails to render is an error.
- `docs/CLAIM-CHECK.md` is the brief for the fresh-context reviewer: its only inputs are the report, the page text and `data.json`. Its output is a disagreements table for `last-run.md`, and the owner merges only with no disagreements, or each one explained. `docs/AUTOMATION.md` step 5 points to it.

**Limits.** A figure that happens to equal another value at the printed precision passes; the report lists every value it equals so the reviewer can see which was meant. `check-claims.cjs` is outside the edition allowlist, so a checker that is wrong is fixed in its own pull request, never by changing the text to slip past it. Resolved 1 December (owner): `last-run.md` is an edition file at the repository root, so the run notes and the reviewer's table sit in the diff the owner reads before merging; the build does not deploy it.

## 2026-12-01 · Size and position words state their ranges

**Why.** Sign words follow their figures, but words that say how big a figure is or where it sits were typed and only reread: "nearly doubled", "about a fifth", "near the top of its three-year range". A refresh could move the figure and leave the word.

**What changed.**

- `ReadingCopy.sizes` in `reading-copy.js` lists each such phrase with the figure it describes and the range its plain meaning allows, read at the precision the page prints the figure. `sized(phrase, figures, sentence)` in `monitor.js` declares one beside its sentence; outside its range, the page fails like any premise, and verify names the sentence, the rule and the figure.
- The ranges were set from the words before edition 5 was checked against them. "About" a ratio is within 10% of it; "about" a fraction is within 3 percentage points (a fifth is 17 to 23%); "nearly" is up to 10% short and never reaching; "near the top" of a range is its top fifth and "high" its top third, measured from the low to the high of the series shown; "steadied" is a week's move of at most 5% either way; "calmer" and "slowed" mean the week's figure is below the month's.
- The two "Three of the four" sentences state their count as a premise (four proposals listed, three closed before the check date), and "has slowed but not reversed" adds that the seven-day change, to 0.01%, is not positive.

| Phrase | Where | Figure, as printed | Range | Edition 5 |
|---|---|---|---|---|
| "nearly doubled" | Overview headline | BTC latest 30-day volatility over the 30 days before, to 0.1 | 1.8 to under 2.0 | 1.9 (1.885) |
| "by about as much" | Overview intro | the larger widening over the smaller (ratio to 0.1, minus 1) | at most 1.25 | 1.11 (0.9 and 1.0) |
| "about twice" | Overview, What it means 1 | BTC and ETH volatility ratios, to 0.1 | 1.8 to 2.2 | 1.9 and 2.0 |
| "close to double" | Methodology, weekly changes | the same ratios | 1.8 to 2.2 | 1.9 and 2.0 |
| "Prices steadied" | Overview, What it means 2 | size of the BTC and ETH seven-day changes, % to 0.1 | at most 5.0 | 1.8 and 2.6 |
| "One calmer week" | Overview, What it means 2 | volatility of the last seven daily returns over the 30-day volatility | under 1 | 0.65 and 0.60 |
| "has slowed" | Overview, What it means 3 | daily pace of the seven-day supply change over the 30-day pace | under 1 | 0.11 |
| "about a fifth" | Macro, reserves chart | share of the three-week rise the latest week gave back, whole % | 17 to 23 | 19 (18.6) |
| "about four-fifths" (removed 7 December) | Stablecoins, What it means 1 | USDT's share of the 30-day USDT + USDC change, whole % | 77 to 83 | 78 (78.1) |
| "near the top of its three-year range" | Chain link 3; Macro, real-yield chart and What it means 2 | latest real yield's position from the series' low (0) to high (1) | at least 0.8 | 0.85 (2.73% in 1.53 to 2.95%) |
| "safe yields are high" | Macro, price-of-risk heading | the same position | at least 2/3 | 0.85 |
| "three-year" | the same sentences | years from the first to the last real-yield observation, whole | exactly 3 | 3 (3.07) |
| "Three of the four" | Overview, What it means 5; Policy, What it means 2 | proposals closed for comment before the check date, of those listed | 3 of 4 | 3 of 4 |

- Every phrase passes on edition 5, which renders byte for byte as before.
- `tests/narrative.test.cjs` moves each figure out of its range on a copy of edition 5 and checks that the page stops with that sentence and the figure. Two older fixtures changed because the new checks rightly caught them: "both up 4%" now leaves the latest week as it was (spread over all 30 days, the rise lifted the week 10 to 12%, and "Prices steadied" stopped the overview), and the flat real-yield move now raises the first value instead of lowering the latest (which put the yield 59% up its range). `tests/reading-copy.test.cjs` checks the range edges and that every phrase in the table is used by a `sized()` call and no call names an unlisted phrase.
- **The ranges sit outside the edition allowlist.** `reading-copy.js` is not a file an edition branch may change, so the weekly routine cannot widen a range to publish. A new phrase gets its entry in its own pull request.

**Not guarded, still reread every edition.** The "What would change our view" conditions; edition-relative wording ("the last edition", "last time", "turns … from", "the reading that moved", "stays Neutral", "still contracting", "the continued 30-day contraction", "The backdrop got worse", "no item changed stage"); typed dates ("18 January", "between 19 October and 3 November", "7 December"), which the stale-wording lint catches once past; claims the data cannot test ("the two largest dollar stablecoins", "four more documents were open for comment", "usually move against each other"); the policy text and `policyEnvironment.summary` in `data.json` ("most changes are still proposals"); and judgments ("looks worse than it is", "pulls both ways", "the move is broad", "a pause, not yet a floor").

**"About equally" tightened (owner, 1 December).** `contributionHeadline` printed "contributed about equally" whenever the larger issuer's share was under 60%. It now does so only while that share prints as 55% or less; above that it states the share ("About 56% of the net increase came from USDT"). Edition 5 is at 78%, so its text does not change. (Changed 7 December: above 55% the callout states both tokens' changes instead of one share.)

**Must stay true.** Do not type a size or position word without a `sized()` check. Never widen a range to pass an edition; rewrite the sentence.

## 2026-12-01 · llms.txt names the drafter and the approver

- The opening of `llms.txt` said "A research monitor by Jake Percy". It now reads "A research monitor on the backdrop for digital assets, drafted by Claude and approved for publication by Jake Percy", matching the page stamp. `tests/llms.test.cjs` checks the sentence and that the old one is gone.
- The "Author" paragraph became "**Publisher.** Jake Percy." on the owner's instruction (1 December), so it no longer contradicts the drafting line. The Related link and the quoted footer ("interpretations are the author's own") are unchanged: the footer is page text the template quotes word for word.
- **Size.** `dist/llms.txt` is now 10,130 bytes unapproved and 10,150 with an approval date, against the 10,240 cap: about 90 bytes of headroom. The 11 November warning stands.

## 2026-12-01 · "Checked", not "Reviewed"

**Why.** The top line names who drafted an edition and who approved it. Four other places still said "Reviewed <date>" without naming anyone, so they read as a manual review the stamp no longer claims. The date they show, `reviewedAt`, is when the edition was last checked against its sources.

**What changed.**

- Policy evidence lines: "· Reviewed 28 Nov 2026." became "· Checked 28 Nov 2026."
- Methodology, source freshness: the Policy row reads "Checked <date>".
- Historical-edition notice: "Historical edition · Checked <date>. This interpretation has not been refreshed."
- Newer-data notice: "Observations through <date> are newer than the narrative, last checked <date>."
- llms.txt says "Edition N (checked <date>)", "the day the edition was checked", "as of the date the edition was checked" and "no check date", in place of "review date". README and the maintenance doc's description of llms.txt follow.
- The data key stays `reviewedAt`. Renaming it would touch the fetch script, the lint, the freshness check that reads the deployed `data.json`, the frozen fixture and every archived edition, for no reader-visible gain.

**Left as is.** Edition 5's Policy note "four more documents were open for comment when this edition was reviewed" (monitor.js, the line the stale-wording lint already fails) is retired narrative; edition 6 rewrites that paragraph and should say "checked". Operator messages (verify's warning, `check-freshness`, `check-policy`, `fetch-data`), code comments and this log keep "review", which there means the drafting reread, not a claim on the page.

**Must stay true.** No reader-facing "Reviewed" without a named reviewer. `tests/narrative.test.cjs` checks the four places and both notices.

## 2026-11-30 · Own address on GitHub Pages; editions approved by merge

- **Address.** The monitor moved from `jakepercy.com/macro-monitor/` to its own subdomain, `https://macro-monitor.jakepercy.com`, served by GitHub Pages at the root (`basePath` `/`). `site.config.json` gained `hubUrl`, the author's site, because `llms.txt` must link the hub's `llms.txt`, which `siteUrl` no longer points to. At the root the build writes its own `robots.txt` with a `Sitemap:` line.
- **Publication.** A weekly routine drafts each edition on an `edition/N` branch; the owner reads it and merges; the merge deploys (`pages.yml`). Nothing merges itself. The pages say so: "Drafted by Claude · approved for publication by Jake Percy on <date>", where the date is the merge date the deploy passes as `APPROVED_AT`. A build without that date says "not yet approved for publication". The share card, drawn before the merge, says "approved by Jake Percy before publication".
- **Why not "reviewed".** The former stamp claimed a manual review. "Approved for publication" says only what the merge proves.
- **Error reports** go to the repository's GitHub issues, linked from every page's footer.

## 2026-11-30 · Direction words follow their signs; one-way sentences state their premises

**Why.** The verbs beside computed figures were typed for one edition's signs. A refresh can flip a sign without changing a state: with BTC and ETH both up 4% over 30 days, market risk stays Elevated, and the typed headline would have read "BTC fell 4.0%". USDT and USDC can also move in opposite directions over 30 days, which breaks any sentence that gives them one verb.

**What changed.**

- `ReadingCopy.signs` in `reading-copy.js` holds word families (`moved`, `were`, `is`, `grew`, `than`, `above`, `swings` and others), each as rising, falling and flat. Every direction word beside a computed figure comes from `change`, `word`, `pair` or `bySign`, read at the precision the page prints, so a figure shown as 0.0% gets the flat word ("was flat", "Unchanged") rather than "up".
- `pair` lets two figures share a verb only when both move the same way ("BTC fell 26.3% in 30 days and ETH 29.5%"); otherwise each carries its own ("and ETH rose 4.0%").
- A sentence whose grammar or claim fits only one direction or state ("Both big issuers shrank", "Three better weeks, then a dip", "That meets the Elevated rule") names its premise with `premise()` in `monitor.js`. If a premise fails, the page does not render, and `npm run verify` stops with every failing sentence named: `scripts/render-pages.cjs` renders all five pages in Node from `dist/`.
- Edition 5 renders byte for byte as before.
- `tests/narrative.test.cjs` renders flipped fixtures built from edition 5: BTC and ETH both up 4% with market risk unchanged, BTC up while ETH falls, opposite USDT and USDC 30-day signs, a flat 90-day supply change, a flat real-yield move and a weekly reserve rise.

**Still typed.** (Updated 1 December 2026.) Size and position words are now checked: "nearly doubled", "by about as much", "about twice", "close to double", "Prices steadied", "One calmer week", "has slowed but not reversed", "about a fifth", "about four-fifths" (removed 7 December), "near the top of its three-year range" and "safe yields are high" each state a range in `ReadingCopy.sizes`, and the two "Three of the four" sentences state their count; the build fails when a figure leaves its range (see the 1 December entry). Still reread every edition, because no figure decides them: the "What would change our view" conditions, edition-relative wording ("the last edition", "last time", "turns … from", "the reading that moved", "stays", "still", "got worse", "no item changed stage"), typed dates, claims the data cannot test ("the two largest dollar stablecoins", "four more documents"), the policy text in `data.json`, and judgments such as "the move is broad".

**Must stay true.** Do not type a direction word beside a computed figure; use a family, or add one. Rewrite a guarded sentence and its premise together.

## 2026-11-11 · Share card, phone first screen, chart ranges, loading skeleton

Four UX changes Jake approved together ("everything except 1"; the since-last-edition comparison was not wanted).

- **Share card per edition.** `npm run og` (`scripts/og-card.cjs` and `scripts/make-og.py`) draws `src/og-image.png` from the four readings, computed with `metrics.js`, so the card cannot disagree with the page. It needs Python with Pillow, uses the site's own Plex Sans files, and the PNG is committed so the build never needs Python. `src/og-image.json` records the edition shown. The og:image URL carries `?e=<edition>` because LinkedIn caches previews by URL. Verify warns when the card is behind `data.json`. `make-icons.py` no longer draws the share card; the September card is kept in `archive/pre-redesign-2026-11-11/`. The overview's meta description was rewritten in plain language.
- **Phone first screen.** At 720px and below: a tighter header, no eyebrow above the overview headline, only the intro's first sentence (the rest is in `.intro-more`, still in the page), and the data dates as one range. Measured at 375 by 812: the first answer moved from 853px to 534px. Desktop is unchanged.
- **Chart ranges.** `rangedChart()` wraps the four Macro charts and the supply chart with 1M, 3M and 1Y buttons plus the full span. A range is offered only when it is shorter than the series and holds at least eight observations, so weekly series get no 1M. A shorter range is a slice of the same series redrawn with its own axis; nothing is resampled. Each chart labels its latest value beside the end dot. `bindChart()` binds one chart, so a redrawn chart is bound on its own.
- **Loading skeleton.** `build.cjs` puts a placeholder in the shape of the page into `<main>`, replaced when the page script renders. A `<noscript>` style hides it when scripts are off, so the existing notice shows instead. The shimmer is the loading cue; it is gone once the page renders.

**Edit hazard, found the hard way.** When scripting edits to `monitor.js` with JavaScript's `String.replace`, a `$'` in the replacement text (for example `prefix: '$'`) inserts the rest of the file. Use a replacer function, or split and join. `node --check` in verify caught it; the file was repaired by removing the duplicated tail after checking the two copies matched.

## 2026-11-11 · One type family: IBM Plex

**Why.** Jake asked for type that reads like a large tech company's product rather than a generated page. Two things carried the template look: a Georgia serif for headlines, answers and figures, and wide-tracked uppercase mono for every small label.

**What changed.**

- **IBM Plex Sans** is the text face for everything people read, at 400, 500 and 600. It is IBM's own corporate typeface and the same family as the Plex Mono the site already hosted.
- **Headlines** are Plex Sans 600 with tight tracking. The second line drops to 400 in the accent colour.
- **Labels** are sentence case at 12–13px, medium weight, with no wide tracking.
- **Figures** use the sans with tabular numerals, so values line up without a monospace face.
- **Plex Mono** stays only where digits must line up in columns: the evidence tables and the chart hover readout.
- **DM Sans** is retired, and Georgia is gone.
- **Files.** The Sans files are the `@fontsource/ibm-plex-sans` 5.1.0 package's Latin subset, copied from a copy already installed in another of the author's projects rather than downloaded again. The licence is `fonts/LICENSE-IBM-Plex-Sans.txt` (SIL OFL 1.1). DM Sans and its licence moved to `archive/pre-redesign-2026-11-11/fonts-retired/`.
- **Loading.** The page preloads Sans 400 and 600, the two weights on the first screen. `verify-build.cjs` now requires the Plex Sans files instead of DM Sans.

**Must stay true.** One family. Do not reintroduce a serif display face or uppercase tracked micro-labels. Keep mono out of running text.

## 2026-11-11 · Instrument surface and a voice rewrite

**Why.** Jake asked for a much better design and for plainer, more specific copy. The page was competent but flat: nothing above the fold was a picture of the data, the four readings were sentences, and the prose ran in even lists of three. This supersedes the "deliberately quiet" surface noted on 14 September; the reading rules, routes, data and the Three.js map are unchanged.

**What changed.**

- **Reading cards are instruments.** Each card leads with its answer, then one number (`figure` in `buildGauges()`), then a small trend line drawn from the real series by `spark()`: 26 weeks of reserves, 90 days of USDT + USDC supply, 90 days of BTC price. The rulebook has no series, so it shows one mark per policy item by stage (`pips()`).
- **Trend lines stay honest.** They have no axis, so each caption says what it spans and that it is scaled to its own range. Dates are spaced to scale and missing values are skipped, never filled. Exact values stay on the linked page.
- **Overview order.** Headline, a "Data through" strip with each source's last date, the four cards, the week's three changes, what it means, then the chain. The cards moved above the week strip so the first screen shows data.
- **Surface.** Appended as one block at the end of `style.css` ("Instrument surface"), so the September device fixes above it are untouched. Glow colours are stored as bare HSL triplets and composed into multi-stop halos; the background has a static grain and vignette; labels are small tracked mono. One hover response is used on every card.
- **Nothing pulses or blinks.** On Jake's live dashboards those signals mean "live", and this is a dated edition. The one entrance animation runs once on load and is off under reduced motion.
- **Voice.** Rewritten against Jake's own writing rules: a concrete number in the headline, named actors (Tether, Circle, the OCC, the Fed's H.4.1), sentences that run long enough to carry a reason, confidence matched to the claim, and paragraphs that do not all end on a punch line. `meaning()` and `closing()` accept a list of paragraphs.
- **Numbers in prose are computed.** The headlines, the three weekly changes and "What it means" fill their figures from the data, so a sentence cannot misquote one. The verbs and comparisons are still typed ("fell", "shed", "still lower"). **A refresh that flips a sign makes those sentences false**, so the edition reread is as mandatory as before. (Superseded on 30 November 2026: direction words now follow their signs, and one-way sentences state premises that verify checks.)

**Must stay true.** Keep the two-token universe explicit in any headline that quotes supply. Name issuers neutrally. Do not add a continuous animation outside the map. Sentences the llms.txt template quotes (the reading rules, the chain's "possible routes" line, the limitations, the scope note, the footer) were left word for word.

## 2026-11-11 · Final rules join the policy list

**Why.** Edition 4 had its first adopted rule worth tracking: the OCC's GENIUS Act rules for the stablecoin issuers it supervises (Federal Register 23 October 2026, effective 18 January 2027). The list held proposals only, keyed on a comment deadline, so the most consequential item sat in a collapsed note. Jake approved giving final rules their own place.

**What changed.**

- A policy item with `"status": "Final"` carries `effectiveDate` instead of `commentDeadline`. The page shows "Takes effect" and that date in the deadline slot; the evidence line adds it; the caveat says a final rule does not apply before its effective date. Proposals are unchanged, and a past comment deadline now reads "Comments closed".
- The page counts proposals and final rules separately ("four proposals and one final rule"). The open-for-comment count on the overview card ignores final rules.
- `render-llms.cjs` lists a final rule as `takes effect <date>`; the llms test checks whichever date the item carries and that this edition exercises the final branch.
- Final rules sort first in `data.json`. Name the rule precisely: an interim final rule (Treasury's 30 September state-certification procedures) is also in force, so "one rule is final" would overstate.

**Watch: llms.txt is at its size cap.** The portfolio validator caps `llms.txt` at 10,240 bytes, and edition 4 builds to 10,239. Every policy item adds its title, source, date and URL to the stamped block. One more item, or a longer title or URL, fails `npm test`. To make room, prefer a shorter official URL (the govinfo PDF rather than the Federal Register article page, as here) or tighter template prose. Do not drop a policy item to fit, and do not raise the cap here without changing the portfolio validator to match.

## 2026-10-03 · Chain and 3D map merged into one scroll-linked section

**Why.** Jake viewed the overview on a foldable phone and the explorer looked broken. The live site was still serving the v5 build, so the label overlap had already been fixed locally (see the 15 September QA entry). His deeper objection stood: you clicked a bubble, then had to look below the canvas for the text. On small screens the trigger and the content were far apart, and five of the six stages were always hidden. The overview also showed the six links twice, as the ribbon and then the explorer directly below it.

**What changed.**

- **One section.** `chainSection()` in `monitor.js` replaces `ribbon()`, `explorer()` and `selectNode()`; `nodeContent()` is now `stageContent()`, with the same prose.
  - Each link is a numbered step on a vertical rail. It carries its reading chip, the `CHAIN` story, the stage title, "What happened" and a visible evidence link.
  - Why it matters, how it could travel, the caveat, the method and confidence sit in a "More" collapsible under the link.
  - The rulebook row follows the six links. `#chain` stays on the section, and each step has `#chain-1` to `#chain-6`.
- **Layout by width.**

  | Width | Layout | Map |
  |---|---|---|
  | ≥1051px and ≥600px tall | Two columns | Pinned left (`position: sticky`), zigzag of six nodes with labels to the right |
  | 721–1050px (tablets, unfolded foldables) | Timeline | Decorative row above the list |
  | ≤720px | Timeline | Smaller row, numbers only |
  | No WebGL, or the module fails | Timeline only | Map hidden (`.map-off`) |

  The query `(min-width: 1051px) and (min-height: 600px)` appears in `monitor.js`, `transmission.js` and `style.css` and must stay identical.
  - Tablets and foldables get the timeline because two columns would leave the text too narrow.
  - The height guard keeps short windows, such as phone landscape, from pinning a map that cannot fit.
- **The map follows the reader.**
  - In two columns, the link whose top has passed the reading line (30% down the viewport, below the header) is highlighted. The map's matching node is raised at the same time. At the foot of the page the last link wins, because a tall window cannot lift it to the line.
  - Clicking a node or its label scrolls to that link and moves focus there. The scroll is instant under reduced motion.
  - Nothing scrolls unless the reader asks.
  - In the single-column layouts nothing is highlighted.
- **Accessibility.**
  - The map, including its labels, is `aria-hidden`, and its labels are not focusable. Every word it shows is in the list.
  - The tab order is the motion control, then each link's evidence link and its "More".
  - The highlight is a class, not `aria-current`. "Active" is a side effect of scroll position, and announcing it would be noise.
- **Hedges kept.**
  - "This maps possible routes, not proof that money takes them." is unchanged; llms.txt quotes it.
  - "Read left to right" became "Read top to bottom".
  - The old diagram note joined the same paragraph.

**Must stay true.**
- Every link's text is readable without the map.
- The pinned map box must not sit inside an `overflow: hidden` ancestor, or `position: sticky` silently stops working.

## 2026-10-01 · llms.txt for AI readers

The pages draw everything with JavaScript, so most AI fetchers see an empty shell. `npm run build` now also writes `dist/llms.txt`. Every page links it from its head and from its `<noscript>` notice, which moved from the foot of the page into `<main>` and now repeats the portfolio sheet's summary and caveat. Choices worth keeping:

- **Generated, not typed twice.** The prose is `src/llms.txt.tpl`. `scripts/render-llms.cjs` fills in the state, answer and direction tables from `metrics.js`, the data schema from `data.json`, and a "Current state" paragraph from the same calculation the page runs. The paragraph is dated by the latest observation, not the build, because the top-level `through` in `data.json` is only the fetch cutoff. The week headlines and other hand-written narrative are deliberately not stamped.
- **Thresholds are quoted, not restated.** The +0.5%, 1.5x and 0.75x bands and the seven-day window are literals in `metrics.js` and `monitor.js`, not exports. The template quotes the page's own rule text, and the build checks every quoted passage, every anchor and the seven-day window against the source.
- **It must never fail an unattended build.** A refresh runs `npm run verify` (see `docs/AUTOMATION.md`). Bad data drops the stamped paragraph and warns; a reworded quote warns. Only a missing file, or a page without its link, fails, and only in `verify-build.cjs`.
- **The head link is root-relative** (`__BASE__llms.txt`). The routes are nested folders, so a bare `llms.txt` would point at a different, missing URL on four of the five pages.
- **The opening blockquote** must equal this monitor's entry in the author site's llms index. Change one, change the other.

## 2026-09-29 · Answers lead the refreshed reading order

The overview now shows a brief verdict, the three weekly changes, four question cards and the implication before the full six-link chain. On phones, the previous chain occupied most of the first screen and delayed the current answers. Topic pages use a compact locator with links to their relevant evidence and back to the full chain. The September 15 framework-first decision still governs the content, but its chain-first order and repeated six-step locators are superseded.

The Three.js explorer remains the signature visual. It loads when the reader approaches it, while its semantic stage buttons work immediately and when WebGL is unavailable. (Superseded on 3 October 2026: the stage buttons and detail panel are gone, and the map now sits beside the chain's text.) Selection highlights the chosen stage and neighboring route; the route and motion are explicitly illustrative, never measured flows. Small labels, chart source links, disclosures and card destinations are more legible. Keep the full chain on the overview and preserve existing evidence anchors.

## 2026-09-29 · Short reading text follows computed states

Jake approved the middle path deferred on 14 September. The four reading-card explanations now select a short sentence from `src/scripts/reading-copy.js` using the computed state. The stablecoin issuer attribution also handles growth, decline, offsets and no change without assuming USDC leads. This does not alter the reading rules or page design. Headlines, the three weekly changes, explorer stages and "What it means" remain reviewed prose. Every edition still needs a full editorial reread; the short templates prevent a state label and its adjacent explanation from directly contradicting each other.

## 2026-09-15 · Device QA pass: responsive and touch fixes

Every page was audited at 24 widths from 320 to 1920 pixels for sideways overflow, content spilling out of boxes, the nav underline, 3D map label placement, chart text size and collisions, table fit, anchor landings and touch behaviour. Fixed:

- **Tablet overflow.** The rulebook tag could not wrap inside four narrow cards and pushed the overview sideways at 721 to 1050 pixels. Cards are now two columns up to 1050 pixels and tags inside cards wrap.
- **Chain on small tablets.** Six columns were too narrow at 721 to 960 pixels; the chain is three by two there.
- **3D map.** The script chose its phone layout from the scene's own width while the stylesheet used the viewport, so 721 to 768 pixels got the phone layout in the shorter box and labels fell outside. The script now follows the stylesheet's 720 pixel breakpoint. The phone camera widens when needed so all three rows and their labels fit, which fixes clipped bottom labels at 480 to 720 pixels. In the one-row layout, labels are capped to the gap between nodes.
- **Charts.** Text was sized in chart units and rendered at 5 to 8 pixels on phones and tablets. The script now sizes axis labels to at least 11 pixels and the readout to at least 10.5 pixels for the chart's actual width, hides year labels that would collide, and keeps the readout box inside the chart. On touch, lifting a finger used to hide the readout immediately; it now stays until the next tap elsewhere.
- **Methodology table.** It scrolled sideways on tablets. Cells now wrap up to 1100 pixels and rows stack below 900.
- **Nav underline.** It floated about 9 pixels above the header border on desktop and tablet; links now stretch to the header height so the underline sits on the border at every breakpoint.
- **320 pixel phones.** Smaller nav text so the last link clears the screen edge, and smaller stablecoin contribution figures.
- **Safari and touch safeguards.** Prefixed backdrop blur, the built-in disclosure triangle hidden on summaries, text-size adjustment disabled, and card hover tint limited to devices that can hover. These are standard WebKit safeguards checked only in Chromium, not on a physical iPhone or iPad.

## 2026-09-15 · Framework-first reading order

**Why.** Jake's verdict: the information was all there, but readers had no framework to hold it. The overview presented 23 separate units, stated its thesis four times and hid half its prose; no state label was defined anywhere visible. The audience is his professional network and portfolio visitors, who should be able to scan the whole site quickly and know what is going on.

**What changed.**

- **Three layers on every page.** The picture (headline and chain), the answers (this week in three lines, one card per question), then the meaning, the 3D explorer, what would change our view and the limits.
- **One metaphor, with its hedge.** Six links from Washington to a crypto portfolio (`CHAIN` in `monitor.js`). The overview shows the full ribbon with a one-line story per link; every other page shows a compact locator with its links highlighted. The ribbon says in the same breath that it maps possible routes, not proof that money takes them.
- **Four readings, each a question.** Every card shows the question, a computed plain answer (`ANSWERS` in `metrics.js`), the week's numbers, one hand-written line on why it matters, and the specific state plus a shared direction. Directions are Tailwind / Neutral / Headwind (`DIRECTIONS`), chosen over "Supportive" because they describe the backdrop rather than sounding like advice. The tally counts the three measured readings only; the rulebook is shown beside it as our judgment.
- **The policy reading is data.** `policyEnvironment` in `data.json` holds its state, confidence and summary. It is editorial and carried over by the fetch script with `policy` and `audit`.
- **Plain language in the visible layer.** Terms are defined in the phrase where they appear; the full glossary lives on the Methodology page only. The policy items' visible fields (answer, why, who, watch) were rewritten; facts, caveats, stages and dates are unchanged. Headlines and the "What it means" paragraphs were left unchanged. The explorer panel keeps what happened, why it matters and how it could travel, with one evidence link and the caveat and method in one collapsible.
- **Hardcoded state words removed.** The stablecoin horizon labels and the policy card state were literals; they are now computed. The USDC share sentence falls back to showing both issuers' changes when either shrinks.

**Deviations from the approved plan.** Cards carry no separate headline, because the week strip already holds the three headlines and cards would have repeated them. The top line carried a manual-review label rather than promising a weekly review before the routine existed. (Replaced on 30 November 2026 by "Drafted by Claude · approved for publication by Jake Percy on <date>", with the date stamped at deploy.) Coloured dots in the header navigation were skipped because they risked overflow at phone width. There are no dotted term links; definitions sit in place instead. On the sub-pages the headline and orientation come before the chain locator, mirroring the overview's headline-then-ribbon order, rather than after it.

**Must stay true.** Answers, directions, tallies and numbers are computed; the chain stories, card "why" lines, week headlines and orientation intros are hand-written and reread every edition. The chain markup never uses `data-node` or `.node`, which belong to the 3D map. Sentence templating remains deferred (see below).

## 2026-09-14 · Code hygiene bundle: done

Jake approved the four changes in the order recommended below. Each was verified before the next started.

1. **`monitor.js` reformatted** with Prettier (config in `.prettierrc`, run with `npm run format`; Prettier is fetched by `npx`, not installed as a dependency). The HTML template literals were then split so that each block-level tag starts a new line. Verified by rendering every route with the old script and the new one in the same page and comparing the normalised HTML: byte-identical on all five routes. The file went from 82 lines with a 5,941-character line to about 700 lines with nothing over 760 characters.
2. **Tests read from `src/`**, so `npm test` works without a build. `scripts/verify-build.cjs` still loads the built `metrics.js` against the built `data.json` as a smoke check that the copy in `dist/` works.
3. **Fonts self-hosted.** DM Sans (variable, 400 to 700) and IBM Plex Mono (400 and 500), Latin and Latin Extended subsets, downloaded from Google Fonts' own file server and stored in `src/fonts/` with both Open Font License texts. The `@import` is gone; the two Latin files are preloaded. Glyphs outside those subsets (the arrows, for example) fall back to the system stack exactly as they did before.
4. **One stylesheet.** `theme.css` was merged into `style.css` by a script that dropped 113 declarations provably overridden by a later rule with the same selector and media query, folded duplicate selectors, and deliberately left 15 declarations in place where folding them earlier would have changed the responsive cascade (those lines carry a comment). Verified by loading every route at 1600, 1280, 1000, 700 and 375 pixels, recording the computed style of every element under the merged file, swapping in the two old files, and recording again: no differences on any route at any width. Six rules that matched nothing on any page (the unused bar styles, a method-row spacing rule and the footer rule superseded by the disclaimer row) were then removed; the `.notice` rule stays because it only appears when an edition is stale or unreviewed. One quirk worth knowing for future checks: with the WebGL canvas on the page, Chrome reports the main column's auto margins as 0px in `getComputedStyle` even though the column is centred; measure with `getBoundingClientRect` instead.

Keep the code formatted: run `npm run format` before committing. Do not add a second stylesheet; put overrides next to the rule they override.

## 2026-09-14 · Deployment by manual upload of `dist/` (superseded 30 Nov 2026)

The built `dist/` was uploaded by hand, with no deploy automation. Superseded 30 Nov 2026 (GitHub Pages): a merge to `main` deploys; see `docs/DEPLOYMENT.md`.

## 2026-09-14 · Mount path is `/macro-monitor/` on jakepercy.com (superseded 30 Nov 2026)

The monitor was first served under its own path on jakepercy.com, alongside the author's other dashboards. The path lives in `site.config.json` and is filled into the HTML and scripts at build time. To rename it, change that one value and rebuild. Superseded 30 Nov 2026 (GitHub Pages): the site moved to `https://macro-monitor.jakepercy.com` at `basePath` `/`.

An earlier deployment manifest for another hosting service was removed because the site will not be hosted there.

## 2026-09-14 · Validation cutoff comes from the retrieval date, the narrative date is separate

`metrics.js` rejects any observation dated after the retrieval date. It used to reject anything after `reviewedAt`, which made it impossible to fetch new data without first claiming a review. Now `reviewedAt` is purely editorial. If observations run past it, the page shows a notice and verify prints a warning, but the site still builds so the new numbers can be inspected before the narrative is rewritten.

## 2026-09-14 · Chart history: 36 months of FRED, 365 days of stablecoin supply, 90 daily prices

Jake asked for at least 18 to 24 months. Three rolling years show the reserve drawdown, the 2023 banking stress in financial conditions and the real-yield regime, which makes the "not a full cycle" caveat less necessary. The stablecoin chart shows a year. Prices stay at 90 days because the volatility comparison needs 61 and the free CoinGecko API caps daily history at a year anyway. The fetch script has these as configuration.

## 2026-09-14 · Keep the Three.js transmission map (Jake's decision, skipped for now)

The owner chose to keep the 3D map. For the record, the case for an SVG or CSS replacement, so the trade-off is visible if performance ever becomes a problem:

**Why SVG would be better on paper**

- Weight. Three.js is about 800 KB across two vendor files, more than everything else on the site combined. An SVG map of six nodes and five paths would be a few kilobytes and render on the first paint.
- The geometry encodes nothing. The methodology page says so: height, lighting and motion mark selection and reading order only. Everything the 3D map communicates can be drawn flat.
- One fewer moving part. WebGL can be unavailable, lose its context, or drain a phone battery. The fallback code that handles those cases exists and works, but would not be needed at all.
- Easier automation. A future routine editing stage text never has to reason about a rendering library.

**Why keeping it is a reasonable choice**

- It is the site's one signature visual and the thing a visitor remembers. The rest of the design is deliberately quiet, so a single moment of depth carries weight.
- The implementation is careful: low-power renderer, pixel-ratio cap, pauses when offscreen or in hidden tabs, respects reduced motion, disposes on page hide, and the stage buttons stay keyboard accessible without WebGL.
- The cost is paid once per visit and only on the overview page. Vendor files are cache-friendly and could be served with long cache headers.
- Cost to replace is not zero. A flat map that looks as considered would need real design time, and the interactive selection logic would need to be rebuilt.

**If it is ever revisited**: replace only the canvas inside `.chain-map` with an inline SVG that mirrors the current positions and highlights the same node, and delete `src/vendor/` and `transmission.js`. The stage content lives in `monitor.js` and would not change. (Updated on 3 October 2026; the stage buttons and detail panel this note originally mentioned no longer exist.)

## 2026-09-14 · Deferred: key hand-written sentences to computed states (resolved 2026-09-29)

Deferred at the owner's request; resolved 29 September 2026 (see that day's entry, "Short reading text follows computed states").

**What it means.** Today the site computes three states (dollar liquidity, stablecoin liquidity, market risk) from the data, but the sentences around them are fixed prose written for the 13 September numbers: "The reserve rebound brings near-term funding relief", "USDC is driving the increase", "volatility has more than doubled". If reserves fall next week, `npm run fetch` will flip the state label to Restrictive while the sentence beside it still says relief. The proposal is to write a small set of alternative sentences per state, for example three versions of the dollar-liquidity signal text, and let the code pick the one that matches the computed state. Numbers inside sentences are already live; the choice of sentence would become live too.

**Pros**

- Consistency is guaranteed at the sentence level. A label and its explanation can never disagree.
- Less to reread each week. The review shrinks to the headline, the three "What changed" items and the "So what?" paragraphs, which genuinely need judgement.
- Safer automation. A routine that only refreshes data can never leave a false sentence on the page.
- Edge cases get handled once. The "About 85% of the net increase came from USDC" line, for instance, prints nonsense if either token shrinks; a templated version would branch on sign.

**Cons**

- It quietly moves the site from "reviewed research" toward "generated dashboard". The methodology page promises that a calculation is not a conclusion. Templated prose is closer to a conclusion produced by a rule.
- Templates flatten nuance. "Improving" covers a small uptick and a decisive turn; one sentence cannot say which. The current prose can.
- More code, more tests, and the sentences still need writing, now several per state. The first edition costs more, not less.
- False confidence. Once the sentences update themselves, the temptation is to skip the reread, which is exactly when a stale headline or a wrong "What changed" ranking slips through.

**Middle path if wanted later**: template only the four signal-card sentences and the USDC-share line, which are short and mechanical, and keep the headline, the three changes, the transmission stages and every "So what?" hand-written. That removes the most likely contradictions while keeping the editorial character.
