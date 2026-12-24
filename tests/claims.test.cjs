// The claim checker (scripts/check-claims.cjs) on the frozen edition 5 (tests/editions.cjs), rendered as a
// browser would: every figure must match the calculation, and a tampered figure, a flipped direction word or
// data that moved under unchanged text must be reported.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const M = require('../src/scripts/metrics.js');
const { renderPages } = require('../scripts/render-pages.cjs');
const { checkClaims, toMarkdown, tokens } = require('../scripts/check-claims.cjs');
const { data: edition5, scripts } = require('./editions.cjs').edition5;

const pagesOf = () => renderPages({ scripts, data: edition5, now: Date.parse('2026-11-30T12:00:00Z') });
const check = (pages, data = edition5) => checkClaims({ pages, data, M });
// Replaces text in one page's HTML, exactly once.
function tamper(pages, page, from, to) {
  const html = pages[page].html;
  assert.equal(html.split(from).length, 2, `"${from}" appears once on ${page}`);
  pages[page] = { html: html.replace(from, () => to), error: null };
  return pages;
}

test('edition 5: every figure matches, every direction word agrees, and nine policy dates are outside the data', async () => {
  const r = check(await pagesOf());
  assert.equal(r.ok, true);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.unmatched, []);
  assert.deepEqual(r.direction, []);
  assert.ok(r.counts.matched > 250, String(r.counts.matched));
  assert.ok(r.counts.directionChecked >= 25, String(r.counts.directionChecked));
  // The Policy page's note on other open documents and its legal baseline cite Federal Register dates that
  // are not policy items in data.json. They are warnings for the agent, not errors.
  assert.deepEqual(
    r.dates.map((d) => d.date),
    [
      '2026-09-29',
      '2026-11-30',
      '2026-09-30',
      '2026-11-30',
      '2026-10-13',
      '2026-12-14',
      '2026-11-10',
      '2026-12-10',
      '2026-03-23',
    ]
  );
  assert.ok(r.dates.every((d) => d.page === 'policy'));
  const find = (figure, sentence) =>
    r.matched.find((x) => x.figure === figure && x.sentence.includes(sentence));
  const reserves = find('$16.0bn', 'Bank reserves fell $16.0bn in the week');
  assert.deepEqual(reserves.keys, ['m.reserveWeek (WRESBAL, one week)']);
  assert.equal(reserves.direction, 'fell');
  assert.equal(find('1.9×', 'their daily swings widened').direction, 'widened');
  assert.match(find('19%', 'gave back about 19%').keys[0], /^share of the three-week reserve rise/);
  assert.deepEqual(find('328', 'about 328 comments').keys, ['policy[0].facts']);
  assert.ok(r.judgments.some((j) => j.sentence === 'The backdrop got worse.'));
});

test('a tampered figure in a sentence is reported as unmatched, with its sentence', async () => {
  const pages = tamper(
    await pagesOf(),
    'overview',
    'supply fell $9.1bn in 30 days',
    'supply fell $9.4bn in 30 days'
  );
  const r = check(pages);
  assert.equal(r.ok, false);
  assert.deepEqual(
    r.unmatched.map((u) => [u.page, u.figure]),
    [['overview', '$9.4bn']]
  );
  assert.match(r.unmatched[0].sentence, /USDT and USDC supply fell \$9\.4bn in 30 days/);
  assert.match(toMarkdown(r), /^FAIL\./m);
  assert.match(toMarkdown(r), /\| overview \| \$9\.4bn \| .*USDT and USDC supply fell \$9\.4bn/);
});

test('a direction word that contradicts its figure is reported', async () => {
  const pages = tamper(
    await pagesOf(),
    'overview',
    'BTC fell 26.3% in a month.',
    'BTC rose 26.3% in a month.'
  );
  const r = check(pages);
  assert.equal(r.ok, false);
  assert.deepEqual(r.unmatched, []);
  assert.deepEqual(
    r.direction.map((d) => [d.page, d.word, d.figure]),
    [['overview', 'rose', '26.3%']]
  );
  assert.match(r.direction[0].keys[0], /^m\.prices\[0\] \(BTC\)\.change30 = -26\.33/);
});

test('a rule band is not read as a change: "fell more than 0.5%" passes when another change is +0.5%, "fell 0.5%" does not', async () => {
  // Reserves up 0.5% over four weeks: the band's own figure, with the opposite sign to the sentence's verb.
  // Edition 5's one-week reserve change and USDT's 7-day change both print as −0.5%, so they are moved
  // away from it: +0.5% has to be the only change that figure can mean.
  const data = structuredClone(edition5);
  const rows = data.series.WRESBAL.observations;
  rows.at(-1)[1] = rows.at(-5)[1] * 1.005;
  rows.at(-2)[1] = rows.at(-5)[1] * 1.004;
  const usdt = data.stablecoins.assets[0].observations;
  usdt.at(-8)[1] = usdt.at(-1)[1];
  assert.equal(M.calculate(data).reserve4w.toFixed(1), '0.5');
  const say = (sentence) =>
    check({ overview: { html: `<p>${sentence}</p>`, error: null } }, data).direction.map((d) => d.word);
  assert.deepEqual(say('USDT and USDC supply fell more than 0.5% over 30 days.'), []);
  assert.deepEqual(say('Reserves fell 0.5% over four weeks.'), ['fell']);
});

test('pages left unchanged while the data moved: the figures that moved are unmatched', async () => {
  const moved = structuredClone(edition5);
  moved.series.WRESBAL.observations.at(-1)[1] -= 2000; // a further $2.0bn fall in the latest week
  const r = check(await pagesOf(), moved);
  const figures = new Set(r.unmatched.map((u) => u.figure));
  for (const figure of ['$16.0bn', '$2.964tn']) assert.ok(figures.has(figure), figure);
});

test('a page that did not render is an error', () => {
  const r = check({ overview: { html: null, error: 'Narrative sentences no longer fit the data.' } });
  assert.equal(r.ok, false);
  assert.deepEqual(r.errors, [{ page: 'overview', error: 'Narrative sentences no longer fit the data.' }]);
});

test('figures are read as the page prints them: sign, unit, precision, dates and labels', () => {
  const read = tokens(
    'Reserves fell −$16.0bn (−0.5%) in the week to 25 Nov, swings widened 1.9×, see the H.4.1 release, step 01, from November 2023 to 18 January 2027 and March 23, 2026; index -0.444, up 0.37 percentage points, $59,871.67.',
    '2026-11-28'
  ).map((t) => [t.type, t.raw.trim(), t.kind || t.date || t.month || t.key, t.value, t.decimals, t.sign]);
  assert.deepEqual(read, [
    ['figure', '−$16.0bn', 'usd', 16, 1, -1],
    ['figure', '−0.5%', 'pct', 0.5, 1, -1],
    ['date', '25 Nov', '2026-11-25', undefined, undefined, undefined],
    ['figure', '1.9×', 'ratio', 1.9, 1, 0],
    ['label', 'H.4.1', 'name of the Fed release', undefined, undefined, undefined],
    ['label', '01', 'step number', undefined, undefined, undefined],
    ['month', 'November 2023', '2023-11', undefined, undefined, undefined],
    ['date', '18 January 2027', '2027-01-18', undefined, undefined, undefined],
    ['date', 'March 23, 2026', '2026-03-23', undefined, undefined, undefined],
    ['figure', '-0.444', 'num', 0.444, 3, -1],
    ['figure', '0.37 percentage points', 'pp', 0.37, 2, 0],
    ['figure', '$59,871.67', 'usd', 59871.67, 2, 0],
  ]);
});
