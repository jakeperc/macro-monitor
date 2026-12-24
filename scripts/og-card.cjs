// Writes src/og-image.png, the picture LinkedIn and other sites show when the monitor is shared.
// Run once per edition, after the narrative is reviewed:
//   npm run og
// The four readings on the card are computed from src/data.json with the page's own calculation
// module, so the card can never disagree with the page. Python with Pillow draws the PNG (see
// scripts/make-og.py); the PNG is committed, so the site build itself never needs Python.
// src/og-image.json records which edition the picture shows; verify warns when it is out of date.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const M = require('../src/scripts/metrics.js');

const root = path.resolve(__dirname, '..');
const data = JSON.parse(fs.readFileSync(path.join(root, 'src', 'data.json'), 'utf8'));
const config = JSON.parse(fs.readFileSync(path.join(root, 'site.config.json'), 'utf8'));
const m = M.calculate(data);
// The address printed on the card, from the same config the build uses, without scheme or trailing slash.
const address = (String(config.siteUrl).replace(/\/$/, '') + config.basePath)
  .replace(/^https?:\/\//, '')
  .replace(/\/$/, '');

const minus = '−';
const pct = (n, d = 1) => (n > 0 ? '+' : n < 0 ? minus : '') + Math.abs(n).toFixed(d) + '%';
const bn = (n) => '$' + (n / 1e9).toFixed(1) + 'bn';
const dateFull = (d) =>
  new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
const finals = data.policy.filter((p) => p.status === 'Final').length;

const card = {
  edition: data.edition,
  reviewedAt: data.reviewedAt,
  stamp: `Edition ${data.edition}, ${dateFull(data.reviewedAt)}`,
  // The page's stamp names the approval date; the card is drawn before the merge, so it states the rule.
  note: 'Drafted by Claude, approved by Jake Percy before publication.',
  url: address,
  // figure: the lines under each answer. measured: whether the reading holds a ring on the ribbon.
  readings: [
    {
      question: 'Is money getting easier?',
      answer: m.answers.dollar,
      direction: m.directions.dollar,
      figure: [`Reserves $${(m.reserve / 1e6).toFixed(3)}tn`, `${pct(m.reserve4w)} in four weeks`],
      measured: true,
    },
    {
      question: 'Are dollars moving onchain?',
      answer: m.answers.stablecoin,
      direction: m.directions.stablecoin,
      figure: [`USDT + USDC ${bn(m.supplyNow)}`, `${pct(m.stable30, 2)} in 30 days`],
      measured: true,
    },
    {
      question: 'Are markets calm?',
      answer: m.answers.risk,
      direction: m.directions.risk,
      figure: [
        '30-day volatility',
        `BTC ${m.prices[0].currentVol.toFixed(0)}%, ETH ${m.prices[1].currentVol.toFixed(0)}%`,
      ],
      measured: true,
    },
    {
      question: 'Are the rules getting clearer?',
      answer: m.answers.policy,
      direction: m.directions.policy,
      figure: [
        `${finals} final rule${finals === 1 ? '' : 's'}, ${data.policy.length - finals} proposed`,
        'Our judgment',
      ],
      measured: false,
    },
  ],
};

const spec = path.join(root, 'src', 'og-image.json');
fs.writeFileSync(spec, JSON.stringify(card, null, 2) + '\n');
const python = process.platform === 'win32' ? 'python' : 'python3';
const run = spawnSync(python, ['-I', path.join(__dirname, 'make-og.py'), spec], { stdio: 'inherit' });
if (run.error || run.status !== 0) {
  console.error('make-og.py failed; src/og-image.png was not updated. Needs Python 3 with Pillow.');
  process.exit(1);
}
console.log(`og-image.png drawn for edition ${data.edition} (${data.reviewedAt}).`);
