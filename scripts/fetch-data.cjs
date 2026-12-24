// Retrieves the observation record for a new edition from the primary sources and
// writes src/data.json. It never estimates, interpolates or advances the review date.
// After running it, reread every conclusion in src/scripts/monitor.js against the new
// numbers, then set reviewedAt in src/data.json. The page shows a notice until you do.
//
//   npm run fetch                             full refresh through today
//   npm run fetch -- --through 2026-09-13     drop observations after a date (rebuild an earlier edition)
//   npm run fetch -- --dry-run                report without writing
//
// Sources (all free, no API key): FRED CSV exports and series pages for release dates,
// DefiLlama stablecoin histories, CoinGecko daily prices. The sections listed in EDITORIAL
// (policy items, the policy environment reading and the audit log) are editorial, written each edition, and
// carried over unchanged.
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const target = path.join(root, 'src', 'data.json');
const DAY = 86400000;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);

const config = {
  fredMonths: 36, // rolling history for the four macro charts
  stablecoinDays: 365, // matched daily USDT + USDC history
  priceDays: 90, // daily BTC and ETH prices; the volatility comparison needs 61
};
const SERIES = {
  WRESBAL: {
    label: 'Reserve balances',
    source: 'Federal Reserve Board via FRED',
    unit: 'Millions of USD',
    frequency: 'Weekly average, ending Wednesday',
  },
  WTREGEN: {
    label: 'Treasury General Account',
    source: 'Federal Reserve Board via FRED',
    unit: 'Millions of USD',
    frequency: 'Weekly average, ending Wednesday',
  },
  NFCI: {
    label: 'Financial conditions',
    source: 'Federal Reserve Bank of Chicago via FRED',
    unit: 'Index',
    frequency: 'Weekly, ending Friday',
  },
  DFII10: {
    label: '10-year real Treasury yield',
    source: 'Federal Reserve Board via FRED',
    unit: 'Percent',
    frequency: 'Daily',
  },
};
const STABLECOINS = [
  { id: '1', symbol: 'USDT' },
  { id: '2', symbol: 'USDC' },
];
const MARKET = [
  { id: 'bitcoin', symbol: 'BTC' },
  { id: 'ethereum', symbol: 'ETH' },
];
const MONTHS = {
  Jan: '01',
  Feb: '02',
  Mar: '03',
  Apr: '04',
  May: '05',
  Jun: '06',
  Jul: '07',
  Aug: '08',
  Sep: '09',
  Oct: '10',
  Nov: '11',
  Dec: '12',
};

// ---- parsers (exported for tests) ----
function parseFredCsv(text) {
  const lines = text.trim().split(/\r?\n/);
  const header = lines.shift();
  if (!/^observation_date,/.test(header)) throw new Error('Unexpected FRED CSV header: ' + header);
  return lines.map((line) => {
    const [date, value] = line.split(',');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Bad FRED row: ' + line);
    return [date, value === '.' || value === '' || value === undefined ? null : Number(value)];
  });
}
function parseFredUpdated(html) {
  const m = html.match(/series-meta-updated-date[^>]*>\s*([A-Z][a-z]{2}) (\d{1,2}), (\d{4})/);
  return m && MONTHS[m[1]] ? `${m[3]}-${MONTHS[m[1]]}-${m[2].padStart(2, '0')}` : null;
}
// Keep only 00:00 UTC points (drops the live intraday tail) and nothing after the cutoff.
function dailyPoints(pairs, through) {
  return pairs
    .filter(([ts]) => ts % DAY === 0)
    .map(([ts, v]) => [iso(ts), v])
    .filter(([d]) => d <= through);
}
function checkDaily(rows, label) {
  for (let i = 1; i < rows.length; i++) {
    if (Date.parse(rows[i][0]) - Date.parse(rows[i - 1][0]) !== DAY)
      throw new Error(`${label}: gap between ${rows[i - 1][0]} and ${rows[i][0]}`);
  }
}
// Hand-written sections of data.json. A fetch never creates or edits them.
const EDITORIAL = ['policy', 'policyEnvironment', 'audit'];
function carryEditorial(previous) {
  const carried = {};
  for (const key of EDITORIAL) {
    if (previous?.[key] === undefined)
      throw new Error(`Previous data.json has no "${key}" section; add it before fetching`);
    carried[key] = previous[key];
  }
  return carried;
}
// One observation per line keeps diffs readable once the project is on GitHub.
function serialize(edition) {
  return (
    JSON.stringify(edition, null, 2).replace(/\[\s+("\d{4}-\d{2}-\d{2}"),\s+([^\]\s]+)\s+\]/g, '[$1, $2]') +
    '\n'
  );
}

// ---- retrieval ----
async function get(url, type = 'text', attempt = 1) {
  const res = await fetch(url, {
    headers: {
      'user-agent': 'jakepercy-macro-monitor/2.2 (edition fetch)',
      accept: type === 'json' ? 'application/json' : 'text/csv,text/plain,text/html',
    },
  });
  if (res.status === 429 && attempt <= 4) {
    const wait = attempt * 15000;
    console.warn(`429 from ${new URL(url).host}; waiting ${wait / 1000}s`);
    await new Promise((r) => setTimeout(r, wait));
    return get(url, type, attempt + 1);
  }
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
  return type === 'json' ? res.json() : res.text();
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (name) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const dryRun = args.includes('--dry-run');
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const through = opt('--through') || today;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(through) || through > today)
    throw new Error('--through must be an ISO date no later than today');

  const previous = JSON.parse(fs.readFileSync(target, 'utf8'));
  const retrievedAt = now.toISOString();
  const fredStart = iso(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - config.fredMonths, 1));

  const series = {};
  for (const [id, meta] of Object.entries(SERIES)) {
    const url = `https://fred.stlouisfed.org/series/${id}`;
    const downloadUrl = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}&cosd=${fredStart}`;
    const rows = parseFredCsv(await get(downloadUrl)).filter(([d]) => d <= through);
    while (rows.length && rows.at(-1)[1] === null) rows.pop(); // a trailing "." is not an observation yet
    if (rows.length < 2) throw new Error(`${id}: too few observations`);
    let releasedAt = parseFredUpdated(await get(url));
    const prev = previous.series?.[id];
    if (prev?.releasedAt && prev.observations.at(-1)[0] === rows.at(-1)[0]) releasedAt = prev.releasedAt; // unchanged series keep the release date already recorded
    series[id] = { ...meta, url, downloadUrl, releasedAt, retrievedAt, observations: rows };
    console.log(
      `${id}: ${rows.length} observations ${rows[0][0]} to ${rows.at(-1)[0]}, released ${releasedAt ?? 'unknown'}`
    );
  }

  const stableAssets = [];
  for (const coin of STABLECOINS) {
    const url = `https://stablecoins.llama.fi/stablecoincharts/all?stablecoin=${coin.id}`;
    const chart = await get(url, 'json');
    const rows = chart
      .map((r) => [iso(Number(r.date) * 1000), Number(r.totalCirculating?.peggedUSD)])
      .filter(([d, v]) => d <= through && Number.isFinite(v) && v > 0)
      .slice(-config.stablecoinDays);
    checkDaily(rows, coin.symbol);
    stableAssets.push({ id: coin.id, symbol: coin.symbol, url, observations: rows });
  }
  const stableDates = stableAssets.map((a) => a.observations.map((r) => r[0]).join());
  if (stableDates.some((d) => d !== stableDates[0]))
    throw new Error('USDT and USDC histories do not cover the same dates');
  console.log(
    `Stablecoins: ${stableAssets[0].observations.length} matched daily observations through ${stableAssets[0].observations.at(-1)[0]}`
  );

  const marketAssets = [];
  for (const asset of MARKET) {
    const url = `https://api.coingecko.com/api/v3/coins/${asset.id}/market_chart?vs_currency=usd&days=${config.priceDays + 10}&interval=daily`;
    const json = await get(url, 'json');
    const rows = dailyPoints(json.prices, through).slice(-config.priceDays);
    checkDaily(rows, asset.symbol);
    marketAssets.push({ id: asset.id, symbol: asset.symbol, url, observations: rows });
  }
  if (marketAssets.some((a) => a.observations.at(-1)[0] !== marketAssets[0].observations.at(-1)[0]))
    throw new Error('BTC and ETH histories end on different dates');
  console.log(
    `Prices: ${marketAssets[0].observations.length} daily observations through ${marketAssets[0].observations.at(-1)[0]}`
  );

  const edition = {
    edition: previous.edition,
    reviewedAt: previous.reviewedAt,
    retrievedAt,
    through,
    mode: previous.mode,
    series,
    stablecoins: { ...previous.stablecoins, retrievedAt, assets: stableAssets },
    market: { ...previous.market, retrievedAt, assets: marketAssets },
    ...carryEditorial(previous),
  };

  // Run the site's own validation and calculations before writing anything.
  const metrics = require(path.join(root, 'src', 'scripts', 'metrics.js'));
  const m = metrics.calculate(edition);
  const d = m.directions;
  console.log(
    `Computed states: dollar liquidity ${m.dollarState} (${d.dollar}), stablecoin capital ${m.stableState} (${d.stablecoin}), market risk ${m.risk} (${d.risk})`
  );
  console.log(
    `Editorial, carried over: U.S. policy environment ${m.policyEnvironment.state} (${d.policy}), ${m.policyEnvironment.confidence} confidence`
  );
  if (through > previous.reviewedAt)
    console.log(
      `Observations now run past the reviewed narrative (${previous.reviewedAt}). Reread src/scripts/monitor.js, then set reviewedAt.`
    );
  if (dryRun) return console.log('Dry run: src/data.json not written.');
  fs.writeFileSync(target, serialize(edition));
  console.log(`Wrote ${path.relative(root, target)}.`);
}

if (require.main === module)
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
module.exports = {
  parseFredCsv,
  parseFredUpdated,
  dailyPoints,
  checkDaily,
  serialize,
  carryEditorial,
  EDITORIAL,
};
