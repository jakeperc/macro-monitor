const { test } = require('node:test');
const assert = require('node:assert/strict');
const F = require('../scripts/fetch-data.cjs');

test('FRED CSV rows parse with "." preserved as a null gap', () => {
  const rows = F.parseFredCsv('observation_date,DFII10\n2026-09-04,2.43\n2026-09-07,.\n2026-09-08,2.43\n');
  assert.deepEqual(rows, [
    ['2026-09-04', 2.43],
    ['2026-09-07', null],
    ['2026-09-08', 2.43],
  ]);
  assert.throws(() => F.parseFredCsv('date,value\n2026-09-04,1'), /Unexpected FRED CSV header/);
});

test('FRED release date is read from the series page', () => {
  const html =
    '<p class="mb-0">Updated: <span title="Sep 10, 2026 3:32 PM CDT"><span class="series-meta-updated-date">Sep 10, 2026</span></span></p>';
  assert.equal(F.parseFredUpdated(html), '2026-09-10');
  assert.equal(F.parseFredUpdated('<p>no date here</p>'), null);
});

test('daily price points keep midnight observations only and respect the cutoff', () => {
  const day = 86400000;
  const t = Date.parse('2026-09-12T00:00:00Z');
  const pairs = [
    [t, 100],
    [t + day, 101],
    [t + 2 * day, 102],
    [t + 2 * day + 3600000, 103],
  ];
  assert.deepEqual(F.dailyPoints(pairs, '2026-09-14'), [
    ['2026-09-12', 100],
    ['2026-09-13', 101],
    ['2026-09-14', 102],
  ]);
  assert.deepEqual(F.dailyPoints(pairs, '2026-09-13'), [
    ['2026-09-12', 100],
    ['2026-09-13', 101],
  ]);
  assert.throws(
    () =>
      F.checkDaily(
        [
          ['2026-09-12', 1],
          ['2026-09-14', 2],
        ],
        'BTC'
      ),
    /gap between/
  );
});

test('editorial sections are carried over unchanged and a missing one stops the fetch', () => {
  const previous = {
    series: {},
    policy: [{ id: 'x' }],
    policyEnvironment: { state: 'Improving' },
    audit: { changes: [] },
  };
  const carried = F.carryEditorial(previous);
  assert.deepEqual(Object.keys(carried), ['policy', 'policyEnvironment', 'audit']);
  assert.equal(carried.policyEnvironment, previous.policyEnvironment);
  const { policyEnvironment, ...older } = previous;
  assert.throws(() => F.carryEditorial(older), /no "policyEnvironment" section/);
  const edition = require('../src/data.json');
  assert.doesNotThrow(() => F.carryEditorial(edition));
});

test('serialized editions keep one observation per line', () => {
  const text = F.serialize({
    series: {
      X: {
        observations: [
          ['2026-09-13', 1.5],
          ['2026-09-14', null],
        ],
      },
    },
  });
  assert.ok(text.includes('["2026-09-13", 1.5]'));
  assert.ok(text.includes('["2026-09-14", null]'));
  assert.deepEqual(JSON.parse(text).series.X.observations, [
    ['2026-09-13', 1.5],
    ['2026-09-14', null],
  ]);
});
