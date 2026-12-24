(function (root) {
  'use strict';
  const DAY = 86400000;
  const time = (d) => Date.parse(d + 'T00:00:00Z');
  const shift = (d, n) => new Date(time(d) + n * DAY).toISOString().slice(0, 10);
  function validate(rows, cutoff, allowNull = false) {
    if (!Array.isArray(rows) || rows.length < 2) throw Error('Insufficient observations');
    rows.forEach((r, i) => {
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(r[0]) ||
        !Number.isFinite(time(r[0])) ||
        new Date(time(r[0])).toISOString().slice(0, 10) !== r[0] ||
        r[0] > cutoff
      )
        throw Error('Invalid date');
      if (i && r[0] <= rows[i - 1][0]) throw Error('Unsorted or duplicate dates');
      if (!(allowNull && r[1] === null) && !Number.isFinite(r[1])) throw Error('Invalid value');
    });
  }
  function at(rows, date) {
    const r = rows.find((r) => r[0] === date);
    if (!r || r[1] === null) throw Error('Missing comparison date: ' + date);
    return r[1];
  }
  const pct = (n, p) => {
    if (!(p > 0)) throw Error('Invalid denominator');
    return (n / p - 1) * 100;
  };
  function vol(rows) {
    if (rows.length !== 31) throw Error('31 prices required');
    const returns = rows.slice(1).map((r, i) => {
      if (time(r[0]) - time(rows[i][0]) !== DAY || r[1] <= 0 || rows[i][1] <= 0)
        throw Error('Incomplete daily price window');
      return Math.log(r[1] / rows[i][1]);
    });
    const mean = returns.reduce((s, v) => s + v, 0) / 30;
    return Math.sqrt(returns.reduce((s, v) => s + (v - mean) ** 2, 0) / 29) * Math.sqrt(365) * 100;
  }
  // Shared direction for every gauge: does this reading work for or against digital-asset
  // risk-taking? These describe the environment, never a recommendation.
  const DIRECTIONS = {
    dollar: { Improving: 'Tailwind', Neutral: 'Neutral', Restrictive: 'Headwind' },
    stablecoin: { Expanding: 'Tailwind', Stable: 'Neutral', Contracting: 'Headwind' },
    risk: { Elevated: 'Headwind', Mixed: 'Neutral', Easing: 'Tailwind' },
    policy: { Improving: 'Tailwind', Unchanged: 'Neutral', Deteriorating: 'Headwind' },
  };
  // The plain answer to each gauge's question, for readers who do not know the terms.
  const ANSWERS = {
    dollar: { Improving: 'Yes', Neutral: 'Not clearly', Restrictive: 'No' },
    stablecoin: { Expanding: 'Yes', Stable: 'Not much', Contracting: 'No, leaving' },
    risk: { Elevated: 'No', Mixed: 'Partly', Easing: 'Yes' },
    policy: { Improving: 'Yes', Unchanged: 'No change', Deteriorating: 'No, murkier' },
  };
  const MEASURED = ['dollar', 'stablecoin', 'risk'];
  const CONFIDENCE = ['High', 'Moderate', 'Low'];
  function lookup(table, gauge, state) {
    const value = table[gauge]?.[state];
    if (!value) throw Error(`Unknown gauge or state: ${gauge} ${state}`);
    return value;
  }
  const direction = (gauge, state) => lookup(DIRECTIONS, gauge, state);
  const answer = (gauge, state) => lookup(ANSWERS, gauge, state);
  // Counts directions for the three measured gauges only; the rulebook is a judgment, not a measurement.
  function tally(directions) {
    const counts = { Tailwind: 0, Neutral: 0, Headwind: 0 };
    MEASURED.forEach((id) => {
      if (!(directions[id] in counts)) throw Error(`Unknown direction for ${id}`);
      counts[directions[id]]++;
    });
    return counts;
  }
  function validatePolicyEnvironment(p) {
    if (!p || typeof p !== 'object') throw Error('Missing policyEnvironment');
    if (!(p.state in DIRECTIONS.policy)) throw Error('Invalid policyEnvironment state: ' + p.state);
    if (!CONFIDENCE.includes(p.confidence))
      throw Error('Invalid policyEnvironment confidence: ' + p.confidence);
    if (typeof p.summary !== 'string' || !p.summary.trim()) throw Error('Empty policyEnvironment summary');
    if (p.basis !== undefined && typeof p.basis !== 'string') throw Error('Invalid policyEnvironment basis');
    return { state: p.state, confidence: p.confidence, summary: p.summary, basis: p.basis || '' };
  }
  function calculate(d) {
    const policyEnvironment = validatePolicyEnvironment(d.policyEnvironment);
    const cutoff = String(d.retrievedAt || d.reviewedAt).slice(0, 10);
    Object.values(d.series).forEach((s) => validate(s.observations, cutoff, true));
    d.stablecoins.assets.forEach((s) => validate(s.observations, cutoff));
    d.market.assets.forEach((s) => validate(s.observations, cutoff));
    [...d.stablecoins.assets, ...d.market.assets].forEach((s) => {
      if (s.observations.some((r) => r[1] <= 0)) throw Error('Invalid supply or price');
    });
    const r = d.series.WRESBAL.observations,
      t = d.series.WTREGEN.observations;
    if (r.at(-1)[1] === null) throw Error('Missing latest reserve observation');
    const [reserveDate, reserve] = r.at(-1),
      reservePrev = at(r, shift(reserveDate, -7)),
      reserveWeek = reserve - reservePrev,
      reserveWeekPct = pct(reserve, reservePrev),
      reserve4w = pct(reserve, at(r, shift(reserveDate, -28)));
    const tga = at(t, reserveDate),
      tgaPrev = at(t, shift(reserveDate, -7)),
      tgaWeek = tga - tgaPrev,
      tgaWeekPct = pct(tga, tgaPrev);
    const assets = d.stablecoins.assets,
      stableDate = assets[0].observations.at(-1)[0];
    if (!assets.every((a) => a.observations.at(-1)[0] === stableDate)) throw Error('Supply dates differ');
    const supply = assets[0].observations.map(([date]) => [
      date,
      assets.reduce((s, a) => s + at(a.observations, date), 0),
    ]);
    const supplyNow = at(supply, stableDate),
      stable7 = pct(supplyNow, at(supply, shift(stableDate, -7))),
      stable30 = pct(supplyNow, at(supply, shift(stableDate, -30))),
      stable90 = pct(supplyNow, at(supply, shift(stableDate, -90)));
    const contributions = assets.map((a) => {
      const value = at(a.observations, stableDate),
        previous = at(a.observations, shift(stableDate, -30));
      return {
        symbol: a.symbol,
        value,
        delta30: value - previous,
        change30: pct(value, previous),
        change7: pct(value, at(a.observations, shift(stableDate, -7))),
      };
    });
    const prices = d.market.assets.map((a) => {
      const rows = a.observations,
        [date, value] = rows.at(-1);
      return {
        symbol: a.symbol,
        date,
        value,
        currentVol: vol(rows.slice(-31)),
        previousVol: vol(rows.slice(-61, -30)),
        change30: pct(value, at(rows, shift(date, -30))),
        change7: pct(value, at(rows, shift(date, -7))),
        drawdown: pct(value, Math.max(...rows.map((r) => r[1]))),
      };
    });
    if (prices.some((p) => p.date !== prices[0].date)) throw Error('Price dates differ');
    const dollarState =
      reserveWeek > 0 && reserve4w > 0
        ? 'Improving'
        : reserveWeek < 0 && reserve4w < 0
          ? 'Restrictive'
          : 'Neutral';
    const stableState = stable30 > 0.5 ? 'Expanding' : stable30 < -0.5 ? 'Contracting' : 'Stable';
    const riskState = prices.every((p) => p.currentVol >= 1.5 * p.previousVol)
      ? 'Elevated'
      : prices.every((p) => p.currentVol <= 0.75 * p.previousVol)
        ? 'Easing'
        : 'Mixed';
    const states = {
      dollar: dollarState,
      stablecoin: stableState,
      risk: riskState,
      policy: policyEnvironment.state,
    };
    const directions = {},
      answers = {};
    Object.entries(states).forEach(([id, state]) => {
      directions[id] = direction(id, state);
      answers[id] = answer(id, state);
    });
    return {
      reserveDate,
      reserve,
      reserveWeek,
      reserveWeekPct,
      reserve4w,
      tga,
      tgaWeek,
      tgaWeekPct,
      dollarState,
      supply,
      supplyNow,
      stableDate,
      stable7,
      stable30,
      stable90,
      contributions,
      stableState,
      prices,
      risk: riskState,
      policyEnvironment,
      states,
      directions,
      answers,
    };
  }
  const api = {
    calculate,
    at,
    shift,
    percent: pct,
    volatility: vol,
    validate,
    DIRECTIONS,
    ANSWERS,
    MEASURED,
    direction,
    answer,
    tally,
    validatePolicyEnvironment,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MonitorMetrics = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
