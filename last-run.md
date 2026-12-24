# Run notes: edition 6, checked 23 December 2026

Observations are cut off at 23 December 2026. Previous edition: 5, checked 28 November 2026.

## What moved

| Reading | Edition 5 | Edition 6 | Why |
|---|---|---|---|
| Dollar liquidity | Neutral | Improving, Tailwind | Reserves rose $3.4bn in the week to 16 December and are 0.5% higher than four weeks earlier. Both changes are positive, which is all the rule asks for. The weekly gain is 0.1%. |
| Stablecoin capital | Contracting, Headwind | Contracting, Headwind | USDT and USDC together: −1.89% over 30 days, −1.08% over seven. |
| Market risk | Elevated, Headwind | Mixed, Neutral | BTC volatility is 1.9 times the previous 30 days, ETH 1.2 times. The rule needs both at 1.5 times. |
| U.S. rulebook (our judgment) | Improving, Tailwind | Improving, Tailwind | A second final stablecoin rule. |

## Policy items

- Added: the FDIC's final GENIUS Act rule (FR 2026-25361) and the SEC's broker-dealer proposal (FR 2026-25711).
- Added to the context note: the Labor Department's final rule on retirement-plan investment options (FR 2026-25049).
- `npm run check-policy`: all 7 items and all 6 context documents match the Federal Register.
- sec.gov refuses scripts, so the SEC items were checked through the Federal Register, as the page says.

## Rewritten

Every headline, the week's three lines, all "What it means" paragraphs, the six chain texts, the chart answers on Macro and Stablecoins, and the triggers on Overview, Macro and Stablecoins.

## Checks

`npm run verify` with the edition 5 page script as baseline passes: 97 tests, 0 unmatched figures, 0 direction disagreements, neutrality and stale-wording lints clean. Nine dates are not policy items or observation dates in `data.json`:

- 3, 6 and 15 December are daily observation dates. The checker lists only first, last and comparison dates. Premises in the page script test the sentences that use them.
- 29 and 30 September, 30 November, 13 October, 10 November and 23 March belong to the context documents on the Policy page, and `check-policy` covers all but the 23 March interpretation, which is unchanged from edition 5.

## Fresh-context claim review

281 sentences reviewed. Rows marked **Disagrees** were corrected before this note was written.

| # | Page | Sentence (quoted exactly) | Verdict | Resolution |
|---|---|---|---|---|
| 1 | Overview | "On 17 December the SEC proposed how broker-dealers would hold crypto for customers, with comments due 16 February." | **Disagrees**: proposed 8 December, published 17 December | Corrected. Both dates are now stated. |
| 2 | Overview | "Bank reserves are 0.5% higher than four weeks earlier, enough to move dollar liquidity from Neutral to Improving." | **Disagrees**: the weekly change turning positive moved it | Corrected. The sentence now names the second weekly rise, with a premise. |
| 3 | Policy | "Blockchain records of who owns a security get clearer rules." | **Disagrees**: the rule is a proposal | Corrected to "could get". |
| 4 | Overview | "The last edition said we would grow more cautious if prices fell further while swings stayed at least 1.5 times their previous level." | Not checkable from the data | Checked against the edition 5 page script. |
| 5 | Overview | "The flat week noted in the last edition did not last." | Not checkable from the data | Checked against the edition 5 page script. |
| 6 | Stablecoins | "The last edition called a flat week a pause and not yet a floor." | Not checkable from the data | Checked against the edition 5 page script. |
| 7, 8 | Overview, Stablecoins | "the two largest dollar stablecoins"; "the two largest, Tether's USDT and Circle's USDC" | Not checkable from the data | Unchanged from edition 5. |
| 9 to 15 | Policy | The context documents: dates, status and the Labor Department rule's content | Not checkable from the data | Read from the Federal Register record. |
| 16 | Methodology | "A seven-day stale-edition notice distinguishes this research date from a live reading." | Not checkable from the data | Site behaviour, covered by a test. |

The reviewer also listed eight sentences worth tightening. All eight were reworded. The largest: the Stablecoins page called a positive seven-day change the first sign of a floor, but the change had been positive from 10 to 15 December and supply then fell to its lowest level in the year of data. The page now says so.
