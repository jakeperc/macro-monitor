const { test } = require('node:test');
const assert = require('node:assert/strict');
const M = require('../src/scripts/metrics.js');
// Two data sets, kept apart on purpose:
// - the edition 5 fixture is frozen, so its figures can be pinned exactly;
// - the live src/data.json changes with every fetch, so tests on it check only rules and identities.
// A fresh `npm run fetch` must leave every test here passing without edits.
const edition5 = require('./fixtures/edition-5.json');
const live = require('../src/data.json');
const DATASETS = [
  ['edition 5 fixture', edition5],
  ['live data.json', live],
];
const clone = (data) => structuredClone(data);
const close = (actual, expected, tolerance = 1e-8) =>
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} != ${expected}`);

// ---- edition 5: pinned figures (frozen fixture) ---------------------------------------------

test('edition 5 fixture reconciles funding and matched supply changes', () => {
  const m = M.calculate(edition5);
  assert.equal(m.reserveWeek, -15989);
  assert.equal(m.tgaWeek, -14575);
  close(m.supplyNow, 243253178143.37, 1); // DefiLlama's day-of value settles to whole units after retrieval
  close(m.stable30, -3.62379543, 1e-7);
  close(
    m.contributions.reduce((n, a) => n + a.delta30, 0),
    m.supplyNow - M.at(m.supply, '2026-10-29'),
    0.001
  );
  assert.equal(m.dollarState, 'Neutral');
  assert.equal(m.stableState, 'Contracting');
  assert.equal(m.risk, 'Elevated');
  assert.equal(m.policyEnvironment.state, 'Improving');
});

test('edition 5 fixture: weekly reserve and Treasury cash changes carry their percentage scale', () => {
  const m = M.calculate(edition5);
  close(m.reserveWeekPct, (2963667 / 2979656 - 1) * 100);
  close(m.tgaWeekPct, (902038 / 916613 - 1) * 100);
  assert.equal(m.reserveWeekPct.toFixed(1), '-0.5');
  assert.equal(m.tgaWeekPct.toFixed(1), '-1.6');
});

test('edition 5 fixture yields directions, answers and a tally of the measured gauges only', () => {
  const m = M.calculate(edition5);
  assert.deepEqual(m.directions, {
    dollar: 'Neutral',
    stablecoin: 'Headwind',
    risk: 'Headwind',
    policy: 'Tailwind',
  });
  assert.deepEqual(m.answers, {
    dollar: 'Not clearly',
    stablecoin: 'No, leaving',
    risk: 'No',
    policy: 'Yes',
  });
  assert.deepEqual(M.tally(m.directions), { Tailwind: 0, Neutral: 1, Headwind: 2 });
  assert.deepEqual(M.tally({ ...m.directions, policy: 'Headwind' }), {
    Tailwind: 0,
    Neutral: 1,
    Headwind: 2,
  });
});

// ---- rules and identities (fixture and live data alike) ------------------------------------

test('every gauge state maps to one direction and one plain answer', () => {
  const expected = {
    dollar: {
      Improving: ['Tailwind', 'Yes'],
      Neutral: ['Neutral', 'Not clearly'],
      Restrictive: ['Headwind', 'No'],
    },
    stablecoin: {
      Expanding: ['Tailwind', 'Yes'],
      Stable: ['Neutral', 'Not much'],
      Contracting: ['Headwind', 'No, leaving'],
    },
    risk: { Elevated: ['Headwind', 'No'], Mixed: ['Neutral', 'Partly'], Easing: ['Tailwind', 'Yes'] },
    policy: {
      Improving: ['Tailwind', 'Yes'],
      Unchanged: ['Neutral', 'No change'],
      Deteriorating: ['Headwind', 'No, murkier'],
    },
  };
  for (const [gauge, states] of Object.entries(expected))
    for (const [state, [dir, ans]] of Object.entries(states)) {
      assert.equal(M.direction(gauge, state), dir, `${gauge} ${state}`);
      assert.equal(M.answer(gauge, state), ans, `${gauge} ${state}`);
    }
  assert.deepEqual(Object.keys(M.DIRECTIONS), Object.keys(expected));
  assert.throws(() => M.direction('dollar', 'Expanding'), /Unknown gauge or state/);
  assert.throws(() => M.answer('weather', 'Improving'), /Unknown gauge or state/);
});

for (const [name, data] of DATASETS) {
  test(`${name}: changes reconcile with the observations they come from`, () => {
    const m = M.calculate(data);
    const reserves = data.series.WRESBAL.observations,
      tga = data.series.WTREGEN.observations,
      week = M.shift(m.reserveDate, -7);
    assert.equal(m.reserveDate, reserves.at(-1)[0]);
    assert.equal(m.reserveWeek, m.reserve - M.at(reserves, week));
    close(m.reserveWeekPct, (m.reserve / M.at(reserves, week) - 1) * 100);
    close(m.reserve4w, (m.reserve / M.at(reserves, M.shift(m.reserveDate, -28)) - 1) * 100);
    assert.equal(m.tga, M.at(tga, m.reserveDate));
    assert.equal(m.tgaWeek, m.tga - M.at(tga, week));
    close(m.tgaWeekPct, (m.tga / M.at(tga, week) - 1) * 100);
    // Issuer contributions add up to the combined 30-day change, on the same matched dates.
    close(
      m.contributions.reduce((n, a) => n + a.delta30, 0),
      m.supplyNow - M.at(m.supply, M.shift(m.stableDate, -30)),
      0.001
    );
    close(
      m.supplyNow,
      data.stablecoins.assets.reduce((n, a) => n + a.observations.at(-1)[1], 0),
      0.001
    );
    for (const p of m.prices) {
      const rows = data.market.assets.find((a) => a.symbol === p.symbol).observations;
      close(p.change30, (p.value / M.at(rows, M.shift(p.date, -30)) - 1) * 100);
      close(p.change7, (p.value / M.at(rows, M.shift(p.date, -7)) - 1) * 100);
      close(p.currentVol, M.volatility(rows.slice(-31)));
      close(p.previousVol, M.volatility(rows.slice(-61, -30)));
    }
  });

  test(`${name}: every state follows its published rule, and the tables map it`, () => {
    const m = M.calculate(data);
    const dollar =
      m.reserveWeek > 0 && m.reserve4w > 0
        ? 'Improving'
        : m.reserveWeek < 0 && m.reserve4w < 0
          ? 'Restrictive'
          : 'Neutral';
    const stablecoin = m.stable30 > 0.5 ? 'Expanding' : m.stable30 < -0.5 ? 'Contracting' : 'Stable';
    const risk = m.prices.every((p) => p.currentVol >= 1.5 * p.previousVol)
      ? 'Elevated'
      : m.prices.every((p) => p.currentVol <= 0.75 * p.previousVol)
        ? 'Easing'
        : 'Mixed';
    assert.deepEqual(m.states, { dollar, stablecoin, risk, policy: data.policyEnvironment.state });
    for (const [id, state] of Object.entries(m.states)) {
      assert.equal(m.directions[id], M.direction(id, state), id);
      assert.equal(m.answers[id], M.answer(id, state), id);
    }
    const t = M.tally(m.directions);
    assert.equal(t.Tailwind + t.Neutral + t.Headwind, 3, 'the tally counts the three measured readings');
  });

  test(`${name}: the editorial policy environment is required and validated`, () => {
    const missing = clone(data);
    delete missing.policyEnvironment;
    assert.throws(() => M.calculate(missing), /Missing policyEnvironment/);
    const cases = [
      [{ state: 'Better' }, /state/],
      [{ confidence: 'Certain' }, /confidence/],
      [{ summary: '  ' }, /summary/],
      [{ basis: 7 }, /basis/],
    ];
    for (const [patch, pattern] of cases) {
      const d = clone(data);
      Object.assign(d.policyEnvironment, patch);
      assert.throws(() => M.calculate(d), pattern);
    }
  });

  test(`${name}: supply comparisons cannot interpolate a missing date`, () => {
    const d = clone(data);
    const rows = d.stablecoins.assets[1].observations,
      dropped = rows[Math.floor(rows.length / 2)][0];
    d.stablecoins.assets[1].observations = rows.filter((r) => r[0] !== dropped);
    assert.throws(() => M.calculate(d), /Missing comparison date/);
  });

  test(`${name}: price windows cannot bridge missing days or include nonpositive prices`, () => {
    const d = clone(data);
    d.market.assets[0].observations.splice(-12, 1);
    assert.throws(() => M.calculate(d), /Incomplete daily price window/);
    const bad = clone(data);
    bad.market.assets[0].observations.at(-1)[1] = 0;
    assert.throws(() => M.calculate(bad), /Invalid supply or price/);
  });

  test(`${name}: mismatched supply timestamps and missing reserve endpoints withhold results`, () => {
    const d = clone(data);
    d.stablecoins.assets[1].observations.pop();
    assert.throws(() => M.calculate(d), /Supply dates differ/);
    const absent = clone(data);
    absent.series.WRESBAL.observations.at(-1)[1] = null;
    assert.throws(() => M.calculate(absent), /Missing latest reserve/);
  });
}

test('sample volatility uses 30 log returns and a 365-day year', () => {
  let price = 100;
  const rows = [['2026-07-01', price]];
  for (let i = 1; i <= 30; i++) {
    price *= Math.exp(i % 2 ? 0.02 : -0.02);
    rows.push([M.shift('2026-07-01', i), price]);
  }
  close(M.volatility(rows), Math.sqrt((30 * 0.02 ** 2) / 29) * Math.sqrt(365) * 100);
});

test('invalid, duplicate and future dates are rejected; source nulls remain valid gaps', () => {
  assert.throws(
    () =>
      M.validate(
        [
          ['2026-02-01', 1],
          ['2026-02-31', 2],
        ],
        '2026-09-13'
      ),
    /Invalid date/
  );
  assert.throws(
    () =>
      M.validate(
        [
          ['2026-09-13', 1],
          ['2026-09-13', 2],
        ],
        '2026-09-13'
      ),
    /duplicate/
  );
  assert.throws(
    () =>
      M.validate(
        [
          ['2026-09-13', 1],
          ['2026-09-14', 2],
        ],
        '2026-09-13'
      ),
    /Invalid date/
  );
  assert.doesNotThrow(() =>
    M.validate(
      [
        ['2026-09-06', 1],
        ['2026-09-07', null],
      ],
      '2026-09-13',
      true
    )
  );
});
