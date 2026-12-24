// llms.txt for dist/: a short plain-text description of the monitor for AI readers.
//
// The pages carry their full text in their HTML. llms.txt is the short version: what the monitor is, how
// its four signals are read, what not to conclude from them, where the data is and what the current state
// was at the last edition.
//
// The prose is hand-written in src/llms.txt.tpl. What changes between editions (states, numbers, dates,
// the policy items, the data schema) is filled from the same data and the same calculation module the
// site uses, and stamped with the data's own date, never the build date. Every passage the file quotes
// from the page is checked against the page's source.
//
// Two rules shape the code:
//   1. This must never be the reason a build fails. A scheduled refresh runs npm run verify
//      (docs/AUTOMATION.md), so bad data drops the "Current state" paragraph and warns; it never throws.
//   2. Output is ASCII only. The host serves .txt with no charset header, so anything else arrives
//      garbled. A character with no plain equivalent is dropped, with a warning.
//
// The opening blockquote must equal this monitor's entry in the author site's llms index (summary, a
// space, caveat). That site's own validator compares them, and requires a link to the hub's own
// llms.txt (hubUrl in site.config.json), not to this monitor's.
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = (...parts) => fs.readFileSync(path.join(root, ...parts), 'utf8');
// The approval stamp, worded once for the page and this file.
const ReadingCopy = require(path.join(root, 'src', 'scripts', 'reading-copy.js'));
const warn = (message) => console.warn(`[llms] ${message}`);

// monitor.js shows its "Historical edition" notice once the check date (reviewedAt) is this many days old.
const STALE_AFTER_DAYS = 7;
// The author site's validator caps a dashboard's file at this size.
const MAX_BYTES = 10 * 1024;
const SIGNALS = 'dollar liquidity, stablecoin capital, market risk and the U.S. rulebook';
const HOW_TO_READ =
  'Each signal answers one question with a state, a plain answer and a direction; Tailwind, Neutral and Headwind "describe the backdrop for crypto, not advice; the rulebook is our judgment."';
// The Methodology page's definitions of the rulebook reading's confidence levels. The quote check
// below warns if the page rewords them.
const CONFIDENCE = {
  High: 'direct evidence with few unresolved measurement issues',
  Moderate: 'a supported reading with incomplete scope, timing or transmission',
  Low: 'an interpretation that depends on unverified mechanisms or portfolio-specific information',
};
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

// ---- ASCII folding ----------------------------------------------------------------------------
// The characters are built from code points, not written as escapes or raw characters: some editing
// tools turn an escape into the raw character on write, and a raw no-break or zero-width space is
// invisible in source, so it would quietly change what a character class matches.
const cp = (...codes) => String.fromCodePoint(...codes);
const oneOf = (...codes) => new RegExp(`[${cp(...codes)}]`, 'g');
const around = (...codes) => new RegExp(`\\s*[${cp(...codes)}]\\s*`, 'g');
const FOLD = [
  [oneOf(0x2018, 0x2019, 0x201a, 0x2032), "'"],
  [oneOf(0x201c, 0x201d, 0x201e, 0x2033), '"'],
  [around(0x2014, 0x2015), ' - '],
  [oneOf(0x2010, 0x2011, 0x2012, 0x2013, 0x2212), '-'],
  [oneOf(0x2026), '...'],
  [around(0x00b7), ' - '],
  [oneOf(0x2192), '->'],
  [oneOf(0x2265), '>='],
  [oneOf(0x2264), '<='],
  [oneOf(0x00d7), 'x'],
  [new RegExp(`${cp(0x221a)}(\\d+)`, 'g'), 'sqrt($1)'],
  [oneOf(0x2248), '~'],
  [oneOf(0x00b1), '+/-'],
  [oneOf(0x20ac), 'EUR '],
  [oneOf(0x00a3), 'GBP '],
  [oneOf(0x00a0, 0x2007, 0x2009, 0x202f), ' '],
  [oneOf(0x200b, 0x200c, 0x200d, 0xfeff, 0xfe0f), ''],
];
const COMBINING_MARKS = new RegExp(`[${cp(0x0300)}-${cp(0x036f)}]`, 'g');
// Returns the folded text and the characters that had no plain equivalent and were dropped.
function fold(value) {
  let out = String(value ?? '');
  for (const [pattern, plain] of FOLD) out = out.replace(pattern, plain);
  out = out.normalize('NFKD').replace(COMBINING_MARKS, '');
  const lost = [...new Set(out.match(/[^\x00-\x7f]/g) || [])];
  return { text: out.replace(/[^\x00-\x7f]/g, ''), lost };
}
const ascii = (value) => fold(value).text;
const collapse = (value) => ascii(value).replace(/\s+/g, ' ').trim();

// ---- values read from the data ----------------------------------------------------------------
const isDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
// These mirror the formatters in monitor.js, so a number reads the same here as on the page.
const pct = (n, digits = 1) => (n > 0 ? '+' : n < 0 ? '-' : '') + Math.abs(n).toFixed(digits) + '%';
const bn = (n) => '$' + (n / 1e9).toFixed(1) + 'bn';
const signedBn = (n) => (n < 0 ? '-' : '+') + bn(Math.abs(n));
const keys = (object, what) => {
  if (!object || typeof object !== 'object') throw new Error(`data.json has no ${what}`);
  return Object.keys(object).join(', ');
};
const strings = (value) =>
  typeof value === 'string'
    ? [value]
    : value && typeof value === 'object'
      ? Object.values(value).flatMap(strings)
      : [];

// One bad value must not take the build down: report it and use the fallback.
function safe(label, make, fallback = '') {
  try {
    return make();
  } catch (error) {
    warn(`${label} skipped - ${error.message}`);
    return fallback;
  }
}

// Every state of one signal with its plain answer and direction, from the tables the page uses.
function statesSentence(metrics, id) {
  const list = Object.keys(metrics.DIRECTIONS[id])
    .map((state) => `${state} -> ${metrics.ANSWERS[id][state]}, ${metrics.DIRECTIONS[id][state]}`)
    .join('; ');
  return `States: ${list}.`;
}

// What a top-level field means when its name alone would mislead. fetch-data.cjs sets `through` to its
// cutoff (today, or --through), which is not the latest observation: sources end on their own dates.
// `mode` is shown by its own value, which is the edition's label.
const FIELD_NOTES = {
  through: () => 'the date retrieval was cut off at',
  mode: (data) => `"${collapse(data.mode)}"`,
};

// The shape of data.json, read from the file itself so it cannot drift.
function schemaLine(data) {
  const scalars = Object.keys(data)
    .filter((key) => typeof data[key] !== 'object')
    .map((key) => (FIELD_NOTES[key] ? `${key} (${FIELD_NOTES[key](data)})` : key));
  const shared = Object.keys(data.stablecoins).filter((key) => key !== 'assets' && key in data.market);
  // docs/DATA-MAINTENANCE.md and docs/AUTOMATION.md log each edition's changes, one line each, in
  // audit.changes; audit.limitations holds the limits the edition states. Described only if both exist.
  const audit =
    Array.isArray(data.audit?.changes) && Array.isArray(data.audit?.limitations)
      ? 'audit (changes: a one-line log of edition changes; limitations: the limits the edition states)'
      : 'audit';
  return [
    `JSON with ${scalars.join(', ')}`,
    `series, each with ${keys(Object.values(data.series ?? {})[0], 'series entry')}`,
    `stablecoins and market, each with ${shared.join(', ')} and assets that have ${keys(data.stablecoins.assets[0], 'stablecoin asset')}`,
    `policy (items with ${keys(data.policy[0], 'policy item')})`,
    `policyEnvironment (${keys(data.policyEnvironment, 'policyEnvironment')})`,
    audit,
  ].join('; ');
}

// What each series is and who supplies it, from the label and source fields in data.json, grouped by source.
function sourcesSentence(data) {
  const need = (value, what) => {
    if (!value) throw new Error(`data.json has no ${what}`);
    return value;
  };
  const bySource = new Map();
  for (const [id, series] of Object.entries(data.series)) {
    const source = need(series.source, `source for ${id}`);
    bySource.set(source, [
      ...(bySource.get(source) || []),
      `${id}: ${need(series.label, `label for ${id}`)}`,
    ]);
  }
  const names = (group) => group.assets.map((a) => a.symbol).join(' and ');
  const parts = [...bySource].map(([source, list]) => `${source} (${list.join(', ')})`);
  parts.push(`${need(data.stablecoins.source, 'stablecoins source')} (${names(data.stablecoins)} supply)`);
  parts.push(`${need(data.market.source, 'market source')} (${names(data.market)} prices)`);
  return `Sources: ${parts.join('; ')}.`;
}

// The stamped block. It is dated by the data (the latest observation), never by the build. approvedAt is
// the date the edition was approved for publication (APPROVED_AT), or empty when it has not been.
function currentState(data, metrics, approvedAt) {
  const m = metrics.calculate(data);
  const latest = (rows) => rows.at(-1)[0];
  const asOf = [
    ...Object.values(data.series).map((s) => latest(s.observations)),
    ...data.stablecoins.assets.map((a) => latest(a.observations)),
    ...data.market.assets.map((a) => latest(a.observations)),
  ]
    .sort()
    .at(-1);
  if (!isDate(asOf) || !isDate(data.reviewedAt)) throw new Error('unexpected dates');

  const reading = (id) => `${m.states[id]} (answer "${m.answers[id]}", direction ${m.directions[id]})`;
  const stable = data.stablecoins.assets.map((a) => a.symbol).join(' + ');
  const tally = metrics.tally(m.directions);
  const tallyText = ['Tailwind', 'Neutral', 'Headwind']
    .filter((k) => tally[k])
    .map((k) => `${tally[k]} ${k.toLowerCase()}${tally[k] === 1 ? '' : 's'}`)
    .join(', ');
  // The ratio of the latest window to the one before; the first mention says so, the rest follow.
  const swings = m.prices
    .map(
      (p, i) =>
        `from ${p.previousVol.toFixed(0)}% to ${p.currentVol.toFixed(0)}% for ${p.symbol} (${(p.currentVol / p.previousVol).toFixed(2)}x${i === 0 ? ' the earlier level' : ''})`
    )
    .join(' and ');
  const confidence = CONFIDENCE[m.policyEnvironment.confidence];
  // A final rule carries the date it takes effect; a proposal, the date comments close.
  const proposals = data.policy
    .map(
      (p) =>
        `${p.title} (${[p.source, p.status, p.status === 'Final' ? `takes effect ${p.effectiveDate}` : `comments close ${p.commentDeadline}`, p.url].join('; ')})`
    )
    .join('; ');

  const lines = [
    `**Current state (data as of ${asOf}; treat as stale after ${STALE_AFTER_DAYS} days).** Edition ${data.edition} (checked ${data.reviewedAt}): ${ReadingCopy.stamp(approvedAt)}. The date above is the latest observation in any source; the page's ${STALE_AFTER_DAYS} days run from the end of the day the edition was checked (UTC), after which it shows a "Historical edition" notice. Computed from data.json with the page's own calculation module.`,
    `Dollar liquidity is ${reading('dollar')}: bank reserves at the Fed (weekly average dated ${m.reserveDate}) were $${(m.reserve / 1e6).toFixed(3)}tn, a change of ${signedBn(m.reserveWeek * 1e6)} (${pct(m.reserveWeekPct)}) over one week and ${pct(m.reserve4w)} over four weeks; reserves cover only part of the funding system.`,
    `Stablecoin capital is ${reading('stablecoin')}: ${stable} circulating supply, counted at $1 face value (two tokens, not the whole stablecoin market), was ${bn(m.supplyNow)} on ${m.stableDate}, a change of ${pct(m.stable30, 2)} over 30 days.`,
    `Market risk is ${reading('risk')}: annualized volatility of daily prices (the latest 30 daily log returns to ${m.prices[0].date}, 00:00 UTC, against the 30 before) moved ${swings}; price swings only, not leverage or market depth.`,
    `The U.S. rulebook is ${reading('policy')} with ${m.policyEnvironment.confidence} confidence${confidence ? ` ("${confidence}")` : ''}, an editorial judgment and not a measurement; its summary: "${collapse(m.policyEnvironment.summary)}"`,
    `The three computed readings tally as ${tallyText}: a count of directions, not a score.`,
  ];
  // An edition with no open proposals is valid; it simply has nothing to list.
  if (data.policy.length) {
    lines.push(
      `The page follows ${WORDS[data.policy.length] ?? data.policy.length} U.S. proposals and final rules, each with its status and its comment-close or effective date: ${proposals}.`
    );
  }
  if (asOf > data.reviewedAt) {
    lines.push('Observations run past the date the edition was checked, and the page says so.');
  }
  return lines.join('\n');
}

// ---- checks that warn and never throw ----------------------------------------------------------
// Everything the page itself says: its script, its HTML shell and the strings in the data file.
function pageText(data) {
  const shell = read('src', 'index.html')
    .replace(/<[^>]+>/g, '')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
  return [
    read('src', 'scripts', 'monitor.js'),
    read('src', 'scripts', 'reading-copy.js'),
    shell,
    ...strings(data),
  ].join('\n');
}

// Quoted passages of 12 characters or more that the page does not contain. Every quote is matched as a
// pair first and filtered by length after, so an opening quote is never paired with the next closing one.
function missingQuotes(text, corpus) {
  const page = collapse(corpus);
  return [...text.matchAll(/"([^"\n]*)"/g)]
    .map((match) => match[1])
    .filter((quote) => quote.length >= 12 && !page.includes(collapse(quote)));
}

// What the hand-written template can no longer promise: a page it has no line for, an anchor that is not
// an id on the page, or a staleness rule that is not the one monitor.js applies (N days after the end of
// the review day in UTC, not after the latest observation).
function driftWarnings(template, routes) {
  const script = read('src', 'scripts', 'monitor.js');
  const found = [];
  for (const route of routes) {
    const link = `{{site}}${route.slug ? route.slug + '/' : ''}`;
    if (!template.includes(`](${link})`))
      found.push(`src/llms.txt.tpl has no line for the ${route.page} page`);
  }
  const anchors = new Set([...template.matchAll(/(?:^|[\s(/])#([a-z][a-z-]+)/g)].map((match) => match[1]));
  for (const id of anchors) {
    const there = [`id="${id}"`, ...['"', "'", '`'].map((quote) => `#${id}${quote}`)];
    if (!there.some((needle) => script.includes(needle)))
      found.push(`#${id} is no longer an anchor in src/scripts/monitor.js`);
  }
  const staleRule = new RegExp(
    `Date\\.now\\(\\)\\s*-\\s*Date\\.parse\\(\\s*data\\.reviewedAt\\s*\\+\\s*'T23:59:59Z'\\s*\\)\\s*>\\s*${STALE_AFTER_DAYS}\\s*\\*\\s*86400000`
  );
  if (!staleRule.test(script)) {
    found.push(
      `monitor.js no longer marks an edition historical ${STALE_AFTER_DAYS} days after the end of reviewedAt (UTC)`
    );
  }
  return found;
}

// ---- output -----------------------------------------------------------------------------------
/*
 * data: the parsed src/data.json. routes: the list build.cjs builds pages from (used only to check that
 * the template has a line for each). origin is this monitor's address; hubUrl is the author's site,
 * whose llms.txt the Related section links. The monitor has its own host, so the two differ.
 * approvedAt is the edition's approval date from APPROVED_AT, or empty.
 * Returns { text, lead }: the file, and the opening summary that the author site's index must match.
 */
function renderLlms({ data, routes = [], origin, hubUrl, approvedAt = '' }) {
  const metrics = require(path.join(root, 'src', 'scripts', 'metrics.js'));
  const template = read('src', 'llms.txt.tpl');
  const values = {
    site: origin,
    hub: `${String(hubUrl).replace(/\/$/, '')}/llms.txt`,
    signals: SIGNALS,
    howToRead: HOW_TO_READ,
    dollarStates: safe('dollar states', () => statesSentence(metrics, 'dollar')),
    stablecoinStates: safe('stablecoin states', () => statesSentence(metrics, 'stablecoin')),
    riskStates: safe('risk states', () => statesSentence(metrics, 'risk')),
    policyStates: safe('policy states', () => statesSentence(metrics, 'policy')),
    schema: safe('data schema', () => schemaLine(data), 'Every observation the page draws, as JSON'),
    sources: safe('sources', () => sourcesSentence(data)),
    current: safe('current state', () => currentState(data, metrics, approvedAt)),
  };
  const filled = template.replace(/\{\{(\w+)\}\}/g, (all, key) => (key in values ? values[key] : all));
  const { text: folded, lost } = fold(filled);
  const text =
    folded
      .replace(/ {2,}/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/\s+$/, '') + '\n';

  const open = text.match(/\{\{\w+\}\}/);
  if (open) warn(`unresolved placeholder ${open[0]}`);
  if (lost.length)
    warn(
      `dropped characters with no plain equivalent: ${lost.map((c) => 'U+' + c.codePointAt(0).toString(16)).join(' ')}`
    );
  const bytes = Buffer.byteLength(text);
  if (bytes > MAX_BYTES) warn(`llms.txt is ${bytes} bytes; the validator's cap is ${MAX_BYTES}`);
  safe('quote check', () => {
    for (const quote of missingQuotes(text, pageText(data))) {
      warn(`src/llms.txt.tpl quotes a passage that is no longer on the page:\n  "${quote.slice(0, 120)}"`);
    }
    for (const message of driftWarnings(template, routes)) warn(message);
  });

  const lead = (text.match(/^> (.+)$/m) || [])[1] || '';
  return { text, lead };
}

// The <noscript> notice that every page carries. The page's text is in its HTML, so the notice says only
// what is missing without scripts: charts that respond, and the warning that an edition is out of date.
function noscriptHtml(basePath) {
  return [
    '<noscript>',
    '<p class="notice">JavaScript is off. Every page can still be read, but the charts do not respond and no notice appears when an edition is more than seven days old, so compare its checked date with today’s. ' +
      `The observations are in <a href="${basePath}data.json">the evidence file</a>, and a plain-text description of this monitor is at <a href="${basePath}llms.txt">llms.txt</a>.</p>`,
    '</noscript>',
  ].join('\n');
}

module.exports = { renderLlms, noscriptHtml, ascii, missingQuotes, STALE_AFTER_DAYS, MAX_BYTES };
