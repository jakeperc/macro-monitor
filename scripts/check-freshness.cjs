// Reads the edition the live site is serving and fails if its review date is too old. Run daily by
// .github/workflows/freshness.yml; editions are weekly, so a failure means a week was missed or an
// edition is waiting to be merged.
//
//   node scripts/check-freshness.cjs [--url <data.json URL>] [--max-days 9]
//
// The URL defaults to data.json at the address in site.config.json. reviewedAt is read from the
// deployed data.json, the same file the pages render from.
const fs = require('node:fs');
const path = require('node:path');

// Whole days from the review date to `now`, both read as UTC calendar dates.
function ageInDays(reviewedAt, now = Date.now()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(reviewedAt || '')) throw new Error(`not a review date: ${reviewedAt}`);
  const today = Date.parse(new Date(now).toISOString().slice(0, 10) + 'T00:00:00Z');
  return Math.round((today - Date.parse(reviewedAt + 'T00:00:00Z')) / 86400000);
}

async function main() {
  const args = process.argv.slice(2);
  const option = (name, fallback) => {
    const i = args.indexOf(name);
    return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
  };
  const config = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'site.config.json'), 'utf8'));
  const url = option('--url', String(config.siteUrl).replace(/\/$/, '') + config.basePath + 'data.json');
  const maxDays = Number(option('--max-days', '9'));
  const response = await fetch(url, { headers: { 'cache-control': 'no-cache' } });
  if (!response.ok) throw new Error(`${url} answered HTTP ${response.status}`);
  const data = await response.json();
  const days = ageInDays(data.reviewedAt);
  console.log(
    `Live edition ${data.edition}, reviewed ${data.reviewedAt}: ${days} days old (limit ${maxDays}).`
  );
  if (days > maxDays) {
    console.error(`The live edition is ${days} days old, more than ${maxDays}.`);
    process.exit(1);
  }
}

if (require.main === module)
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
module.exports = { ageInDays };
