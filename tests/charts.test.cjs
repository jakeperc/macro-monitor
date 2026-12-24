// The chart module, src/scripts/charts.js: axes on round numbers, dates to scale, gaps left as gaps, and
// strips that never place a value anywhere but where it is.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/scripts/charts.js');

const day = (n) => new Date(Date.UTC(2026, 0, 1 + n)).toISOString().slice(0, 10);
const daily = (count, value = (i) => i) => Array.from({ length: count }, (_, i) => [day(i), value(i)]);
const points = (svg) =>
  [...svg.matchAll(/<path class="line" d="M([^"]+)"/g)].map((m) => m[1].split('L').length);

test('axis values are round, evenly spaced and inside the range', () => {
  for (const [lo, hi] of [
    [2.83, 3.66],
    [-0.62, 0.11],
    [238.2e9, 268.4e9],
    [0, 7],
  ]) {
    const { values, digits } = C.ticks(lo, hi);
    assert.ok(values.length >= 2 && values.length <= 6, `${lo} to ${hi}: ${values}`);
    const step = values[1] - values[0];
    const lead = Number((step / 10 ** Math.floor(Math.log10(step) + 1e-9)).toPrecision(4));
    assert.ok([1, 2, 2.5, 5].includes(lead), `steps of ${step} are round`);
    values.forEach((v, i) => {
      assert.ok(v >= lo - 1e-9 && v <= hi + step * 1e-6, `${v} is inside ${lo} to ${hi}`);
      if (i) assert.ok(Math.abs(v - values[i - 1] - step) < step * 1e-6, 'even steps');
      // The label must be the gridline's own value, not a rounded neighbor of it.
      assert.ok(Math.abs(Number(v.toFixed(digits)) - v) < step * 1e-6, `${v} prints exactly at ${digits}`);
    });
  }
  assert.deepEqual(C.ticks(5, 5).values, [5], 'a flat series has one value, not an endless loop');
});

test('date labels are real month starts, and each year is named where it begins', () => {
  const labels = C.timeTicks('2023-12-20', '2026-12-16', 6);
  assert.deepEqual(
    labels.map((d) => d.label),
    ['2024', '2025', '2026']
      .flatMap((y) => [y, 'July'])
      .slice(0, labels.length)
      .map((l) => l.replace('July', 'Jul'))
  );
  for (const { t } of labels) assert.equal(new Date(t).getUTCDate(), 1);
  assert.match(C.timeTicks('2026-09-16', '2026-12-16', 6)[0].label, /^Oct 2026$/);
  for (const { t } of C.timeTicks('2026-11-23', '2026-12-23', 6)) assert.equal(new Date(t).getUTCDay(), 1);
});

test('a missing observation breaks the line instead of being bridged', () => {
  C.reset();
  const rows = daily(20, (i) => (i === 8 ? null : 100 + i));
  const svg = C.plot(rows, { label: 'Test series' });
  assert.deepEqual(points(svg), [8, 11]);
  assert.match(svg, /19 observations/);
});

test('each chart says what it holds and can be stepped through without a pointer', () => {
  C.reset();
  const html = C.plot(
    daily(40, (i) => 2 + i / 100),
    { label: 'Reserves', prefix: '$', precision: 2 }
  );
  assert.match(html, /role="img" aria-label="Reserves\. 40 observations, 1 Jan 2026 to 9 Feb 2026\./);
  assert.match(html, /<input class="scrub" type="range" min="0" max="39" value="39"/);
  assert.match(html, /aria-valuetext="9 Feb 2026: \$2\.39"/);
});

test('a window is offered only when it is shorter than the series and holds enough of it', () => {
  const days = (html) => [...html.matchAll(/data-days="(\d+)"/g)].map((m) => Number(m[1]));
  const weekly = Array.from({ length: 157 }, (_, i) => [day(i * 7), i]);
  assert.deepEqual(days(C.ranges([weekly], 'Range')), [92, 366, 0], 'no one-month view of a weekly series');
  assert.deepEqual(days(C.ranges([daily(365)], 'Range')), [31, 92, 0]);
  assert.equal(C.ranges([daily(30)], 'Range'), '', 'nothing to choose between');
});

test('a strip puts each value at its place against the rule', () => {
  const html = C.strip({
    lo: -2,
    hi: 2,
    zones: [
      { to: -0.5, name: 'Contracting', tone: 'headwind' },
      { to: 0.5, name: 'Stable', tone: 'neutral' },
      { name: 'Expanding', tone: 'tailwind' },
    ],
    marks: [{ name: '30 days', value: -1, text: '−1.0%' }],
  });
  assert.match(html, /<b style="left:25\.0%">/);
  assert.match(html, /zone headwind" style="left:0\.0%;width:37\.5%/);
  assert.match(html, /zone neutral" style="left:37\.5%;width:25\.0%/);
  assert.match(html, /zone tailwind" style="left:62\.5%;width:37\.5%/);
  assert.match(html, /<strong>−1\.0%<\/strong>/);
});
