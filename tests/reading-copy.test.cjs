const { test } = require('node:test');
const assert = require('node:assert/strict');
const M = require('../src/scripts/metrics.js');
const copy = require('../src/scripts/reading-copy.js');

test('every computed reading state has a short explanation', () => {
  for (const [gauge, states] of Object.entries(M.DIRECTIONS)) {
    assert.deepEqual(Object.keys(copy.WHY[gauge]).sort(), Object.keys(states).sort());
    for (const state of Object.keys(states)) assert.ok(copy.why(gauge, state).length > 20);
  }
  assert.throws(() => copy.why('dollar', 'Expanding'), /No reading-card explanation/);
});

test('each token’s change is stated, with "about equally" only up to a 55% share', () => {
  const headline = (a, b) =>
    copy.contributionHeadline(
      [
        { symbol: 'USDT', delta30: a },
        { symbol: 'USDC', delta30: b },
      ],
      (n) => (n < 0 ? '−' : '+') + '$' + Math.abs(n) + 'bn'
    );
  assert.equal(headline(1, 3), 'USDT +$1bn and USDC +$3bn over 30 days.');
  assert.equal(headline(3, 1), 'USDT +$3bn and USDC +$1bn over 30 days.');
  assert.match(headline(2, 2), /contributed about equally/i);
  assert.match(headline(55, 45), /contributed about equally/i);
  assert.equal(headline(56, 44), 'USDT +$56bn and USDC +$44bn over 30 days.');
  assert.match(headline(-45, -55), /contributed about equally to the decline/i);
  assert.equal(headline(-41, -59), 'USDT −$41bn and USDC −$59bn over 30 days.');
  assert.equal(headline(-3, -1), 'USDT −$3bn and USDC −$1bn over 30 days.');
  assert.equal(headline(2, -1), 'USDT +$2bn and USDC −$1bn over 30 days.');
  assert.match(headline(0, 0), /Neither USDT nor USDC changed/);
  for (const [a, b] of [
    [1, 3],
    [-41, -59],
    [2, -1],
  ])
    assert.doesNotMatch(headline(a, b), /came from|share|%/, 'never one token’s share of the total');
});

test('sign words follow the sign as printed, with a flat word for a figure that rounds to zero', () => {
  const { sign, word, change, pair, bySign, WORDS } = copy.signs;
  assert.equal(sign(26.3), 1);
  assert.equal(sign(-0.06), -1);
  assert.equal(sign(0.04), 0, 'shown as 0.0, so flat');
  assert.equal(sign(0.004, 2), 0);
  assert.equal(sign(0.006, 2), 1);
  assert.throws(() => sign(NaN), /No sign/);
  assert.equal(change('moved', -26.33, '26.3%'), 'fell 26.3%');
  assert.equal(change('moved', 4, '4.0%'), 'rose 4.0%');
  assert.equal(change('moved', 0.01, '0.0%'), 'was flat');
  assert.equal(change('were', -0.01, '0.0%'), 'were flat');
  assert.equal(word('than', 2.4), 'higher than');
  assert.equal(word('than', -2.4), 'lower than');
  assert.equal(bySign(-1, 0, 'up', 'down', 'flat'), 'down');
  assert.throws(() => word('sideways', 1), /No sign words called sideways/);
  for (const [name, words] of Object.entries(WORDS)) assert.equal(words.length, 3, name);
});

test('two figures share a verb only when they move the same way', () => {
  const { pair } = copy.signs;
  assert.deepEqual(pair('moved', [-26.3, -29.5], ['26.3%', '29.5%']), ['fell 26.3%', '29.5%']);
  assert.deepEqual(pair('moved', [4, 4], ['4.0%', '4.0%']), ['rose 4.0%', '4.0%']);
  assert.deepEqual(pair('moved', [4, -4], ['4.0%', '4.0%']), ['rose 4.0%', 'fell 4.0%']);
  assert.deepEqual(pair('is', [0.01, -3], ['0.0%', '3.0%']), ['is flat', 'is down 3.0%']);
  assert.deepEqual(pair('moved', [0, 0], ['0.0%', '0.0%']), ['was flat', 'was flat']);
  // Opposite issuer signs: USDT down $7.1bn, USDC up $1.6bn.
  assert.deepEqual(pair('moved', [-7.14, 1.56], ['$7.1bn', '$1.6bn']), ['fell $7.1bn', 'rose $1.6bn']);
});

test('the authorship stamp never invents a date', () => {
  assert.equal(copy.stamp(''), 'Drafted by Claude · not yet approved for publication');
  assert.equal(copy.stamp('__APPROVED_AT__'), 'Drafted by Claude · not yet approved for publication');
  assert.equal(copy.stamp('5 December'), 'Drafted by Claude · not yet approved for publication');
  assert.equal(
    copy.stamp('2026-12-05'),
    'Drafted by Claude · approved for publication by Jake Percy on 2026-12-05'
  );
});

test('size and position words fit only their ranges, read at the printed precision', () => {
  const { fits, rule, SIZES } = copy.sizes;
  // "nearly doubled": a ratio printed 1.8 or 1.9.
  assert.equal(fits('nearly doubled', 1.84), true);
  assert.equal(fits('nearly doubled', 1.94), true);
  assert.equal(fits('nearly doubled', 1.96), false, 'printed 2.0, which is doubled, not nearly');
  assert.equal(fits('nearly doubled', 1.74), false);
  assert.equal(fits('about twice', 2.24), true);
  assert.equal(fits('about twice', 2.26), false);
  assert.equal(fits('about as much', 1.25), true);
  assert.equal(fits('about as much', 1.26), false);
  assert.equal(fits('steadied', 5.04), true);
  assert.equal(fits('steadied', 5.06), false);
  assert.equal(fits('calmer', 0.99), true);
  assert.equal(fits('calmer', 1), false);
  assert.equal(fits('slowed', 1), false);
  assert.equal(fits('about a fifth', 16.6), true, 'printed 17%');
  assert.equal(fits('about a fifth', 16.4), false);
  assert.equal(fits('about a fifth', 23.4), true);
  assert.equal(fits('about a fifth', 23.6), false);
  assert.equal(fits('near the top of its range', 0.8), true);
  assert.equal(fits('near the top of its range', 0.79), false);
  assert.equal(fits('high', 0.67), true);
  assert.equal(fits('high', 0.66), false);
  assert.equal(fits('three-year', 3.4), true);
  assert.equal(fits('three-year', 2.4), false);
  assert.equal(fits('three-year', 3.6), false);
  assert.equal(fits('about twice', NaN), false, 'a missing figure never fits');
  assert.throws(() => fits('about a third', 33), /No range for "about a third"/);
  assert.equal(
    rule('nearly doubled'),
    '"nearly doubled" needs the latest 30-day volatility over the 30 days before, as printed (to 0.1), from 1.8 to under 2'
  );
  for (const phrase of Object.keys(SIZES)) assert.match(rule(phrase), /needs .+ (from|of|under) /, phrase);
});

// An edition uses the phrases that fit its week, so a listed phrase may go unused; an unlisted one may not.
test('every size and position check on the page names a listed phrase', () => {
  const source = require('node:fs').readFileSync(
    require('node:path').join(__dirname, '..', 'src', 'scripts', 'monitor.js'),
    'utf8'
  );
  const used = new Set([...source.matchAll(/sized\(\s*'([^']+)'/g)].map((match) => match[1]));
  assert.deepEqual(
    [...used].filter((phrase) => !(phrase in copy.sizes.SIZES)),
    []
  );
});
