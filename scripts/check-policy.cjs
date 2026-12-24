// Checks the policy items in src/data.json against the Federal Register, by document number.
//
//   npm run check-policy
//
// For each item with an `frDocument` it reads https://www.federalregister.gov/api/v1/documents/<n>.json
// and confirms the document type matches the stage (a final rule is a "Rule", a proposal a "Proposed
// Rule"), the title, the agency, the publication date, and the comment-close date for a proposal or the
// effective date for a final rule. sec.gov answers scripts with HTTP 403, so for SEC items this is the
// only record a script can read; the Policy page labels them "stage checked via the Federal Register".
// The Federal Register can lag an agency's own release by days, so a brand-new item may have no number yet.
//
// It also lists the Federal Register documents the Policy page links as context, with their dates, so the
// sentences that cite them can be compared by eye. Exits 1 on any mismatch or failed request.
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const API = 'https://www.federalregister.gov/api/v1/documents/';
// How data.json names an agency, and how the Federal Register does. "Federal Register" in a source
// string is the publication, not an agency.
const AGENCIES = {
  OCC: 'Comptroller of the Currency',
  FDIC: 'Federal Deposit Insurance Corporation',
  SEC: 'Securities and Exchange Commission',
  'U.S. Treasury': 'Treasury Department',
  Treasury: 'Treasury Department',
  FinCEN: 'Financial Crimes Enforcement Network',
  'Federal Reserve': 'Federal Reserve System',
  CFTC: 'Commodity Futures Trading Commission',
};
const STOP = new Set(['a', 'an', 'and', 'or', 'the', 'of', 'for', 'to', 'on', 'in', 'by', 'with']);
const words = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !STOP.has(w));
const same = (a, b) => words(a).join(' ') === words(b).join(' ');

async function document(number) {
  const response = await fetch(API + encodeURIComponent(number) + '.json', {
    headers: { 'user-agent': 'macro-monitor policy check', accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

// The title rule: an official title quoted in `facts` must equal the Federal Register title; otherwise
// every significant word of the page's short title must appear in it.
function titleMatches(item, fr) {
  const official = (item.facts || '').match(/Official title: (.+?)\.?$/);
  if (official) return same(official[1], fr.title);
  const have = new Set(words(fr.title));
  return words(item.title).every((w) => have.has(w));
}

function checkItem(item, fr) {
  const problems = [];
  const expectType = item.status === 'Final' ? 'Rule' : 'Proposed Rule';
  if (fr.type !== expectType) problems.push(`type is "${fr.type}", expected "${expectType}"`);
  if (!titleMatches(item, fr)) problems.push(`title "${fr.title}" does not match "${item.title}"`);
  const agencies = (fr.agencies || []).map((a) => a.name || a.raw_name);
  const named = String(item.source)
    .split('/')
    .map((s) => s.trim())
    .filter((s) => s && s !== 'Federal Register');
  for (const name of named) {
    const expected = AGENCIES[name];
    if (!expected) problems.push(`no Federal Register agency is mapped for source "${name}"`);
    else if (!agencies.includes(expected))
      problems.push(`agency "${expected}" is not among ${JSON.stringify(agencies)}`);
  }
  if (item.publishedAt !== fr.publication_date)
    problems.push(`published ${fr.publication_date}, data says ${item.publishedAt}`);
  if (item.status === 'Final') {
    if (item.effectiveDate !== fr.effective_on)
      problems.push(`effective ${fr.effective_on}, data says ${item.effectiveDate}`);
  } else if (item.commentDeadline !== fr.comments_close_on) {
    problems.push(`comments close ${fr.comments_close_on}, data says ${item.commentDeadline}`);
  }
  return { problems, agencies };
}

async function main() {
  const data = JSON.parse(fs.readFileSync(path.join(root, 'src', 'data.json'), 'utf8'));
  let failures = 0;
  console.log(`Policy items (edition ${data.edition}, reviewed ${data.reviewedAt})`);
  for (const item of data.policy) {
    if (!item.frDocument) {
      console.log(`  ----  ${item.id}: no Federal Register document number; stage not checked by script`);
      continue;
    }
    try {
      const fr = await document(item.frDocument);
      const { problems, agencies } = checkItem(item, fr);
      const date =
        item.status === 'Final' ? `effective ${fr.effective_on}` : `comments close ${fr.comments_close_on}`;
      const line = `${item.id}: FR ${fr.document_number}, ${fr.type}, ${agencies.join(' + ')}, published ${fr.publication_date}, ${date}`;
      if (problems.length) {
        failures++;
        console.log(`  FAIL  ${line}\n        ${problems.join('\n        ')}`);
      } else console.log(`  ok    ${line}\n        "${fr.title}"`);
    } catch (error) {
      failures++;
      console.log(`  FAIL  ${item.id}: FR ${item.frDocument} could not be read (${error.message})`);
    }
  }

  // Context documents the Policy page links but does not list as items: confirm each exists and was
  // published on the date its address carries, and print its dates for the sentences that cite them.
  const monitor = fs.readFileSync(path.join(root, 'src', 'scripts', 'monitor.js'), 'utf8');
  const links = [
    ...new Set(
      [
        ...monitor.matchAll(
          /https:\/\/www\.federalregister\.gov\/documents\/(\d{4})\/(\d{2})\/(\d{2})\/([\d-]+)\//g
        ),
      ].map((m) => `${m[1]}-${m[2]}-${m[3]} ${m[4]}`)
    ),
  ];
  if (links.length) console.log('Context documents linked from the Policy page');
  for (const link of links) {
    const [date, number] = link.split(' ');
    try {
      const fr = await document(number);
      const agencies = (fr.agencies || []).map((a) => a.name || a.raw_name).join(' + ');
      const ok = fr.publication_date === date && fr.document_number === number;
      if (!ok) failures++;
      console.log(
        `  ${ok ? 'ok  ' : 'FAIL'}  FR ${number}, ${fr.type}, ${agencies}, published ${fr.publication_date}${ok ? '' : ` (address says ${date})`}${fr.comments_close_on ? `, comments close ${fr.comments_close_on}` : ''}${fr.type === 'Rule' && fr.effective_on ? `, effective ${fr.effective_on}` : ''}\n        "${fr.title}"`
      );
    } catch (error) {
      failures++;
      console.log(`  FAIL  FR ${number} could not be read (${error.message})`);
    }
  }
  console.log(failures ? `${failures} problem(s).` : 'All policy documents match the Federal Register.');
  process.exit(failures ? 1 : 0);
}

if (require.main === module) main();
module.exports = { checkItem, titleMatches, words };
