// Stale-wording lint for the narrative, run last by `npm run verify`.
//
//   node scripts/lint-narrative.cjs                       rule 1 only
//   node scripts/lint-narrative.cjs --baseline <file>     rules 1 and 2
//   npm run verify -- --baseline <file>                   the same, at the end of verify
//
// Rule 1: a date paired with "open", "due", "close", "closes", "until" or "ends" must not be earlier
//   than the edition's reviewedAt, or than today if today is later. "Comments close 30 November" is
//   wrong on 1 December whether or not anyone refreshed the edition. Checked in src/scripts/monitor.js
//   and in the policy text of src/data.json.
// Rule 2: "last edition", "last time", "previous edition" and "turns ... from" describe one edition
//   relative to the one before it. A line of monitor.js that says so and is identical to the same line
//   in the previous edition's monitor.js (the baseline; the weekly routine passes origin/main's copy)
//   now points one edition too far back. Without --baseline the rule is skipped, with a note.
//
// The year of a date written without one ("7 December") is the year that puts it nearest reviewedAt,
// the day the sentence was written.
const fs = require('node:fs');
const path = require('node:path');

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const MONTH = MONTHS.join('|');
const DATE = new RegExp(
  `(\\d{4}-\\d{2}-\\d{2})|(\\d{1,2}) (${MONTH})(?:,? (\\d{4}))?|(${MONTH}) (\\d{1,2})(?:, (\\d{4}))?`
);
// A keyword, then at most a few words of the same clause (no comma, no second keyword), then a date.
const KEYWORD = '\\b(?:open|due|close|closes|until|ends)\\b';
const PAIRED = new RegExp(
  `\\b(open|due|close|closes|until|ends)\\b((?:(?:(?!${KEYWORD})[^.!?;,<>\\n\\d])*?\\s){0,5}?)(?:on |by |to )?(${DATE.source})`,
  'gi'
);
const RELATIVE = /\b(last edition|last time|previous edition)\b|\bturns\b[^.!?\n]{0,80}?\bfrom\b/gi;

const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const dayDiff = (a, b) => Math.abs(Date.parse(a) - Date.parse(b));

// The date a matched mention means, as YYYY-MM-DD.
function resolveDate(text, anchor) {
  const m = text.match(DATE);
  if (!m) return null;
  if (m[1]) return m[1];
  const day = Number(m[2] ?? m[6]),
    month = MONTHS.indexOf(m[3] ?? m[5]) + 1,
    year = m[4] ?? m[7];
  if (year) return iso(year, month, day);
  const y = Number(anchor.slice(0, 4));
  return [y - 1, y, y + 1]
    .map((c) => iso(c, month, day))
    .sort((a, b) => dayDiff(a, anchor) - dayDiff(b, anchor))[0];
}

// Lines of narrative to read: monitor.js without comment lines, then data.json's rendered policy text.
function narrativeLines(source, data) {
  const lines = source.split('\n').map((text, i) => ({ where: `src/scripts/monitor.js:${i + 1}`, text }));
  const code = lines.filter(({ text }) => !/^\s*(\/\/|\*|\/\*)/.test(text));
  const fields = ['title', 'answer', 'why', 'who', 'watch', 'facts', 'caveat'];
  const policy = (data.policy || []).flatMap((p) =>
    fields
      .filter((f) => typeof p[f] === 'string')
      .map((f) => ({ where: `src/data.json policy ${p.id}.${f}`, text: p[f] }))
  );
  if (typeof data.policyEnvironment?.summary === 'string')
    policy.push({ where: 'src/data.json policyEnvironment.summary', text: data.policyEnvironment.summary });
  return [...code, ...policy];
}

const excerpt = (text, index, length) =>
  text
    .slice(Math.max(0, index - 30), index + length + 30)
    .replace(/\s+/g, ' ')
    .trim();

/*
 * source: monitor.js text. data: parsed data.json. baseline: the previous monitor.js text, or null.
 * today: YYYY-MM-DD. Returns { errors, notes }.
 */
function lint({ source, data, baseline = null, today }) {
  const errors = [],
    notes = [];
  const reviewedAt = data.reviewedAt;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(reviewedAt || '')) throw new Error('data.json has no reviewedAt');
  const reference = today > reviewedAt ? today : reviewedAt;

  for (const { where, text } of narrativeLines(source, data)) {
    for (const match of text.matchAll(PAIRED)) {
      const date = resolveDate(match[3], reviewedAt);
      if (date && date < reference)
        errors.push(
          `Rule 1, ${where}: "${match[1]} ... ${match[3]}" reads as ${date}, before ${reference}: "${excerpt(text, match.index, match[0].length)}"`
        );
    }
  }

  if (baseline === null) {
    notes.push("Rule 2 skipped: no --baseline given (pass the previous edition's monitor.js).");
  } else {
    const before = new Set(baseline.split('\n').map((line) => line.trim()));
    source.split('\n').forEach((text, i) => {
      if (/^\s*(\/\/|\*|\/\*)/.test(text) || !before.has(text.trim())) return;
      for (const match of text.matchAll(RELATIVE))
        errors.push(
          `Rule 2, src/scripts/monitor.js:${i + 1}: "${match[0]}" is unchanged since the previous edition, so it now points one edition too far back: "${excerpt(text, match.index, match[0].length)}"`
        );
    });
  }
  return { errors, notes };
}

if (require.main === module) {
  const root = path.resolve(__dirname, '..');
  const args = process.argv.slice(2);
  const option = (name) => {
    const i = args.indexOf(name);
    if (i < 0) return null;
    if (!args[i + 1]) throw new Error(`${name} needs a value`);
    return args[i + 1];
  };
  const baselinePath = option('--baseline');
  const today = option('--today') || new Date().toISOString().slice(0, 10);
  const { errors, notes } = lint({
    source: fs.readFileSync(path.join(root, 'src', 'scripts', 'monitor.js'), 'utf8'),
    data: JSON.parse(fs.readFileSync(path.join(root, 'src', 'data.json'), 'utf8')),
    baseline: baselinePath ? fs.readFileSync(path.resolve(baselinePath), 'utf8') : null,
    today,
  });
  for (const note of notes) console.log(note);
  if (errors.length) {
    console.error(`Stale wording (${errors.length}):\n${errors.map((e) => '  ' + e).join('\n')}`);
    process.exit(1);
  }
  console.log(
    `Stale-wording lint passed (today ${today}${baselinePath ? `, baseline ${baselinePath}` : ''}).`
  );
}

module.exports = { lint, resolveDate };
