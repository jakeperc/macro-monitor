// The issuer-neutrality lint (scripts/lint-neutral.cjs): a comparison or attribution word in a sentence
// that names an issuer or its token fails; the same word without a name, or an allow-listed sentence,
// passes. The rendered pages, for the frozen edition 5 and for the live data, must pass.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { lintNeutral, dataStrings } = require('../scripts/lint-neutral.cjs');
const { renderPages } = require('../scripts/render-pages.cjs');
const { blocks } = require('../scripts/check-claims.cjs');
const { edition5, live, renderLive } = require('./editions.cjs');

const doc = (text, where = 'page stablecoins') => [{ where, text }];
const words = (text) => lintNeutral(doc(text)).hits.map((h) => h.word);

test('attribution and ranking words beside an issuer or token fail', () => {
  assert.deepEqual(words('USDT accounts for most of the 30-day decline and USDC for the rest.'), [
    'accounts for',
  ]);
  assert.deepEqual(words('About 70% of the net decline came from USDC.'), ['came from']);
  assert.deepEqual(words('See which issuer is behind the change at Tether and Circle.'), [
    'behind the change',
  ]);
  assert.deepEqual(words('USDT + USDC supply and which issuer drove the change'), ['drove/driving']);
  assert.deepEqual(words("Tether's report is a further-diligence resource, not a full audit."), [
    'not a completed/full audit',
    'further-diligence',
  ]);
  assert.deepEqual(words('Only Paxos publishes a schedule.'), ['only']);
});

test('the same words without an issuer or token pass, and so do plain per-token figures', () => {
  assert.deepEqual(words('Only the 30-day change sets the state.'), []);
  assert.deepEqual(words('Supply fell over 30 days, driving the state to Contracting.'), []);
  assert.deepEqual(words('USDT −$7.1bn and USDC −$2.0bn over 30 days.'), []);
  assert.deepEqual(words('Over 30 days it fell at both issuers, USDT by $7.1bn and USDC by $2.0bn.'), []);
  assert.deepEqual(words('A circle is only a shape.'), [], 'names are case-sensitive');
});

test('an allow-listed sentence passes, and an entry that matches nothing is reported', () => {
  const allow = [
    { where: /page stablecoins/, sentence: 'Only USDT and USDC', reason: 'scope statement' },
    { where: /page policy/, sentence: 'never matches', reason: 'stale' },
  ];
  const { hits, unusedAllow } = lintNeutral(doc('Only USDT and USDC are counted.'), allow);
  assert.deepEqual(hits, []);
  assert.deepEqual(
    unusedAllow.map((a) => a.sentence),
    ['never matches']
  );
  assert.equal(lintNeutral(doc('Only USDT and USDC are counted.', 'page policy'), allow).hits.length, 1);
});

test('data.json strings are read with their paths, and URLs are skipped', () => {
  const found = dataStrings({ policy: [{ why: 'x', url: 'https://example.com/USDT-only' }] });
  assert.deepEqual(found, [{ where: 'src/data.json.policy[0].why', text: 'x' }]);
});

for (const [name, { data }, pagesFor] of [
  ['edition 5', edition5, () => renderPages({ ...edition5, now: Date.parse('2026-11-30T12:00:00Z') })],
  ['live edition', live, renderLive],
]) {
  test(`${name}: the rendered pages and data.json strings pass`, async (t) => {
    const pages = await pagesFor(t);
    if (!pages) return;
    const docs = Object.entries(pages).map(([page, { html, error }]) => {
      assert.equal(error, null, page);
      return { where: `page ${page}`, text: blocks(html, { chips: true }).join('\n') };
    });
    const { hits } = lintNeutral([...docs, ...dataStrings(data)]);
    assert.deepEqual(
      hits.map((h) => `${h.where}: ${h.word}: ${h.sentence}`),
      []
    );
  });
}
