// The Federal Register check's matching rules, offline. The records below are made-up stand-ins with the
// shape of the API's JSON, not real documents; npm run check-policy reads the real ones.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { checkItem, titleMatches } = require('../scripts/check-policy.cjs');
const live = require('../src/data.json');

const proposal = {
  id: 'example',
  status: 'Proposed',
  source: 'SEC',
  title: 'Example Custody Rules',
  publishedAt: '2026-10-06',
  commentDeadline: '2026-12-07',
};
const record = {
  document_number: '2026-00001',
  type: 'Proposed Rule',
  title: 'Example Custody Rules',
  agencies: [{ name: 'Securities and Exchange Commission' }],
  publication_date: '2026-10-06',
  comments_close_on: '2026-12-07',
  effective_on: null,
};

test('a matching record passes', () => {
  assert.deepEqual(checkItem(proposal, record).problems, []);
});

test('a wrong stage, date, agency or title is reported', () => {
  const problems = (item, fr) =>
    checkItem({ ...proposal, ...item }, { ...record, ...fr }).problems.join('\n');
  assert.match(problems({}, { type: 'Rule' }), /type is "Rule", expected "Proposed Rule"/);
  assert.match(
    problems({ commentDeadline: '2026-12-08' }, {}),
    /comments close 2026-12-07, data says 2026-12-08/
  );
  assert.match(problems({ publishedAt: '2026-10-05' }, {}), /published 2026-10-06/);
  assert.match(problems({ source: 'OCC' }, {}), /agency "Comptroller of the Currency" is not among/);
  assert.match(problems({ source: 'Some agency' }, {}), /no Federal Register agency is mapped/);
  assert.match(problems({ title: 'Transfer Agent Rules' }, {}), /does not match/);
  const final = { status: 'Final', effectiveDate: '2027-01-18' };
  assert.match(problems(final, { type: 'Rule', effective_on: '2027-01-19' }), /effective 2027-01-19/);
  assert.deepEqual(
    checkItem({ ...proposal, ...final }, { ...record, type: 'Rule', effective_on: '2027-01-18' }).problems,
    []
  );
});

test('a short page title passes when its words are in the official one; a quoted official title must match', () => {
  assert.ok(
    titleMatches(
      { title: 'GENIUS Act: issuance, offer and sale' },
      { title: 'GENIUS Act Regulations on Payment Stablecoin Issuance, Offer, and Sale' }
    )
  );
  assert.ok(
    !titleMatches(
      { title: 'GENIUS Act: issuance and custody' },
      { title: 'GENIUS Act Regulations on Payment Stablecoin Issuance, Offer, and Sale' }
    )
  );
  const official = { title: 'Short name', facts: 'Something. Official title: The Long Official Title.' };
  assert.ok(titleMatches(official, { title: 'The Long Official Title' }));
  assert.ok(!titleMatches(official, { title: 'A Different Title' }));
});

test("every Federal Register number in data.json has the register's format", () => {
  for (const item of live.policy)
    if (item.frDocument !== undefined) assert.match(item.frDocument, /^\d{4}-\d{5}$/, item.id);
});
