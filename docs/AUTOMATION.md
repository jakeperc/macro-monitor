# Automation: weekly editions

A weekly routine drafts each edition on a branch. The owner reviews it and merges it, and the merge deploys it. There is no auto-merge: nothing is published without that merge.

## The routine

It runs once a week, keeps one edition branch open at a time, and never merges.

1. `npm run fetch` retrieves fresh observations. If a source fails or changes format, the routine stops and reports it; it never fills a gap.
2. It compares the new data with the published edition on `origin/main` and lists every state change and every sign change of a figure the prose uses.
3. It rewrites the narrative in `src/scripts/monitor.js` where the evidence moved, and updates the policy items after `npm run check-policy`.
4. It archives the previous `src/data.json` to `archive/editions/`, sets `edition`, `reviewedAt` and the `audit.changes` lines, runs `npm run og` and bumps `assetVersion`.
5. It runs `npm run verify -- --baseline <origin/main's monitor.js>`. Verify includes the claim checker (`npm run check-claims`, `scripts/check-claims.cjs`), which reads the five rendered pages, matches every figure to the calculation or `data.json` at the precision printed and every direction word to its figure's sign, and fails on a figure that matches nothing or a direction that disagrees. The routine then gives `outputs/claim-check/` and `src/data.json`, and nothing else, to a fresh-context agent with `docs/CLAIM-CHECK.md`, and records the agent's disagreements table in `last-run.md`.
6. It pushes an `edition/N` branch, or updates the open one, with a note of what changed, what was rewritten and what could not be checked, including the claim-check table. The note is `last-run.md` at the repository root, committed on the edition branch, so it is in the diff the owner reads before merging. The build never copies it into `dist/`, so it is not deployed. It is public: no local paths or private details. Before every push of the edition branch, after `last-run.md` is written, the routine runs `npm run lint-neutral` (`scripts/lint-neutral.cjs`), which reads the rendered pages, `llms.txt`, `src/data.json` and `last-run.md`. A comparison or attribution word in a sentence that names an issuer or its token fails it. On a failure the routine rewords the sentence and runs it again; it does not push until the lint passes. Verify also runs it, before the stale-wording lint.

## Review and publication

- The owner opens a pull request from the branch, reads the edition and the note, and merges it.
- CI fails a pull request from an `edition/*` branch that touches anything except `src/data.json`, `src/scripts/monitor.js`, `archive/editions/*.json`, `src/og-image.png`, `src/og-image.json`, `src/llms.txt.tpl`, `last-run.md`, and `site.config.json` (its `assetVersion` only).
- The merge deploys the site and stamps its date as the approval date (`docs/DEPLOYMENT.md`).
- A daily check (`.github/workflows/freshness.yml`) fails when the live site's edition is more than nine days old.

## Guardrails

- Do not change the directional bands in `metrics.js` or on the Methodology page. They are editorial conventions, not tuning parameters.
- Do not touch `src/vendor/`, the ribbon, the chart module, the fonts or the stylesheet.
- Never estimate a missing value.
- If verify names a sentence that no longer fits the data, rewrite the sentence and its premise together; never loosen a premise just to pass. The ranges for size and position words are in `src/scripts/reading-copy.js`, which an edition branch may not change.
- If the build warns that `src/llms.txt.tpl` quotes a sentence no longer on the page, update the template in the same branch.
- Describe each token's own supply change; never which issuer drove a change or one token's share of it. The neutrality lint's word list and allow-list are in `scripts/lint-neutral.cjs`, which an edition branch may not change.
