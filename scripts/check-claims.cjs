// Claim checker. Renders the five pages, reads their visible text sentence by sentence, and checks every
// figure against the calculation (metrics.js) and data.json at the precision the page prints it, and every
// direction word beside a computed change against that change's sign. Deterministic: the same pages and
// data give the same report. The weekly routine runs it and hands the report to a fresh-context agent
// (docs/CLAIM-CHECK.md), which judges what a program cannot.
//
//   npm run check-claims                                   dist/ pages and dist/data.json
//   node scripts/check-claims.cjs --dist <dir> --data <file> --out <dir>
//
// Writes claims.json, claims.md and pages/<page>.txt (the text it read, one block per line) to --out
// (default outputs/claim-check/, which git ignores). npm run verify runs it before the stale-wording lint.
//
//   matched     a figure equal to a computed value, a data date, a method constant or text quoted from
//               data.json, with where it came from
//   unmatched   a figure nothing above explains                                          error, exit 1
//   direction   a direction word beside a computed change that disagrees with its sign   error, exit 1
//   dates       a date that is not a policy date, a source's first, last or release date, the check date,
//               the approval date or a comparison date                                  warning
//   judgments   sentences with a size, position, comparison or direction word and no figure, listed for the
//               agent to judge against the figures
//
// Left out: chart drawings (SVG), the chart range buttons and the raw observation tables, which code draws
// straight from the series (an axis tick is a position, not a claim), and numbers written as words ("three
// of the four"), which are the agent's to check. A figure can equal more than one value; every candidate is
// listed, and a direction word passes if any computed change the figure equals agrees with it.
const fs = require('node:fs');
const path = require('node:path');
const { renderPages, scriptsIn } = require('./render-pages.cjs');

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
// Month names as the pages print them: en-GB short dates write "Sept", long ones the full name.
const MONTH_NUMBER = new Map(
  MONTHS.flatMap((name, i) => [
    [name, i + 1],
    [name.slice(0, 3), i + 1],
  ]).concat([['Sept', 9]])
);
const MONTH = [...MONTH_NUMBER.keys()].sort((a, b) => b.length - a.length).join('|');

// ---- visible text ---------------------------------------------------------------------------------------
const BLOCK =
  /<\/?(?:p|li|h[1-6]|div|dt|dd|td|th|tr|summary|section|article|aside|caption|details|ol|ul|dl|table|thead|tbody|br|header|footer|nav|main|button)\b[^>]*>/gi;
const decode = (s) =>
  s
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
// The page's text, one line per block, without charts, range buttons, raw observation tables, buttons or
// screen-reader-only fragments. The check also drops the state chips (labels the calculation picks, such as
// "Contracting · Headwind"); the text written for the reviewer keeps them.
function blocks(html, { chips = false } = {}) {
  return decode(
    html
      .replace(/<svg[\s\S]*?<\/svg>/g, ' ')
      .replace(/<button\b[^>]*>[\s\S]*?<\/button>/g, ' ')
      .replace(chips ? /(?!)/g : /<span class="chip[^"]*">[^<]*<\/span>/g, ' ')
      .replace(/<div class="table-wrap evidence-table">[\s\S]*?<\/table><\/div>/g, ' ')
      .replace(/<div class="range"[^>]*>[\s\S]*?<\/div>/g, ' ')
      .replace(/<span class="sr-only">[\s\S]*?<\/span>/g, '')
      .replace(BLOCK, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .split('\n')
    .map((line) =>
      line
        .replace(/\s+/g, ' ')
        .replace(/\s+([.,;:!?])/g, '$1')
        .trim()
    )
    .filter(Boolean);
}
// Sentences within a block: split after . ! or ? when the next word starts a sentence.
const sentences = (line) => line.split(/(?<=[.!?])\s+(?=[A-Z0-9"“‘(−+$])/).filter(Boolean);

// ---- what the data says ---------------------------------------------------------------------------------
// Every value a figure on the page may quote, with where it comes from. `change` marks a signed change, whose
// direction words are checked; a level (a price, a supply, a volatility, a share) has none.
function catalog(data, M) {
  const m = M.calculate(data);
  const values = [];
  const add = (kind, key, value, change = false) => {
    if (Number.isFinite(value)) values.push({ kind, key, value, change });
  };
  const at = (rows, date) => {
    try {
      return M.at(rows, date);
    } catch {
      return NaN;
    }
  };
  // FRED reports reserves and Treasury cash in millions; the catalog holds dollars.
  add('usd', 'm.reserve (WRESBAL, latest)', m.reserve * 1e6);
  add('usd', 'm.reserveWeek (WRESBAL, one week)', m.reserveWeek * 1e6, true);
  add('usd', 'm.tga (WTREGEN, latest)', m.tga * 1e6);
  add('usd', 'm.tgaWeek (WTREGEN, one week)', m.tgaWeek * 1e6, true);
  add('pct', 'm.reserveWeekPct', m.reserveWeekPct, true);
  add('pct', 'm.reserve4w', m.reserve4w, true);
  add('pct', 'm.tgaWeekPct', m.tgaWeekPct, true);
  add('usd', 'm.supplyNow (USDT + USDC)', m.supplyNow);
  for (const days of [7, 30, 90])
    add(
      'usd',
      `USDT + USDC supply ${days} days before m.stableDate`,
      at(m.supply, M.shift(m.stableDate, -days))
    );
  const delta = m.contributions.reduce((s, c) => s + c.delta30, 0);
  add('usd', 'USDT + USDC 30-day change (sum of m.contributions[].delta30)', delta, true);
  add('pct', 'm.stable7', m.stable7, true);
  add('pct', 'm.stable30', m.stable30, true);
  add('pct', 'm.stable90', m.stable90, true);
  m.contributions.forEach((c, i) => {
    const k = `m.contributions[${i}] (${c.symbol})`;
    add('usd', `${k}.value`, c.value);
    add('usd', `${k}.delta30`, c.delta30, true);
    add('pct', `${k}.change30`, c.change30, true);
    add('pct', `${k}.change7`, c.change7, true);
    add('pct', `${k} share of the 30-day change`, (Math.abs(c.delta30) / Math.abs(delta)) * 100);
  });
  m.prices.forEach((p, i) => {
    const k = `m.prices[${i}] (${p.symbol})`;
    add('usd', `${k}.value`, p.value);
    add('pct', `${k}.change7`, p.change7, true);
    add('pct', `${k}.change30`, p.change30, true);
    add('pct', `${k}.currentVol`, p.currentVol);
    add('pct', `${k}.previousVol`, p.previousVol);
    add('pct', `${k}.drawdown`, p.drawdown, true);
    // Read against 1: above it the swings widened, below it they narrowed.
    add('ratio', `${k}.currentVol / previousVol`, p.currentVol / p.previousVol, true);
  });
  // The share of the three-week rise in reserves that the latest week gave back (chain link 2).
  const fourWeeksAgo = at(data.series.WRESBAL.observations, M.shift(m.reserveDate, -28));
  add(
    'pct',
    'share of the three-week reserve rise given back in the latest week',
    (Math.abs(m.reserveWeek) / (m.reserve - m.reserveWeek - fourWeeksAgo)) * 100
  );
  for (const [id, series] of Object.entries(data.series)) {
    const rows = series.observations.filter((r) => r[1] !== null);
    if (!rows.length) continue;
    // The real yield is a percent; the financial conditions index is a plain number.
    add(id === 'DFII10' ? 'pct' : 'num', `series.${id} latest (${rows.at(-1)[0]})`, rows.at(-1)[1]);
    if (id === 'DFII10')
      add('pp', `series.${id} change since ${rows[0][0]}`, rows.at(-1)[1] - rows[0][1], true);
  }
  // Counts the pages print.
  const finals = data.policy.filter((p) => p.status === 'Final').length;
  add('count', 'data.edition', data.edition);
  add('count', 'data.policy.length', data.policy.length);
  add('count', 'final rules in data.policy', finals);
  add('count', 'proposals in data.policy', data.policy.length - finals);
  add(
    'count',
    'proposals open for comment (commentDeadline on or after reviewedAt)',
    data.policy.filter((p) => p.commentDeadline >= data.reviewedAt).length
  );
  add('count', 'm.supply.length (daily supply observations)', m.supply.length);
  data.market.assets.forEach((a) => add('count', `market ${a.symbol} observations`, a.observations.length));
  for (const [direction, n] of Object.entries(M.tally(m.directions)))
    add('count', `tally of ${direction}`, n);
  return { m, values };
}

// Method constants the pages state: comparison windows, rule bands, the annualization, the $1 face value and
// two definitions. `next` tests the words just after the figure, `prev` the characters just before it and
// `sentence` the whole sentence.
const CONSTANTS = [
  { kind: 'pct', values: [0.5], key: 'rule: stablecoin band of 0.5% either way (metrics.js stableState)' },
  { kind: 'ratio', values: [1.5], key: 'rule: Elevated at 1.5x (metrics.js riskState)' },
  { kind: 'num', values: [1.5], next: /^ times/, key: 'rule: Elevated at 1.5x (metrics.js riskState)' },
  { kind: 'ratio', values: [0.75], key: 'rule: Easing at 0.75x (metrics.js riskState)' },
  { kind: 'pct', values: [50], key: 'rule: 1.5x is a rise of at least 50% (reading-copy.js WHY)' },
  { kind: 'pct', values: [25], key: 'rule: 0.75x is a fall of at least 25% (reading-copy.js WHY)' },
  {
    kind: 'num',
    values: [365],
    prev: /√$/,
    key: 'method: annualized by the square root of 365 (metrics.js vol)',
  },
  {
    kind: 'num',
    values: [30],
    next: /^(?: daily|-return)/,
    key: 'method: 30 daily log returns per volatility window (metrics.js vol)',
  },
  {
    kind: 'num',
    values: [7, 30, 90],
    sentence: /\bdays?\b|-day\b|\bdaily\b/,
    key: 'method: comparisons 7, 30 and 90 days back (metrics.js)',
  },
  {
    kind: 'num',
    values: [26],
    next: /^ weeks/,
    key: 'method: the reserve trend line spans 26 weeks (monitor.js)',
  },
  { kind: 'usd', values: [1], key: 'method: USDT and USDC counted at $1 face value' },
  { kind: 'bp', values: [50], key: 'glossary: 50 basis points is 0.5 percentage points' },
  { kind: 'pp', values: [0.5], key: 'glossary: 50 basis points is 0.5 percentage points' },
  { kind: 'pp', values: [0.01], key: 'definition: a basis point is 0.01 percentage points' },
];
// Fixed names that contain digits and are not figures.
const LABELS = [
  [/\bH\.4\.1\b/g, 'name of the Fed release'],
  [/\b10-year\b/g, 'the 10-year real yield series (DFII10)'],
  [/\b\d{2}:\d{2} UTC\b/g, 'observation time'],
  [/(?<![\w.$-])0[1-9](?![\w.%×-])/g, 'step number'],
];

// Dates a page may state: policy dates, each source's first, last and release dates, the check date, the
// approval date and the comparison dates the calculation uses.
function dateSet(data, M, m, approvedAt) {
  const dates = new Set();
  const add = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}/.test(d) && dates.add(d.slice(0, 10));
  for (const p of data.policy)
    for (const key of ['date', 'publishedAt', 'commentDeadline', 'effectiveDate']) add(p[key]);
  for (const key of ['reviewedAt', 'retrievedAt', 'through']) add(data[key]);
  add(approvedAt);
  for (const series of Object.values(data.series)) {
    add(series.observations[0]?.[0]);
    add(series.observations.at(-1)?.[0]);
    add(series.observations.filter((r) => r[1] !== null).at(-1)?.[0]);
    add(series.releasedAt);
  }
  for (const a of [...data.stablecoins.assets, ...data.market.assets]) {
    add(a.observations[0]?.[0]);
    add(a.observations.at(-1)?.[0]);
  }
  for (const [date, offsets] of [
    [m.reserveDate, [0, -7, -28]],
    [m.stableDate, [0, -7, -30, -90]],
    [m.prices[0].date, [0, -7, -30]],
  ])
    for (const d of offsets) add(M.shift(date, d));
  return dates;
}
const iso = (y, mo, d) => `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
// A date written without a year takes the year that puts it nearest the check date, as the lint does.
function withYear(month, day, anchor) {
  const y = Number(anchor.slice(0, 4));
  const gap = (d) => Math.abs(Date.parse(d) - Date.parse(anchor));
  return [y - 1, y, y + 1].map((c) => iso(c, month, day)).sort((a, b) => gap(a) - gap(b))[0];
}

// ---- figures in a sentence ------------------------------------------------------------------------------
// Returns the tokens in reading order. Each is blanked out once taken, so a date's day is never read again
// as a count.
function tokens(sentence, anchor) {
  let s = sentence;
  const found = [];
  const take = (re, make) => {
    s = s.replace(re, (...args) => {
      const raw = args[0],
        index = args.find((a) => typeof a === 'number');
      found.push({ raw, index, ...make(args) });
      return ' '.repeat(raw.length);
    });
  };
  for (const [re, label] of LABELS) take(re, () => ({ type: 'label', key: label }));
  take(/\b\d{4}-\d{5}\b/g, () => ({ type: 'id' }));
  take(/\b(\d{4})-(\d{2})-(\d{2})\b/g, ([, y, mo, d]) => ({ type: 'date', date: iso(y, mo, d) }));
  take(new RegExp(`\\b(${MONTH}) (\\d{1,2}), (\\d{4})\\b`, 'g'), ([, mo, d, y]) => ({
    type: 'date',
    date: iso(y, MONTH_NUMBER.get(mo), d),
  }));
  take(new RegExp(`\\b(\\d{1,2}) (${MONTH})\\b(?: (\\d{4}))?`, 'g'), ([, d, mo, y]) => ({
    type: 'date',
    date: y ? iso(y, MONTH_NUMBER.get(mo), d) : withYear(MONTH_NUMBER.get(mo), Number(d), anchor),
  }));
  take(new RegExp(`\\b(${MONTH}) (\\d{4})\\b`, 'g'), ([, mo, y]) => ({
    type: 'month',
    month: `${y}-${String(MONTH_NUMBER.get(mo)).padStart(2, '0')}`,
  }));
  take(
    /(?<![\w.])([+−-])?(\$)?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?(tn|bn|m\b)?(%|×| percentage points?| basis points?)?(?![\w×%])/g,
    ([, sign, dollar, whole, decimals = '', scale, unit]) => ({
      type: 'figure',
      kind: dollar
        ? 'usd'
        : unit === '%'
          ? 'pct'
          : unit === '×'
            ? 'ratio'
            : unit && unit.includes('percentage')
              ? 'pp'
              : unit && unit.includes('basis')
                ? 'bp'
                : 'num',
      value: Number(whole.replace(/,/g, '') + (decimals ? '.' + decimals : '')),
      decimals: decimals.length,
      scale: { tn: 1e12, bn: 1e9, m: 1e6 }[scale] || 1,
      sign: sign ? (sign === '+' ? 1 : -1) : 0,
    })
  );
  return found.sort((a, b) => a.index - b.index);
}

// ---- matching --------------------------------------------------------------------------------------------
// Does a computed value print as this figure? Same precision, and the same sign when the figure carries one.
function printsAs(entry, token) {
  const shown = entry.kind === 'usd' ? entry.value / token.scale : entry.value;
  if (Number(Math.abs(shown).toFixed(token.decimals)) !== token.value) return false;
  return !token.sign || Math.sign(entry.value) === token.sign;
}
function matchFigure(token, sentence, values) {
  const kinds = token.kind === 'num' ? ['num', 'count'] : [token.kind];
  const candidates = values.filter((e) => kinds.includes(e.kind) && printsAs(e, token));
  const end = token.index + token.raw.length;
  const constants = CONSTANTS.filter(
    (c) =>
      c.kind === token.kind &&
      c.values.includes(token.value) &&
      (!c.next || c.next.test(sentence.slice(end, end + 12))) &&
      (!c.prev || c.prev.test(sentence.slice(Math.max(0, token.index - 2), token.index))) &&
      (!c.sentence || c.sentence.test(sentence))
  );
  if (!candidates.length && !constants.length) return null;
  // "fell more than 0.5%" states the rule's band, not this week's change, even in a week when some change
  // happens to print as 0.5%. A plain "fell 0.5%" is still a change, and its direction is still checked.
  const band =
    constants.length > 0 && /\b(?:more than|at least|at most) $/.test(sentence.slice(0, token.index));
  return {
    by: candidates.length ? 'calculation' : 'method',
    candidates: [...candidates, ...constants],
    band,
  };
}

const UP = /\b(rose|up|grew|higher|above|increase|increased|entered|expanded|widened|gained|rising)\b/i;
const DOWN = /\b(fell|down|shrank|lower|below|decline|declined|left|contracted|narrowed|dropped|falling)\b/i;
const directionOf = (word) => (UP.test(word) ? 1 : DOWN.test(word) ? -1 : 0);
// The direction word that governs a figure: the last one earlier in its clause, or else one of the three
// words after it ("2.4% higher than", "$9.1bn left USDT and USDC").
function directionWord(sentence, token) {
  const clause = sentence
    .slice(0, token.index)
    .split(/[,;:(·]|\bbut\b|\bwhile\b/)
    .at(-1);
  const before = clause.split(/\s+/).filter((w) => directionOf(w.replace(/\W+$/, '')));
  if (before.length) {
    const word = before.at(-1).replace(/\W+$/, '');
    return { word, sign: directionOf(word) };
  }
  const after = sentence
    .slice(token.index + token.raw.length)
    .trim()
    .split(/\s+/)
    .slice(0, 3)
    .map((w) => w.replace(/\W+$/, ''))
    .find((w) => directionOf(w));
  return after ? { word: after, sign: directionOf(after) } : null;
}

// Every string in data.json's editorial sections, for text the pages quote from it (the policy items and
// the policy reading). Short strings such as a status or a source are left out.
function dataStrings(data) {
  const out = [];
  const walk = (value, key) => {
    if (typeof value === 'string') out.push({ key, text: value.replace(/\s+/g, ' ').trim() });
    else if (Array.isArray(value)) value.forEach((v, i) => walk(v, `${key}[${i}]`));
    else if (value && typeof value === 'object')
      for (const [k, v] of Object.entries(value)) walk(v, key ? `${key}.${k}` : k);
  };
  walk({ policy: data.policy, policyEnvironment: data.policyEnvironment }, '');
  return out.filter((s) => s.text.length >= 8);
}
// Where a sentence quotes data.json: the whole sentence, or the parts of it that are a data string.
function quoted(sentence, strings) {
  const whole = sentence.length >= 12 && strings.find((s) => s.text.includes(sentence));
  if (whole) return [{ key: whole.key, start: 0, end: sentence.length }];
  return strings
    .filter((s) => sentence.includes(s.text))
    .map((s) => ({
      key: s.key,
      start: sentence.indexOf(s.text),
      end: sentence.indexOf(s.text) + s.text.length,
    }));
}

// Words that make a sentence a judgment: size, position, comparison, direction and edition-relative words.
const JUDGMENT =
  /\b(nearly|about|almost|roughly|most|more|less|twice|double|doubled|half|fifths?|quarter|third|top|bottom|high|higher|low|lower|near|steadied|steady|calm|calmer|jumpier|slowed|broad|broadly|still|stays|again|turns|moved|worse|better|easy|easier|loose|looser|tight|tightening|clear|clearer|rose|fell|up|down|grew|shrank|widened|narrowed|contracted|pause|floor|usually|largest|every week|each week|last edition|last time|got)\b/i;
// A judgment is a statement of four words or more: questions, labels and state tables are not.
const isJudgment = (sentence) =>
  JUDGMENT.test(sentence) && !/[?→]/.test(sentence) && sentence.split(/\s+/).length >= 4;

/*
 * pages: { name: { html, error } } from render-pages.cjs. data: the parsed data.json. M: the metrics module.
 * approvedAt: the approval date stamped into the built page, if any. Returns the report; `ok` is false when a
 * page did not render, a figure is unmatched or a direction word disagrees.
 */
function checkClaims({ pages, data, M, approvedAt = '' }) {
  const report = {
    edition: data.edition,
    checked: data.reviewedAt,
    ok: false,
    counts: {},
    pages: Object.keys(pages),
    errors: [],
    unmatched: [],
    direction: [],
    dates: [],
    judgments: [],
    matched: [],
  };
  const { m, values } = catalog(data, M);
  const dates = dateSet(data, M, m, approvedAt);
  const months = new Set([...dates].map((d) => d.slice(0, 7)));
  const strings = dataStrings(data);
  const judged = new Map();
  let sentenceCount = 0,
    directionCount = 0;
  for (const [page, { html, error }] of Object.entries(pages)) {
    if (error || !html) {
      report.errors.push({ page, error: error || 'no HTML' });
      continue;
    }
    for (const line of blocks(html))
      for (const sentence of sentences(line)) {
        sentenceCount++;
        const figures = tokens(sentence, data.reviewedAt).filter((t) => t.type !== 'label');
        if (!figures.length && isJudgment(sentence))
          judged.set(sentence, [...(judged.get(sentence) || []), page]);
        const spans = quoted(sentence, strings);
        for (const t of figures) {
          const at = { page, figure: t.raw.trim(), sentence };
          const span = spans.find((q) => t.index >= q.start && t.index + t.raw.length <= q.end);
          if (span) {
            report.matched.push({ ...at, by: 'data text', keys: [span.key] });
          } else if (t.type === 'date' || t.type === 'month') {
            const known = t.type === 'date' ? dates.has(t.date) : months.has(t.month);
            if (known) report.matched.push({ ...at, by: 'data date', keys: [t.date || t.month] });
            else report.dates.push({ ...at, date: t.date || t.month });
          } else if (t.type === 'id') {
            report.unmatched.push(at);
          } else {
            const match = matchFigure(t, sentence, values);
            if (!match) {
              report.unmatched.push(at);
              continue;
            }
            const entry = { ...at, by: match.by, keys: match.candidates.map((c) => c.key) };
            report.matched.push(entry);
            // A direction word beside an unsigned computed change must agree with the change's sign as printed.
            const changes = match.candidates.filter((c) => c.change);
            const dir = !t.sign && !match.band && changes.length ? directionWord(sentence, t) : null;
            if (!dir) continue;
            directionCount++;
            entry.direction = dir.word;
            const shownSign = (c) =>
              c.kind === 'ratio'
                ? Math.sign(Number(c.value.toFixed(t.decimals)) - 1)
                : Math.sign(Number(c.value.toFixed(t.decimals)));
            if (!changes.some((c) => shownSign(c) === dir.sign))
              report.direction.push({
                ...at,
                word: dir.word,
                keys: changes.map((c) => `${c.key} = ${+c.value.toFixed(4)}`),
              });
          }
        }
      }
  }
  report.judgments = [...judged].map(([sentence, where]) => ({ sentence, pages: [...new Set(where)] }));
  report.counts = {
    sentences: sentenceCount,
    figures: report.matched.length + report.unmatched.length + report.dates.length,
    matched: report.matched.length,
    unmatched: report.unmatched.length,
    directionChecked: directionCount,
    directionDisagreements: report.direction.length,
    datesNotInData: report.dates.length,
    judgments: report.judgments.length,
    pageErrors: report.errors.length,
  };
  report.ok = !report.errors.length && !report.unmatched.length && !report.direction.length;
  return report;
}

function toMarkdown(r) {
  const cell = (s) => String(s).replace(/\|/g, '\\|');
  const table = (head, rows) =>
    rows.length
      ? [
          `| ${head.join(' | ')} |`,
          `|${head.map(() => '---').join('|')}|`,
          ...rows.map((row) => `| ${row.map(cell).join(' | ')} |`),
        ].join('\n')
      : 'None.';
  const c = r.counts;
  return [
    `# Claim check: edition ${r.edition}, checked ${r.checked}`,
    '',
    `${r.ok ? 'PASS' : 'FAIL'}. ${c.sentences} sentences on ${r.pages.length} pages; ${c.figures} figures: ${c.matched} matched, ${c.unmatched} unmatched, ${c.datesNotInData} dates not in the data. ${c.directionChecked} direction words checked, ${c.directionDisagreements} disagree. ${c.judgments} sentences with a judgment and no figure.`,
    '',
    ...(r.errors.length
      ? [
          '## Pages that did not render',
          '',
          table(
            ['Page', 'Error'],
            r.errors.map((e) => [e.page, e.error])
          ),
          '',
        ]
      : []),
    '## Unmatched figures (errors)',
    '',
    table(
      ['Page', 'Figure', 'Sentence'],
      r.unmatched.map((u) => [u.page, u.figure, u.sentence])
    ),
    '',
    '## Direction words that disagree with the sign (errors)',
    '',
    table(
      ['Page', 'Word', 'Figure', 'Computed', 'Sentence'],
      r.direction.map((d) => [d.page, d.word, d.figure, d.keys.join('; '), d.sentence])
    ),
    '',
    '## Dates not in the data (warnings)',
    '',
    table(
      ['Page', 'Date', 'Reads as', 'Sentence'],
      r.dates.map((d) => [d.page, d.figure, d.date, d.sentence])
    ),
    '',
    '## Sentences with a judgment and no figure (for the agent)',
    '',
    table(
      ['Pages', 'Sentence'],
      r.judgments.map((j) => [j.pages.join(', '), j.sentence])
    ),
    '',
    `The ${c.matched} matched figures, each with the values it equals, are in claims.json.`,
    '',
  ].join('\n');
}

if (require.main === module) {
  const root = path.resolve(__dirname, '..');
  const args = process.argv.slice(2);
  const option = (name, fallback) => {
    const i = args.indexOf(name);
    if (i < 0) return fallback;
    if (!args[i + 1]) throw new Error(`${name} needs a value`);
    return args[i + 1];
  };
  const dist = path.resolve(option('--dist', path.join(root, 'dist')));
  const dataPath = path.resolve(option('--data', path.join(dist, 'data.json')));
  const out = path.resolve(option('--out', path.join(root, 'outputs', 'claim-check')));
  if (!fs.existsSync(path.join(dist, 'monitor.js'))) {
    console.error(`No built pages in ${dist}. Run npm run build first.`);
    process.exit(1);
  }
  const data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
  const scripts = scriptsIn(dist);
  const approvedAt = (scripts.monitor.match(/const APPROVED_AT = '(\d{4}-\d{2}-\d{2})'/) || [])[1] || '';
  const M = require(path.join(dist, 'metrics.js'));
  renderPages({ scripts, data })
    .then((pages) => {
      const report = checkClaims({ pages, data, M, approvedAt });
      fs.mkdirSync(out, { recursive: true });
      fs.writeFileSync(path.join(out, 'claims.json'), JSON.stringify(report, null, 2) + '\n');
      fs.writeFileSync(path.join(out, 'claims.md'), toMarkdown(report));
      // The text the check read, for the reviewer who sees only the pages and the data.
      fs.mkdirSync(path.join(out, 'pages'), { recursive: true });
      for (const [page, { html }] of Object.entries(pages))
        if (html)
          fs.writeFileSync(
            path.join(out, 'pages', `${page}.txt`),
            blocks(html, { chips: true }).join('\n') + '\n'
          );
      const c = report.counts;
      console.log(
        `Claim check ${report.ok ? 'passed' : 'FAILED'}: ${c.figures} figures in ${c.sentences} sentences; ${c.matched} matched, ${c.unmatched} unmatched; ${c.directionDisagreements} of ${c.directionChecked} direction words disagree; ${c.datesNotInData} dates not in the data (warning); ${c.judgments} judgment sentences for review. Report in ${path.relative(root, out) || out}.`
      );
      for (const e of report.errors) console.error(`  ${e.page} did not render: ${e.error}`);
      for (const u of report.unmatched)
        console.error(`  unmatched, ${u.page}: "${u.figure}" in "${u.sentence}"`);
      for (const d of report.direction)
        console.error(
          `  direction, ${d.page}: "${d.word}" beside ${d.figure}, but ${d.keys.join('; ')}: "${d.sentence}"`
        );
      process.exit(report.ok ? 0 : 1);
    })
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
}

module.exports = { checkClaims, toMarkdown, blocks, sentences, tokens, catalog, CONSTANTS };
