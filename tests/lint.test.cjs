const { test } = require('node:test');
const assert = require('node:assert/strict');
const { lint, resolveDate } = require('../scripts/lint-narrative.cjs');
const { data: edition5, scripts } = require('./editions.cjs').edition5;

const source = scripts.monitor;
const data = (reviewedAt) => ({ ...structuredClone(edition5), reviewedAt });
// Plants a line after the end of monitor.js. `planted` keeps only the errors about that line, because
// edition 5's own dates also fail once a test moves the review date past them.
const withLine = (line) => `${source}\n      '${line}',\n`;
const plantedLine = source.split('\n').length + 1;
const planted = (errors) => errors.filter((e) => e.includes(`monitor.js:${plantedLine}:`));

test('edition 5 passes on its review date; rule 2 is skipped, with a note, without a baseline', () => {
  const { errors, notes } = lint({ source, data: edition5, today: edition5.reviewedAt });
  assert.deepEqual(errors, []);
  assert.match(notes.join('\n'), /Rule 2 skipped/);
});

test('rule 1: a planted "comments close 30 November" fails under a December review date', () => {
  const text = withLine('The SEC proposal is open, and comments close 30 November.');
  const errors = planted(lint({ source: text, data: data('2026-12-04'), today: '2026-12-04' }).errors);
  assert.equal(errors.length, 1, errors.join('\n'));
  assert.match(
    errors[0],
    /Rule 1, src\/scripts\/monitor\.js:\d+: "close \.\.\. 30 November" reads as 2026-11-30, before 2026-12-04/
  );
  // The same sentence reviewed on 28 November passes on that day, and fails once 30 November is past.
  assert.deepEqual(lint({ source: text, data: data('2026-11-28'), today: '2026-11-28' }).errors, []);
  assert.equal(
    planted(lint({ source: text, data: data('2026-11-28'), today: '2026-12-01' }).errors).length,
    1
  );
});

test('rule 1 reads every paired keyword and leaves unpaired dates alone', () => {
  const lines = [
    'Comments are due 2 December.',
    'The custody proposal closes on 3 December.',
    'It does not apply until 4 December 2026.',
    'The window ends 5 December.',
    'The docket is open to 6 December.',
    'Comments close December 7, 2026.',
    'The rule was proposed on 1 October and takes effect on 1 December.',
    'Three periods closed between 19 October and 3 November.',
  ];
  const { errors } = lint({
    source: withLine(lines.join(' ')),
    data: data('2026-12-10'),
    today: '2026-12-10',
  });
  assert.deepEqual(
    planted(errors).map((e) => e.match(/reads as (\S+),/)[1]),
    ['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07']
  );
});

test('rule 1 also reads the policy text in data.json', () => {
  const d = data('2026-12-10');
  d.policy[0].watch = 'Comments close 9 December.';
  const { errors } = lint({ source, data: d, today: '2026-12-10' });
  assert.ok(errors.some((e) => e.includes(`data.json policy ${d.policy[0].id}.watch`)));
});

test('a date with no year takes the year nearest the review date', () => {
  assert.equal(resolveDate('18 January', '2026-11-28'), '2027-01-18');
  assert.equal(resolveDate('19 October', '2026-11-28'), '2026-10-19');
  assert.equal(resolveDate('30 December', '2027-01-05'), '2026-12-30');
  assert.equal(resolveDate('March 23, 2026', '2026-11-28'), '2026-03-23');
});

test('rule 2: edition-relative wording fails only on lines unchanged since the baseline', () => {
  const current = withLine('The last edition named wider swings as the sign to grow more cautious.');
  const unchanged = lint({ source: current, data: edition5, baseline: current, today: '2026-11-28' });
  assert.equal(planted(unchanged.errors).length, 1);
  assert.match(planted(unchanged.errors)[0], /^Rule 2, .*"last edition" is unchanged/);
  const rewritten = lint({ source: current, data: edition5, baseline: source, today: '2026-11-28' });
  assert.deepEqual(planted(rewritten.errors), [], 'a line new in this edition is not stale');
  const turns = withLine('Wider swings, which turns market risk from Mixed to Elevated.');
  const flagged = planted(
    lint({ source: turns, data: edition5, baseline: turns, today: '2026-11-28' }).errors
  );
  assert.match(flagged.join('\n'), /"turns market risk from"/);
});
