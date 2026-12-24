(function (root) {
  'use strict';

  // Short, mechanical explanations only. Page headlines and conclusions remain reviewed prose.
  const WHY = {
    dollar: {
      Improving: 'Reserves rose over one and four weeks, easing this bank-funding measure.',
      Neutral: 'The weekly and four-week reserve changes do not point in the same direction.',
      Restrictive: 'Reserves fell over one and four weeks, tightening this bank-funding measure.',
    },
    stablecoin: {
      Expanding: 'USDT and USDC supply grew more than 0.5% over 30 days; issuance does not prove buying.',
      Stable: 'Thirty-day USDT and USDC supply changed no more than 0.5% in either direction.',
      Contracting: 'USDT and USDC supply fell more than 0.5% over 30 days.',
    },
    risk: {
      Elevated: 'BTC and ETH price swings both rose at least 50% versus their preceding windows.',
      Mixed: 'BTC and ETH volatility changes do not jointly meet the Elevated or Easing rule.',
      Easing: 'BTC and ETH price swings both fell at least 25% versus their preceding windows.',
    },
    policy: {
      Improving: 'Selected developments clarify obligations or access routes; effects differ by activity.',
      Unchanged: 'No selected development materially changed obligations or access routes.',
      Deteriorating: 'Selected developments narrowed access or added uncertainty for affected activities.',
    },
  };

  function why(gauge, state) {
    const line = WHY[gauge]?.[state];
    if (!line) throw new Error(`No reading-card explanation for ${gauge} ${state}`);
    return line;
  }

  function contributionHeadline(contributions, format) {
    if (!Array.isArray(contributions) || contributions.length !== 2)
      throw new Error('Two issuer contributions required');
    const [a, b] = contributions;
    if (!contributions.every((x) => x && typeof x.symbol === 'string' && Number.isFinite(x.delta30)))
      throw new Error('Invalid issuer contribution');
    if (typeof format !== 'function') throw new Error('Contribution formatter required');

    const total = a.delta30 + b.delta30;
    const sameDirection = a.delta30 !== 0 && b.delta30 !== 0 && Math.sign(a.delta30) === Math.sign(b.delta30);
    if (sameDirection) {
      const larger = Math.max(Math.abs(a.delta30), Math.abs(b.delta30));
      const share = (larger / Math.abs(total)) * 100;
      // "About equally" only while the larger share prints as 55% or less (owner, 1 December): the
      // same few-points reading of "about" as the size ranges. Above that, both tokens' changes are
      // stated side by side (7 December), never one token's share of the total.
      if (Math.round(share) <= 55)
        return `${a.symbol} and ${b.symbol} contributed about equally to the ${total > 0 ? 'increase' : 'decline'}.`;
    }
    if (a.delta30 === 0 && b.delta30 === 0)
      return `Neither ${a.symbol} nor ${b.symbol} changed over 30 days.`;
    return `${a.symbol} ${format(a.delta30)} and ${b.symbol} ${format(b.delta30)} over 30 days.`;
  }

  // ---- Sign words ------------------------------------------------------------------------------
  // Every direction word that sits next to a computed figure comes from that figure's sign, so a
  // refresh that flips a sign cannot leave "fell" beside a rise. The sign is read at the precision the
  // page prints: a figure shown as 0.0% is flat, never "up". Each family is [rising, falling, flat];
  // the flat word stands alone, without the figure.
  const WORDS = {
    moved: ['rose', 'fell', 'was flat'], // "BTC fell 26.3%" (one subject)
    were: ['rose', 'fell', 'were flat'], // "Bank reserves fell $16.0bn" (plural subject)
    is: ['is up', 'is down', 'is flat'], // "BTC is down 26.3%"
    grew: ['grew', 'shrank', 'was flat'], // "USDC grew 1.0%"
    tokens: ['rose', 'fell', 'held level'], // "Supply of both tokens fell"
    than: ['higher than', 'lower than', 'level with'], // "still higher than four weeks earlier"
    above: ['above', 'below', 'level with'], // "still above their level four weeks ago"
    level: ['higher', 'lower', 'unchanged'], // "Reserves are higher over four weeks"
    swings: ['widened', 'narrowed', 'held steady'], // "its swings widened"
    jumpier: ['jumpier', 'calmer', 'no jumpier'], // "both got jumpier"
    trend: ['rising', 'falling', 'flat'], // "falling BTC and ETH prices"
    supply: ['expanded', 'contracted', 'held steady'], // "Stablecoin supply contracted"
    total: ['increase', 'decline', 'change'], // "a weekly reserve decline"
    week: ['up', 'down', 'flat'], // "Down over 30 and 90 days"
  };
  // -1, 0 or 1, read at `digits` decimal places.
  function sign(n, digits = 1) {
    if (!Number.isFinite(n)) throw new Error(`No sign for ${n}`);
    return Number(Math.abs(n).toFixed(digits)) === 0 ? 0 : Math.sign(n);
  }
  // Picks one of three wordings by the sign of n.
  function bySign(n, digits, up, down, flat) {
    const s = sign(n, digits);
    return s > 0 ? up : s < 0 ? down : flat;
  }
  function family(name) {
    const words = WORDS[name];
    if (!words) throw new Error(`No sign words called ${name}`);
    return words;
  }
  // The word alone: word('than', 2.4) -> "higher".
  const word = (name, n, digits = 1) => bySign(n, digits, ...family(name));
  // The word with its figure: change('moved', -26.33, '26.3%') -> "fell 26.3%"; a figure that rounds to
  // zero gives the flat word alone ("was flat").
  function change(name, n, shown, digits = 1) {
    const [up, down, flat] = family(name);
    return bySign(n, digits, `${up} ${shown}`, `${down} ${shown}`, flat);
  }
  // Two figures in one clause, "BTC fell 26.3% ... and ETH 29.5%": the second shares the first one's
  // verb only when both move the same way; otherwise each carries its own ("and ETH rose 4.0%").
  function pair(name, [a, b], [shownA, shownB], digits = 1) {
    const first = change(name, a, shownA, digits);
    const shared = sign(a, digits) !== 0 && sign(a, digits) === sign(b, digits);
    return [first, shared ? shownB : change(name, b, shownB, digits)];
  }
  const signs = { WORDS, sign, bySign, word, change, pair };

  // ---- Size and position words -------------------------------------------------------------------
  // A sign cannot say how big a figure is or where it sits: "nearly doubled", "about a fifth", "near the
  // top of its three-year range". Every such phrase the narrative types is listed here with the figure it
  // describes and the range its plain-English meaning allows. The ranges were set from the words alone,
  // before any edition was checked against them. A sentence that uses a phrase declares it in monitor.js
  // with sized(phrase, figures, sentence); a figure outside the range stops the page, and so the build,
  // with the sentence, the rule and the figure named.
  //
  // `digits` rounds the figure to the precision the page prints it, as the sign words do; without it the
  // figure is compared as computed. `min` and `max` are inclusive, `below` is exclusive.
  //
  // Never widen a range so that an edition passes: rewrite the sentence. A new phrase gets its own entry,
  // reviewed on its own. This file is outside the files an edition branch may change, so the weekly
  // routine cannot loosen a range to publish an edition.
  const VOL_RATIO = 'the latest 30-day volatility over the 30 days before, as printed (to 0.1),';
  const POSITION = "where the latest value sits in the series' range, from its low (0) to its high (1),";
  const SIZES = {
    'nearly doubled': { figure: VOL_RATIO, digits: 1, min: 1.8, below: 2 },
    'about twice': { figure: VOL_RATIO, digits: 1, min: 1.8, max: 2.2 },
    'close to double': { figure: VOL_RATIO, digits: 1, min: 1.8, max: 2.2 },
    'about as much': {
      figure: 'the larger of two widenings over the smaller, a widening being a printed ratio minus 1,',
      max: 1.25,
    },
    steadied: { figure: 'the size of the seven-day price change, % (to 0.1),', digits: 1, max: 5 },
    calmer: {
      figure: 'the annualized volatility of the last seven daily returns over the latest 30-day volatility',
      below: 1,
    },
    slowed: {
      figure: 'the daily pace of the seven-day supply change over the daily pace of the 30-day change',
      below: 1,
    },
    'about a fifth': {
      figure: 'the share of the three-week rise in reserves that the latest week gave back, % (whole),',
      digits: 0,
      min: 17,
      max: 23,
    },
    'near the top of its range': { figure: POSITION, min: 0.8 },
    high: { figure: POSITION, min: 2 / 3 },
    'three-year': {
      figure: 'the years from the first to the last observation shown (whole)',
      digits: 0,
      min: 3,
      max: 3,
    },
  };
  function range(phrase) {
    const found = SIZES[phrase];
    if (!found) throw new Error(`No range for "${phrase}"`);
    return found;
  }
  // True when the figure, at its printed precision, is inside the phrase's range.
  function fits(phrase, n) {
    const { digits, min, max, below } = range(phrase);
    if (!Number.isFinite(n)) return false;
    const v = digits === undefined ? n : Number(n.toFixed(digits));
    return (
      (min === undefined || v >= min) && (max === undefined || v <= max) && (below === undefined || v < below)
    );
  }
  // The rule in words, for the message that names a failing sentence.
  function rule(phrase) {
    const { figure, min, max, below } = range(phrase);
    const n = (v) => String(+v.toFixed(3));
    const bounds =
      min !== undefined && max !== undefined
        ? min === max
          ? `of exactly ${n(min)}`
          : `from ${n(min)} to ${n(max)}`
        : min !== undefined && below !== undefined
          ? `from ${n(min)} to under ${n(below)}`
          : min !== undefined
            ? `of at least ${n(min)}`
            : max !== undefined
              ? `of at most ${n(max)}`
              : `under ${n(below)}`;
    return `"${phrase}" needs ${figure} ${bounds}`;
  }
  const sizes = { SIZES, fits, rule };

  // ---- Who drafted and who approved the edition ---------------------------------------------------
  // approvedAt (YYYY-MM-DD) is the date the edition's content landed on main, which the deploy workflow
  // passes to the build as APPROVED_AT. A build without it, such as a local one, says the edition is not
  // yet approved. A date is never assumed.
  function stamp(approvedAt, formatDate = (d) => d) {
    return /^\d{4}-\d{2}-\d{2}$/.test(approvedAt || '')
      ? `Drafted by Claude · approved for publication by Jake Percy on ${formatDate(approvedAt)}`
      : 'Drafted by Claude · not yet approved for publication';
  }

  const api = { WHY, why, contributionHeadline, signs, sizes, stamp };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ReadingCopy = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
