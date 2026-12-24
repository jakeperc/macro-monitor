// The narrative under changed signs. Each fixture starts from the frozen edition 5 (its data and its page
// script, tests/editions.cjs) and moves one thing, then renders the pages as a browser would
// (scripts/render-pages.cjs). The last section holds the live pages to the rules every edition must meet.
// A direction word must follow its figure's sign; a sentence that cannot must stop the page, by name.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const M = require('../src/scripts/metrics.js');
const { renderPages, text } = require('../scripts/render-pages.cjs');
const { edition5: frozen, live, renderLive } = require('./editions.cjs');

const { data: edition5, scripts } = frozen;
const render = (data) => renderPages({ scripts, data, now: Date.parse('2026-11-30T12:00:00Z') });
const copy = () => structuredClone(edition5);

// Adds the same amount to each of the last 30 daily log returns, so the 30-day change becomes `target`
// percent while both volatility windows, and so the market-risk state, stay exactly as they were.
// With `days` under 30, only the first `days` of those returns move and the latest week is left as it
// was; the latest 30-day volatility then shifts a little.
function withPriceChange30(data, symbol, target, days = 30) {
  const rows = data.market.assets.find((a) => a.symbol === symbol).observations;
  const base = rows.length - 31;
  const k = Math.log((1 + target / 100) / (rows.at(-1)[1] / rows[base][1])) / days;
  for (let j = 1; j <= 30; j++) rows[base + j][1] *= Math.exp(k * Math.min(j, days));
  return data;
}
// Scales an issuer's supply on and before a date, which moves its change from that date to the latest
// without touching any later day.
function scaleSupplyThrough(data, symbol, date, factor) {
  for (const row of data.stablecoins.assets.find((a) => a.symbol === symbol).observations)
    if (row[0] <= date) row[1] *= factor;
  return data;
}

test('edition 5 renders every page, with its direction words as reviewed', async () => {
  const pages = await render(edition5);
  for (const [name, page] of Object.entries(pages)) assert.equal(page.error, null, name);
  const overview = text(pages.overview.html);
  for (const line of [
    'BTC fell 26.3% in a month.',
    'BTC fell 26.3% in 30 days and ETH 29.5%, and their daily swings widened 1.9× and 2.0×.',
    'USDT and USDC supply fell $9.1bn in 30 days, though the latest week was broadly flat.',
    'Bank reserves fell $16.0bn in the week to 25 Nov but are still higher than four weeks earlier.',
  ])
    assert.ok(overview.includes(line), line);
  assert.ok(text(pages.stablecoins.html).includes('Down over 30 and 90 days, flat over the week.'));
  assert.ok(text(pages.macro.html).includes('Up 0.37 percentage points since 1 Nov 2023'));
});

test('BTC and ETH both up 4% with market risk unchanged: the headlines say rose, never fell', async () => {
  // Spread over all 30 days, the rise would also lift the latest week by 10 to 12%, and the overview
  // would stop on "Prices steadied" (see the size and position tests). The week is left as it was.
  const data = withPriceChange30(withPriceChange30(copy(), 'BTC', 4, 23), 'ETH', 4, 23);
  const m = M.calculate(data);
  assert.equal(m.states.risk, M.calculate(edition5).states.risk, 'the risk state is unchanged');
  assert.equal(m.prices[0].change30.toFixed(1), '4.0');
  const pages = await render(data);
  assert.equal(pages.overview.error, null);
  assert.equal(pages.macro.error, null);
  const overview = text(pages.overview.html),
    macro = text(pages.macro.html);
  assert.ok(overview.includes('BTC rose 4.0% in a month.'));
  assert.ok(overview.includes('ETH rose 4.0% and its swings widened by about as much'));
  assert.ok(overview.includes('BTC rose 4.0% in 30 days and ETH 4.0%, and their daily swings widened'));
  assert.ok(overview.includes('BTC is up 4.0% over the month and ETH 4.0%'));
  assert.ok(overview.includes('Prices rose, and both got jumpier.'));
  assert.ok(overview.includes('crypto prices rose while their swings widened'));
  assert.ok(macro.includes('BTC is up 4.0% over 30 days and ETH 4.0%.'));
  assert.ok(!/BTC fell|BTC is down|Prices fell/.test(overview + macro), 'no typed "fell" survives');
});

test('BTC up while ETH falls: the shared clause gives each its own verb, and "Prices fell" stops the page', async () => {
  const data = withPriceChange30(copy(), 'BTC', 4);
  const pages = await render(data);
  assert.match(pages.overview.error, /Chain link 5: "Prices fell, and both got jumpier\."/);
  assert.match(pages.macro.error, /Macro, market risk heading: "Prices fell, and both got jumpier\."/);
  assert.equal(pages.policy.error, null);
});

test('USDT and USDC with opposite 30-day signs: sentences about both tokens stop their pages', async () => {
  const m5 = M.calculate(edition5);
  const data = scaleSupplyThrough(copy(), 'USDC', M.shift(m5.stableDate, -30), 0.95);
  const m = M.calculate(data);
  const [usdt, usdc] = m.contributions;
  assert.ok(usdt.delta30 < 0 && usdc.delta30 > 0, 'opposite signs');
  assert.equal(m.stable7, m5.stable7, 'the latest week is untouched');
  const pages = await render(data);
  assert.match(pages.overview.error, /Chain link 4: "Supply of both tokens fell over the month\."/);
  assert.match(
    pages.stablecoins.error,
    /Stablecoins, What it means paragraph 1: "Over 30 days it fell at both issuers/
  );
  assert.match(pages.stablecoins.error, /Stablecoins, What would change our view/);
  for (const name of ['macro', 'policy', 'methodology']) assert.equal(pages[name].error, null, name);
});

test('a 90-day stablecoin change that rounds to zero reads as flat, and the page still renders', async () => {
  const m5 = M.calculate(edition5);
  const ninety = M.shift(m5.stableDate, -90);
  const data = copy();
  const factor = m5.supplyNow / M.at(m5.supply, ninety);
  for (const symbol of ['USDT', 'USDC']) scaleSupplyThrough(data, symbol, ninety, factor);
  assert.equal(Math.abs(M.calculate(data).stable90).toFixed(1), '0.0');
  const pages = await render(data);
  assert.equal(pages.stablecoins.error, null);
  const page = text(pages.stablecoins.html);
  assert.ok(page.includes('Down over 30 days, flat over 90 days, flat over the week.'));
  assert.ok(
    page.includes('Supply fell over 30 days and was flat over 90 days, and the latest week was broadly flat.')
  );
  assert.ok(page.includes('Unchanged from 90 days earlier'));
});

test('a real-yield move that rounds to zero reads "Unchanged", not "Up 0.00"', async () => {
  const data = copy();
  const rows = data.series.DFII10.observations.filter((r) => r[1] !== null);
  // The first value moves to the latest, so the latest stays near the top of the range, as the page says.
  // (Moving the latest down to the first puts it 59% up the range, and "near the top" stops the page.)
  rows[0][1] = rows.at(-1)[1];
  const pages = await render(data);
  assert.equal(pages.macro.error, null);
  assert.ok(text(pages.macro.html).includes('Unchanged since 1 Nov 2023'));
});

test('a weekly reserve rise stops every sentence written for a weekly fall, by name', async () => {
  const data = copy();
  const rows = data.series.WRESBAL.observations;
  rows.at(-1)[1] = rows.at(-2)[1] + 5000;
  const pages = await render(data);
  assert.match(pages.overview.error, /Week line 3|Chain link 1/);
  assert.match(pages.overview.error, /What it means, paragraph 4/);
  assert.match(pages.macro.error, /Macro, money heading/);
});

test('every page carries the authorship stamp: not yet approved without a date, the merge date with one', async () => {
  const unapproved = await render(edition5);
  for (const [name, page] of Object.entries(unapproved)) {
    const shown = text(page.html);
    assert.ok(
      shown.includes('Edition 5 · 28 Nov 2026 · Drafted by Claude · not yet approved for publication'),
      name
    );
    // Built from parts, so a repository-wide grep for the retired review wording stays at zero.
    const retired = new RegExp(
      [
        ['by', 'hand'],
        ['reviewed', 'snapshot'],
        ['reviewed', 'edition'],
      ]
        .map((w) => w.join(' '))
        .join('|'),
      'i'
    );
    assert.ok(!retired.test(shown), name);
  }
  // The build writes APPROVED_AT into monitor.js; do the same here without touching dist/.
  const approved = {
    ...scripts,
    monitor: scripts.monitor.replace("'__APPROVED_AT__'", "'2026-12-05'"),
  };
  const pages = await renderPages({ scripts: approved, data: edition5, now: Date.parse('2026-11-30') });
  assert.ok(
    text(pages.policy.html).includes(
      'Drafted by Claude · approved for publication by Jake Percy on 5 Dec 2026'
    )
  );
});

test('the check date reads "Checked", never "Reviewed", in the evidence lines, Methodology and both notices', async () => {
  // Built from parts, so a repository-wide grep for the retired wording stays at zero.
  const retired = new RegExp(
    `${['reviewed', '[0-9]'].join(' ')}|${['narrative', 'reviewed'].join(' ')}`,
    'i'
  );
  const fresh = await render(edition5);
  const policy = text(fresh.policy.html);
  assert.ok(policy.includes('Published 23 Oct 2026 · Takes effect 18 Jan 2027 · Checked 28 Nov 2026.'));
  assert.ok(policy.includes('Issued 1 Oct 2026 · Published 6 Oct 2026 · Checked 28 Nov 2026.'));
  assert.ok(text(fresh.methodology.html).includes('Policy\nChecked 28 Nov 2026\n'));
  // Ten days after the check date the page is a historical edition.
  const later = await renderPages({ scripts, data: edition5, now: Date.parse('2026-12-10T12:00:00Z') });
  assert.ok(
    text(later.overview.html).includes(
      'Historical edition · Checked 28 Nov 2026. This interpretation has not been refreshed.'
    )
  );
  // Observations newer than the check date get the other notice.
  const newer = await render({ ...copy(), reviewedAt: '2026-11-27' });
  assert.ok(
    text(newer.overview.html).includes(
      'Observations through 28 Nov 2026 are newer than the narrative, last checked 27 Nov 2026. Conclusions have not yet been re-read against them.'
    )
  );
  for (const pages of [fresh, later, newer])
    for (const [name, page] of Object.entries(pages)) assert.ok(!retired.test(text(page.html)), name);
});

// ---- Size and position words (ReadingCopy.sizes) -------------------------------------------------------
// Each fixture moves the one figure behind a typed size or position word out of its range, and the page
// that uses the word must stop with that sentence, the rule and the figure named.

// The failing sentences on a page, one per premise.
const failures = (page) => (page.error ? page.error.replace(/^.*?Rewrite: /s, '').split(' | ') : []);
// Scales the latest 30 daily log returns about their mean by k: the latest 30-day volatility is multiplied
// by k, while the 30-day change and the 30 days before stay exactly as they were.
function scaleSwings(data, symbol, k) {
  const rows = data.market.assets.find((a) => a.symbol === symbol).observations;
  const base = rows.length - 31;
  const r = rows.slice(base + 1).map((row, i) => Math.log(row[1] / rows[base + i][1]));
  const mean = r.reduce((s, v) => s + v, 0) / r.length;
  let price = rows[base][1];
  r.forEach((v, i) => {
    price *= Math.exp(mean + k * (v - mean));
    rows[base + 1 + i][1] = price;
  });
  return data;
}
// Sets an asset's ratio of latest to previous 30-day volatility.
const withVolRatio = (data, symbol, ratio) => {
  const p = M.calculate(data).prices.find((x) => x.symbol === symbol);
  return scaleSwings(data, symbol, ratio / (p.currentVol / p.previousVol));
};
// Reorders the latest 30 daily returns: their sum and spread, and so the 30-day change and volatility, stay
// the same, but the latest week gets whichever returns `order` puts last.
function reorderReturns(data, symbol, order) {
  const rows = data.market.assets.find((a) => a.symbol === symbol).observations;
  const base = rows.length - 31;
  const r = order(rows.slice(base + 1).map((row, i) => Math.log(row[1] / rows[base + i][1])));
  let price = rows[base][1];
  r.forEach((v, i) => {
    price *= Math.exp(v);
    rows[base + 1 + i][1] = price;
  });
  return data;
}
// Sets the combined seven-day supply change by scaling both issuers on the day seven days before the latest.
function withStable7(data, target) {
  const m = M.calculate(data);
  const day = M.shift(m.stableDate, -7);
  const factor = (1 + m.stable7 / 100) / (1 + target / 100);
  for (const asset of data.stablecoins.assets)
    for (const row of asset.observations) if (row[0] === day) row[1] *= factor;
  return data;
}
// Sets the latest real yield to a position in the series' range, 0 its low and 1 its high.
function withRealYieldAt(data, position) {
  const rows = data.series.DFII10.observations.filter((r) => r[1] !== null);
  const vals = rows.map((r) => r[1]);
  const [lo, hi] = [Math.min(...vals), Math.max(...vals)];
  rows.at(-1)[1] = lo + position * (hi - lo);
  return data;
}

test('the size and position words fit edition 5, and edition 5 renders exactly as before', async () => {
  const m = M.calculate(edition5);
  const ratios = m.prices.map((p) => p.currentVol / p.previousVol);
  assert.deepEqual(
    ratios.map((r) => r.toFixed(1)),
    ['1.9', '2.0']
  );
  const pages = await render(edition5);
  for (const [name, page] of Object.entries(pages)) assert.equal(page.error, null, name);
  const overview = text(pages.overview.html);
  assert.ok(overview.includes('Its daily swings nearly doubled.'));
  assert.ok(overview.includes('and the decline gave back about 19% of that rise.'));
  const stablecoins = text(pages.stablecoins.html);
  assert.ok(stablecoins.includes('USDT −$7.1bn and USDC −$2.0bn over 30 days.'));
  assert.ok(stablecoins.includes('Over 30 days it fell at both issuers, USDT by $7.1bn and USDC by $2.0bn.'));
  assert.ok(
    stablecoins.includes('In the latest week the two together were broadly flat (USDT −0.5%, USDC +1.0%)')
  );
  assert.ok(text(pages.overview.html).includes('Supply of both tokens fell over the month.'));
});

test('BTC swings at 2.1 times: "nearly doubled" stops the overview, and nothing else does', async () => {
  const data = withVolRatio(copy(), 'BTC', 2.1);
  const m = M.calculate(data);
  assert.equal((m.prices[0].currentVol / m.prices[0].previousVol).toFixed(1), '2.1');
  assert.equal(m.prices[0].change30.toFixed(3), M.calculate(edition5).prices[0].change30.toFixed(3));
  assert.equal(m.states.risk, 'Elevated');
  const pages = await render(data);
  assert.deepEqual(failures(pages.overview), [
    'Overview headline: "Its daily swings nearly doubled." ("nearly doubled" needs the latest 30-day volatility over the 30 days before, as printed (to 0.1), from 1.8 to under 2; BTC is 2.1)',
  ]);
  for (const name of ['macro', 'stablecoins', 'policy', 'methodology'])
    assert.equal(pages[name].error, null, name);
});

test('BTC at 1.8 times and ETH at 2.2: "about as much" stops the overview, and nothing else does', async () => {
  const data = withVolRatio(withVolRatio(copy(), 'BTC', 1.81), 'ETH', 2.19);
  const pages = await render(data);
  const fails = failures(pages.overview);
  assert.equal(fails.length, 1, fails.join('\n'));
  assert.match(
    fails[0],
    /^Overview intro: "ETH \.\.\. and its swings widened by about as much" \("about as much" needs .* of at most 1\.25; ETH against BTC is 1\.5\)$/
  );
  for (const name of ['macro', 'stablecoins', 'policy', 'methodology'])
    assert.equal(pages[name].error, null, name);
});

test('ETH swings at 2.3 times: "about twice" and "close to double" stop their pages', async () => {
  const data = withVolRatio(copy(), 'ETH', 2.31);
  const pages = await render(data);
  assert.ok(
    failures(pages.overview).some((f) =>
      /^What it means, paragraph 1: .*\("about twice" needs .* from 1\.8 to 2\.2; ETH is 2\.31\)$/.test(f)
    ),
    pages.overview.error
  );
  assert.deepEqual(failures(pages.methodology), [
    'Methodology, How the three weekly changes are chosen: "...with both assets’ volatility close to double" ("close to double" needs the latest 30-day volatility over the 30 days before, as printed (to 0.1), from 1.8 to 2.2; ETH is 2.31)',
  ]);
});

test('a seven-day BTC move above 5%: "Prices steadied" stops the overview', async () => {
  const data = reorderReturns(copy(), 'BTC', (r) => [...r].sort((a, b) => a - b));
  const m = M.calculate(data);
  assert.ok(m.prices[0].change7 > 5, String(m.prices[0].change7));
  assert.equal(m.prices[0].change30.toFixed(3), M.calculate(edition5).prices[0].change30.toFixed(3));
  const pages = await render(data);
  assert.ok(
    failures(pages.overview).some((f) =>
      /^What it means, paragraph 2: "Prices steadied in the past week" \("steadied" needs .* of at most 5; BTC is /.test(
        f
      )
    ),
    pages.overview.error
  );
});

test('a last week with BTC swings wider than the month: "One calmer week" stops the overview', async () => {
  // The seven returns farthest from the month's mean go last.
  const data = reorderReturns(copy(), 'BTC', (r) => {
    const mean = r.reduce((s, v) => s + v, 0) / r.length;
    const wide = [...r].sort((a, b) => Math.abs(b - mean) - Math.abs(a - mean)).slice(0, 7);
    const rest = r.filter((v) => !wide.includes(v));
    return [...rest, ...wide];
  });
  const pages = await render(data);
  assert.ok(
    failures(pages.overview).some((f) =>
      /^What it means, paragraph 2: "One calmer week does not reset a 30-day volatility window" \("calmer" needs .* under 1; BTC is /.test(
        f
      )
    ),
    pages.overview.error
  );
});

test('a seven-day supply fall of 1%: "the decline has slowed" stops the overview', async () => {
  const data = withStable7(copy(), -1);
  assert.equal(M.calculate(data).stable7.toFixed(2), '-1.00');
  const pages = await render(data);
  assert.ok(
    failures(pages.overview).some((f) =>
      /^What it means, paragraph 3: "\.\.\.so the decline has slowed but not reversed\." \("slowed" needs .* under 1; USDT \+ USDC is 1\.18/.test(
        f
      )
    ),
    pages.overview.error
  );
});

test('a seven-day supply change of +0.05%: still "broadly flat", but "not reversed" stops the overview', async () => {
  const data = withStable7(copy(), 0.05);
  const pages = await render(data);
  const fails = failures(pages.overview);
  assert.deepEqual(fails, [
    'What it means, paragraph 3: "...so the decline has slowed but not reversed." (needs a seven-day change, to 0.01%, that is not positive)',
  ]);
});

test('a weekly reserve fall that gives back 40% of the rise: "about a fifth" stops the Macro page alone', async () => {
  const data = copy();
  const rows = data.series.WRESBAL.observations;
  const [fourWeeksAgo, , , weekAgo] = rows.slice(-5).map((r) => r[1]);
  rows.at(-1)[1] = weekAgo - 0.4 * (weekAgo - fourWeeksAgo);
  const pages = await render(data);
  assert.deepEqual(failures(pages.macro), [
    'Macro, bank reserves chart: "The drop gave back about a fifth of the three-week rise" ("about a fifth" needs the share of the three-week rise in reserves that the latest week gave back, % (whole), from 17 to 23; reserves is 40)',
  ]);
  assert.equal(pages.overview.error, null);
  assert.ok(text(pages.overview.html).includes('the decline gave back about 40% of that rise.'));
});

test('a 65/35 split of the 30-day decline: the Stablecoins page states both changes and renders', async () => {
  const m5 = M.calculate(edition5);
  const [usdt, usdc] = m5.contributions;
  const before = usdc.value - usdc.delta30;
  const wanted = usdc.value + (Math.abs(usdt.delta30) * 35) / 65;
  const data = scaleSupplyThrough(copy(), 'USDC', M.shift(m5.stableDate, -30), wanted / before);
  const m = M.calculate(data);
  assert.equal(m.stable7, m5.stable7, 'the latest week is untouched');
  assert.equal(m.states.stablecoin, 'Contracting');
  // The callout states each token's change, never one token's share of the total.
  assert.match(
    require('../src/scripts/reading-copy.js').contributionHeadline(m.contributions, String),
    /^USDT -\d\S* and USDC -\d\S* over 30 days\.$/
  );
  const pages = await render(data);
  for (const [name, page] of Object.entries(pages)) assert.equal(page.error, null, name);
  assert.doesNotMatch(text(pages.stablecoins.html), /came from|accounts for|four-fifths/);
});

test('a real yield three-quarters up its range: "near the top" stops its sentences, "high" still holds', async () => {
  const pages = await render(withRealYieldAt(copy(), 0.75));
  assert.deepEqual(failures(pages.overview), [
    'Chain link 3: "The 10-year real yield ... is near the top of its three-year range." ("near the top of its range" needs where the latest value sits in the series\' range, from its low (0) to its high (1), of at least 0.8; the real yield is 0.75)',
  ]);
  const macro = failures(pages.macro);
  assert.equal(macro.length, 1, macro.join('\n'));
  assert.match(
    macro[0],
    /^Macro, real-yield chart and What it means paragraph 2: .*the real yield is 0\.75\)$/
  );
});

test('a real yield mid-range: "safe yields are high" stops the Macro page', async () => {
  const pages = await render(withRealYieldAt(copy(), 0.5));
  assert.ok(
    failures(pages.macro).includes(
      'Macro, price-of-risk heading: "Credit is easy but tightening, and safe yields are high." ("high" needs where the latest value sits in the series\' range, from its low (0) to its high (1), of at least 0.667; the real yield is 0.5)'
    ),
    pages.macro.error
  );
});

test('a real-yield series of two years: "three-year range" stops its sentences', async () => {
  const data = copy();
  const rows = data.series.DFII10.observations;
  const from = M.shift(rows.at(-1)[0], -730);
  data.series.DFII10.observations = rows.filter((r) => r[0] >= from);
  const pages = await render(data);
  for (const name of ['overview', 'macro'])
    assert.ok(
      failures(pages[name]).some((f) =>
        /\("three-year" needs .* of exactly 3; the real-yield series is 1\.99[0-9]?\)/.test(f)
      ),
      pages[name].error
    );
});

test('a comment period still open: "Three of the four" stops the overview and the Policy page', async () => {
  const data = copy();
  data.policy.find((p) => p.commentDeadline === '2026-10-20').commentDeadline = '2026-12-20';
  const pages = await render(data);
  assert.deepEqual(failures(pages.overview), [
    'What it means, paragraph 5: "Three of the four SEC and Treasury proposals have closed for comment" (needs four proposals, three of them closed; 2 of 4 closed)',
  ]);
  assert.deepEqual(failures(pages.policy), [
    'Policy, What it means paragraph 2: "Three of the four comment periods closed ... and the custody one closes" (needs four proposals, three of them closed; 2 of 4 closed)',
  ]);
});

// ---- The live edition ----------------------------------------------------------------------------------
// Rules only. Figures and sentences are the claim checker's job (npm run check-claims).

test('live: every page renders and carries its edition, check date and authorship stamp', async (t) => {
  const pages = await renderLive(t);
  if (!pages) return;
  const day = new Date(live.data.reviewedAt + 'T12:00:00Z').toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  for (const [name, page] of Object.entries(pages)) {
    assert.equal(page.error, null, name);
    const shown = text(page.html).replace(/\n/g, ' ');
    assert.ok(shown.includes(`Edition ${live.data.edition}`), `${name} names its edition`);
    assert.ok(shown.includes(day), `${name} shows the check date ${day}`);
    assert.ok(shown.includes('Drafted by Claude · not yet approved for publication'), name);
  }
});

test('live: no page claims a review without naming a reviewer, and an old edition says so', async (t) => {
  const retired = new RegExp(`${['reviewed', '[0-9]'].join(' ')}|${['by', 'hand'].join(' ')}`, 'i');
  const pages = await renderLive(t);
  if (!pages) return;
  for (const [name, page] of Object.entries(pages)) {
    assert.ok(!retired.test(text(page.html)), name);
    assert.ok(!/Historical edition/.test(page.html), `${name} is current on its check date`);
  }
  const later = await renderLive(t, { now: Date.parse(live.data.reviewedAt) + 10 * 86400000 });
  for (const [name, page] of Object.entries(later)) assert.match(page.html, /Historical edition/, name);
});
