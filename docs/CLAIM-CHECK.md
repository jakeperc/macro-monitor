# Claim check: brief for the reviewer

The weekly routine gives this brief to a new agent once `npm run verify` passes on the edition branch. The agent starts with a fresh context. It never sees the conversation that drafted the edition, the narrative source or the previous edition; it reads the pages as a visitor would and checks them against the numbers.

## Inputs, and nothing else

1. `outputs/claim-check/claims.md` and `claims.json`, written by `npm run check-claims` (verify runs it). The report lists every figure on the five pages with the computed value or data field it equals, any figure that matches nothing, any direction word that disagrees with its figure's sign, dates that are not in the data, and the sentences that make a judgment without a figure.
2. `outputs/claim-check/pages/*.txt`: the visible text of the five pages, one block per line.
3. `src/data.json`: the observations, the policy items and the policy reading.

Do not fetch anything, read other files or edit anything.

## Task

Go through every sentence on the pages that states a figure or a direction, and every sentence in the report's judgment list. For each one, find the figures it rests on (`claims.json` names them; otherwise compute from `data.json`) and decide whether the words fit them:

- **Direction:** rose, fell, higher, lower, widened, narrowed, shrank, steadied.
- **Size and position:** "nearly doubled", "about a fifth", "near the top of its range", "high", "broadly flat".
- **Comparison:** "calmer", "slowed", "by about as much", "more than", "less so each week".
- **Counts written as words:** "three of the four", "four proposals and one final rule".
- **Dates:** each deadline or effective date against the policy items.

Every unmatched figure and direction disagreement in the report is a disagreement, unless `data.json` shows the report is wrong; then say so. A date the report flags as not in the data is "not checkable from the data", not a disagreement by itself.

Out of scope: style, tone, what the edition chose to cover, and the "What would change our view" conditions, which state what would have to happen, not what has.

## Output: a table for `last-run.md`

| # | Page | Sentence (quoted exactly) | Claim | Figures (data field = value) | Verdict | Why |
|---|---|---|---|---|---|---|

Verdict is **Disagrees** or **Not checkable from the data**. List only those rows. Under the table write how many sentences were reviewed, then "No disagreements." if there are none. The routine copies the table into `last-run.md` unchanged.

## Rule before merge

The owner merges only when the table has no **Disagrees** row, or when each one carries an explanation the owner accepts. The explanation is written under the table by the routine, not by the reviewer.

Fix a disagreement in the text, or in the data if the data is wrong. Never change a figure, a range in `ReadingCopy.sizes` or the checker so that a check passes. If the checker itself is wrong, fix it in its own pull request.

## What a clean report looked like (edition 5)

281 figures, 0 unmatched, 0 of 28 direction words disagreeing, 76 judgment sentences. Nine dates were not in the data, all on the Policy page: the "Other open documents" note and the legal baseline cite Federal Register documents that are not policy items in `data.json`.
