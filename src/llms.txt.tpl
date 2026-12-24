# Digital Asset Macro & Policy Monitor

> Four directional signals and three prioritized changes describing the macro and policy environment for digital assets, with dated evidence and explicit limits. There is no composite score, allocation advice or claimed predictive model, and nothing on it is investment, legal or tax advice.

**What it shows.** A research monitor on the backdrop for digital assets, drafted by Claude and approved for publication by Jake Percy. It reads four signals ({{signals}}) against a chain of six links from Washington to a crypto portfolio: "Fed and Treasury" -> "Dollar liquidity" -> "Financial conditions" -> "Stablecoin capital" -> "Crypto markets" -> "Portfolio risk". It also ranks three items under "What changed this week".

**How to read it.** {{howToRead}} Three signals are computed from dated observations by fixed rules; the fourth is an editorial judgment with its confidence stated. The overview's "Measured readings" tally counts only those three. Rules are quoted from the page; states are listed as state -> answer, direction.

**Dollar liquidity.** Asks "Is money getting easier?" from bank reserves at the Fed (series WRESBAL). "Both weekly and four-week changes in weekly-average Fed reserves must be positive for Improving, negative for Restrictive; mixed signs mean Neutral. Treasury cash describes the same funding system and is not an independent amount to add to reserves." {{dollarStates}}

**Stablecoin capital.** Asks "Are dollars moving onchain?" from USDT + USDC supply. "USDT + USDC circulating units at $1 face value, with exact daily comparisons. Above +0.5% over 30 days is Expanding, below -0.5% Contracting, otherwise Stable. Missing dates withhold results. Peg or redemption stress can invalidate the face-value interpretation." {{stablecoinStates}}

**Market risk.** Asks "Are markets calm?" from BTC and ETH daily prices. "Compute sample standard deviation of 30 daily log returns, annualized by sqrt(365). Compare with the preceding non-overlapping 30-return window. Both assets >=1.5x means Elevated; both <=0.75x Easing; otherwise Mixed. Bands are editorial, not optimized." {{riskStates}}

**U.S. rulebook.** Asks "Are the rules getting clearer?" from U.S. rules and proposals. "Improving means selected developments specify obligations and market-access routes; Unchanged means none moved them; Deteriorating means access narrowed or uncertainty rose. This is an editorial judgment with its confidence stated, not an exhaustive legal opinion." {{policyStates}}

**Do not conclude.** The page says the chain "maps possible routes, not proof that money takes them." Among its own limits: "Liquidity can support risk-taking without causing a price increase. Bank reserves and the two-token stablecoin proxy each cover only part of the funding system. Price volatility does not measure leverage, executable depth or counterparty risk." The stablecoin scope is "Core settlement dollars, not total stablecoin liquidity", and "Issuance may serve payments, savings, collateral or trading. Supply counts tokens; it does not assess issuers' reserves or redemption terms, or show cash entering risk assets." Confidence "is not the probability of a price increase."

**Data and freshness.** Not a live feed: "Published in dated editions; the page does not change between them. A seven-day stale-edition notice distinguishes this research date from a live reading." data.json, the only data endpoint, holds every observation, the policy items and the policy reading, but not the three computed states, which the page script computes. Each page's HTML carries its full text and evidence tables, so no script is needed to read it. The stale-edition notice does need scripts: compare the checked date with today's.

**Linking.** Each page is a real path. A section id can be added to it, for example macro/#money.

{{current}}

**Publisher.** Jake Percy. The page's footer: "Published for information and discussion only. Nothing on this site is investment, legal or tax advice, and no position, allocation or trade is recommended. Observations come from the cited public sources and can be revised; interpretations are the author's own." Its tagline: "Independent analysis. Sources before conviction."

## Pages

- [Overview]({{site}}): the four questions, the weekly changes and the six-link chain (#chain)
- [Macro]({{site}}macro/): #money (reserves and Treasury cash; charts #reserves, #treasury), #price-of-risk (financial conditions and real yield, "Watched, no reading"), #market-risk (BTC and ETH volatility)
- [Stablecoins]({{site}}stablecoins/): USDT + USDC supply and each token's 30-day change (#onchain)
- [Policy]({{site}}policy/): U.S. proposals and final rules, who each affects, key dates (#proposals)
- [Methodology]({{site}}methodology/): how each reading is formed (#gauges), source freshness, glossary (#glossary), limits

## Data

- [data.json]({{site}}data.json): {{schema}}. {{sources}} Observations are [date, value] pairs, and a missing source value is null, never an estimate. Each source ends on its own date; the policy items and the policy reading are as of the date the edition was checked.

## Methodology

- [How the four readings work]({{site}}methodology/#gauges): the rules table, with every state's answer and direction

## Related

- [Digital Asset Macro & Policy Monitor]({{site}}): the dashboard
- [Jake Percy]({{hub}}): the author and his other dashboards

## Optional

- [metrics.js]({{site}}metrics.js): the calculation module: validation and the three computed states
