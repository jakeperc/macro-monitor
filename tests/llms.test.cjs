const { test } = require('node:test');
const assert = require('node:assert/strict');
const metrics = require('../src/scripts/metrics.js');
const llms = require('../scripts/render-llms.cjs');
// The live data changes with every fetch, so tests on it check rules only; edition-specific branches are
// exercised on the frozen edition 5 fixture.
const live = require('../src/data.json');
const edition5 = require('./fixtures/edition-5.json');

// Characters are built from code points, never written as escapes: some editing tools decode an escape
// into the raw (even invisible) character on write.
const cp = (...codes) => String.fromCodePoint(...codes);

// The same addresses the build uses: the monitor's own host, and the author's site (the hub).
const config = require('../site.config.json');
const site = { origin: config.siteUrl.replace(/\/$/, '') + config.basePath, hubUrl: config.hubUrl };
const routes = ['', 'macro', 'stablecoins', 'policy', 'methodology'].map((slug) => ({
  slug,
  page: slug || 'overview',
}));

// Renders with the generator's warnings captured, so a test can assert on them.
function render(data) {
  const warnings = [];
  const original = console.warn;
  console.warn = (message) => warnings.push(String(message));
  try {
    return { ...llms.renderLlms({ data, routes, ...site }), warnings };
  } finally {
    console.warn = original;
  }
}

for (const [name, data] of [
  ['live data.json', live],
  ['edition 5 fixture', edition5],
]) {
  test(`${name}: llms.txt meets the portfolio validator contract, and nothing it quotes has left the page`, () => {
    const { text, warnings } = render(data);
    const lines = text.split('\n');
    assert.deepEqual(warnings, []);
    assert.ok(!/[^\x00-\x7f]/.test(text), 'ASCII only: the host sends .txt with no charset');
    assert.ok(Buffer.byteLength(text) <= llms.MAX_BYTES);
    assert.match(lines[0], /^# \S/);
    assert.equal(lines.filter((l) => /^# /.test(l)).length, 1);
    assert.match(lines[2], /^> \S/);
    assert.ok(!lines.some((l) => /^#{3,} /.test(l)), 'no headings deeper than H2');
    assert.ok(!/\{\{|_next\//.test(text));
    let section = null;
    for (const line of lines) {
      if (line.startsWith('## ')) section = line;
      else if (section && line.trim()) assert.match(line, /^- \[[^\]]+\]\([^)]+\)(: .+)?$/, section);
    }
    const links = [...text.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]);
    assert.ok(links.every((url) => /^https:\/\//.test(url)));
    // The author site's llms validator requires both: the hub's file and the dashboard's own page.
    assert.ok(links.includes('https://jakepercy.com/llms.txt'), 'links the hub');
    assert.ok(links.includes(site.origin), 'links the dashboard');
    assert.ok(!links.includes(site.origin + 'llms.txt'), 'the author link is the hub, not this file');
  });
}

test('the opening says who drafts the monitor and who approves it', () => {
  for (const data of [live, edition5]) {
    const { text } = render(data);
    assert.ok(
      text.includes(
        '**What it shows.** A research monitor on the backdrop for digital assets, drafted by Claude and approved for publication by Jake Percy.'
      )
    );
    assert.ok(!text.includes('A research monitor by Jake Percy'));
  }
});

test('the author link follows hubUrl, not the monitor address', () => {
  const text = llms.renderLlms({
    data: live,
    routes,
    origin: 'https://monitor.example.test/',
    hubUrl: 'https://hub.example.test/',
  }).text;
  assert.ok(text.includes('](https://hub.example.test/llms.txt): the author'));
  assert.ok(text.includes('](https://monitor.example.test/): the dashboard'));
});

test('an approval date from the deploy is stamped as given, and it fits the size cap', () => {
  const text = llms.renderLlms({ data: live, routes, ...site, approvedAt: '2026-12-05' }).text;
  assert.ok(
    text.includes(
      `Edition ${live.edition} (checked ${live.reviewedAt}): Drafted by Claude - approved for publication by Jake Percy on 2026-12-05.`
    )
  );
  assert.ok(Buffer.byteLength(text) <= llms.MAX_BYTES);
});

for (const [name, data] of [
  ['live data.json', live],
  ['edition 5 fixture', edition5],
]) {
  test(`${name}: the stamped block is dated by the data and carries every reading and policy item`, () => {
    const { text } = render(data);
    const m = metrics.calculate(data);
    const latest = [
      ...Object.values(data.series).map((s) => s.observations.at(-1)[0]),
      ...data.stablecoins.assets.map((a) => a.observations.at(-1)[0]),
      ...data.market.assets.map((a) => a.observations.at(-1)[0]),
    ]
      .sort()
      .at(-1);
    assert.ok(
      text.includes(
        `**Current state (data as of ${latest}; treat as stale after ${llms.STALE_AFTER_DAYS} days).**`
      )
    );
    assert.ok(
      text.includes(
        `Edition ${data.edition} (checked ${data.reviewedAt}): Drafted by Claude - not yet approved for publication.`
      ),
      'without an approval date the file says the edition is not yet approved'
    );
    // Built from parts, so a repository-wide grep for the retired review wording stays at zero.
    assert.ok(!new RegExp(['by', 'hand'].join(' '), 'i').test(text));
    assert.ok(text.includes(`Dollar liquidity is ${m.states.dollar}`));
    assert.ok(text.includes(`Stablecoin capital is ${m.states.stablecoin}`));
    assert.ok(text.includes(`Market risk is ${m.states.risk}`));
    assert.ok(text.includes(`The U.S. rulebook is ${m.states.policy}`));
    assert.ok(text.includes(`with ${m.policyEnvironment.confidence} confidence`));
    for (const p of data.policy) {
      const date =
        p.status === 'Final' ? `takes effect ${p.effectiveDate}` : `comments close ${p.commentDeadline}`;
      for (const part of [p.title, p.status, date, p.url]) assert.ok(text.includes(part), part);
    }
    assert.ok(
      text.includes('not the whole stablecoin market'),
      'the two-token universe is never the whole market'
    );
  });
}

test('edition 5 fixture lists a final rule, so the takes-effect branch is exercised', () => {
  const final = edition5.policy.find((p) => p.status === 'Final');
  assert.ok(final, 'the fixture has a final rule');
  assert.ok(
    render(edition5).text.includes(
      `${final.title} (${final.source}; Final; takes effect ${final.effectiveDate}`
    )
  );
});

test('bad data drops the stamped block and warns; it never throws', () => {
  const noEnvironment = structuredClone(live);
  delete noEnvironment.policyEnvironment;
  const noObservations = structuredClone(live);
  noObservations.series.WRESBAL.observations = [];
  for (const data of [noEnvironment, noObservations, { ...live, stablecoins: undefined }]) {
    const { text, lead, warnings } = render(data);
    assert.ok(!text.includes('**Current state'));
    assert.match(text, /^# Digital Asset Macro & Policy Monitor\n\n> /);
    assert.ok(lead.length > 100);
    assert.ok(
      warnings.some((w) => /skipped/.test(w)),
      warnings.join('\n')
    );
  }
});

test('an edition with no open proposals still reads cleanly', () => {
  const { text } = render({ ...live, policy: [] });
  assert.ok(text.includes('**Current state'));
  assert.ok(!text.includes('The page follows'));
  assert.ok(!/: \.|\(\s*\)/.test(text), 'no empty list left behind');
});

test('ASCII folding keeps the meaning of the characters the page uses', () => {
  const page =
    `annualized by ${cp(0x221a)}365, ${cp(0x2265)}1.5${cp(0xd7)}, ${cp(0x2264)}0.75${cp(0xd7)}, ` +
    `${cp(0x2212)}0.5% ${cp(0x2014)} ${cp(0x201c)}quoted${cp(0x201d)} ${cp(0xb7)} ` +
    `it${cp(0x2019)}s caf${cp(0xe9)}${cp(0xa0)}end`;
  assert.equal(
    llms.ascii(page),
    'annualized by sqrt(365), >=1.5x, <=0.75x, -0.5% - "quoted" - it\'s cafe end'
  );
});

test('a quoted passage the page no longer says is reported, and short quotes cannot shift the pairing', () => {
  const page = 'The page asks Is money getting easier? and says This sentence is still here.';
  const text = '"Yes", then "This sentence is still here." and "A sentence the page never says".';
  assert.deepEqual(llms.missingQuotes(text, page), ['A sentence the page never says']);
});

test('without scripts the page says what is missing, and links the evidence and the description', () => {
  const html = llms.noscriptHtml('/macro-monitor/');
  assert.match(html, /^<noscript>[\s\S]*<\/noscript>$/);
  // The page cannot work out its own age without its script, so the reader is asked to compare the dates.
  assert.ok(html.includes('compare its checked date with today’s'));
  assert.ok(html.includes('more than seven days old') && llms.STALE_AFTER_DAYS === 7);
  assert.ok(html.includes('<a href="/macro-monitor/data.json">the evidence file</a>'));
  assert.ok(html.includes('<a href="/macro-monitor/llms.txt">llms.txt</a>'));
  // It is the same on every page and in every edition: no date, and no claim that this one is out of date.
  assert.ok(!/\d{4}|historical|stale/i.test(html));
});

test('the file says what each series is and who supplies it, straight from data.json', () => {
  const { text } = render(live);
  for (const [id, series] of Object.entries(live.series)) {
    assert.ok(text.includes(`${id}: ${series.label}`), id);
    assert.ok(text.includes(series.source), series.source);
  }
  assert.ok(text.includes(live.stablecoins.source) && text.includes(live.market.source));
  assert.ok(text.includes(`mode ("${llms.ascii(live.mode)}")`), 'mode, folded to ASCII');
  assert.match(text, /audit \(changes: [^;]+; limitations: [^)]+\)/);
  // Without the two audit lists the clause that describes them goes too.
  assert.ok(!render({ ...live, audit: {} }).text.includes('limitations: the limits'));
});

test('the series the file ties to a signal are the ones that set it', () => {
  const states = (data) => metrics.calculate(data).states;
  const base = states(live);
  // Treasury cash, financial conditions and the real yield are shown but set no state.
  for (const id of ['WTREGEN', 'NFCI', 'DFII10']) {
    const data = structuredClone(live);
    data.series[id].observations = data.series[id].observations.map(([date, value]) => [
      date,
      value === null ? null : value * 3 + 7,
    ]);
    assert.deepEqual(states(data), base, `${id} should set no state`);
  }
  // Bank reserves (WRESBAL) set the dollar-liquidity state: a latest value above, then below, the
  // recent weeks moves it to Improving, then Restrictive.
  const dollar = (pick) => {
    const data = structuredClone(live);
    const rows = data.series.WRESBAL.observations;
    rows.at(-1)[1] = pick(...rows.slice(-6).map((row) => row[1]));
    return states(data).dollar;
  };
  assert.equal(
    dollar((...recent) => Math.max(...recent) + 1),
    'Improving'
  );
  assert.equal(
    dollar((...recent) => Math.min(...recent) - 1),
    'Restrictive'
  );
});
