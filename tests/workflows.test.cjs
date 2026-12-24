// The checks the workflows run, tested offline: the edition-branch allowlist and the live-age arithmetic.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { disallowed } = require('../scripts/check-edition-files.cjs');
const { ageInDays } = require('../scripts/check-freshness.cjs');

const config = (assetVersion, extra = {}) =>
  JSON.stringify({ basePath: '/', siteUrl: 'https://example.test', assetVersion, ...extra }, null, 2);

test('an edition branch may change only the edition files', () => {
  const edition = [
    'src/data.json',
    'src/scripts/monitor.js',
    'archive/editions/2026-11-28.json',
    'src/og-image.png',
    'src/og-image.json',
    'src/llms.txt.tpl',
    'last-run.md',
  ];
  assert.deepEqual(disallowed(edition), []);
  // Only the root run notes; the same name elsewhere is not an edition file.
  assert.deepEqual(disallowed(['docs/last-run.md']), ['docs/last-run.md']);
  assert.deepEqual(disallowed(['README.md', 'src/styles/style.css', 'archive/editions/x/y.json']), [
    'README.md',
    'src/styles/style.css',
    'archive/editions/x/y.json',
  ]);
});

test('site.config.json passes only when assetVersion is the one key that changed', () => {
  const only = (before, after) =>
    disallowed(['site.config.json'], { configBefore: before, configAfter: after });
  assert.deepEqual(only(config(20), config(21)), []);
  assert.deepEqual(only(config(20), config(20)), [], 'reformatting alone is no change');
  assert.equal(only(config(20), config(21, { basePath: '/x/' })).length, 1);
  assert.equal(only(config(20), config(21, { hubUrl: 'https://other.test' })).length, 1);
  assert.equal(only(config(20), '{ not json').length, 1);
  assert.equal(only(null, config(21)).length, 1, 'a config the base cannot show is a change');
});

test('the live edition age counts whole UTC days from the review date', () => {
  const at = (iso) => Date.parse(iso);
  assert.equal(ageInDays('2026-11-28', at('2026-11-28T23:59:00Z')), 0);
  assert.equal(ageInDays('2026-11-28', at('2026-12-07T00:01:00Z')), 9);
  assert.equal(ageInDays('2026-11-28', at('2026-12-08T12:00:00Z')), 10);
  assert.throws(() => ageInDays('28 Nov'), /not a review date/);
});
