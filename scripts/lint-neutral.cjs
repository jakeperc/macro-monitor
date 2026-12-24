// Issuer-neutrality lint. The monitor reports what each token's supply did; it does not rank issuers,
// say which one "drove" a change, or attach a caveat to one issuer that it does not attach to the other.
// A sentence that names an issuer or its token (Tether, Circle, Paxos, USDT, USDC, ...) and also uses a
// comparison or attribution word from FLAGGED fails, unless ALLOW lists that sentence with a reason.
//
//   node scripts/lint-neutral.cjs                   the five rendered pages (dist/), the page shells,
//                                                   dist/llms.txt, src/data.json and last-run.md if present
//   node scripts/lint-neutral.cjs --file <path>     also any other text file, such as an edition note
//
// npm run verify runs it after the claim check and before the stale-wording lint, which stays last. The
// weekly routine runs it again after writing last-run.md and before it pushes the edition branch.
//
// This file is outside the files an edition branch may change (docs/AUTOMATION.md), so the routine
// cannot add an allow-list entry or drop a word to publish an edition. A wrong flag is fixed in its own
// pull request.
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

// Names of issuers and their tokens. Case-sensitive, so "circle" as a shape is not a name.
const NAMES = /\b(Tether|Circle|Paxos|PayPal|USDT|USDC|USDP|PYUSD)\b/;

// Words that rank, attribute or single out. Each entry is [pattern, label]. Matched case-insensitively.
const FLAGGED = [
  [/\bonly\b/i, 'only'],
  [/\bdespite\b/i, 'despite'],
  [/\bactually\b/i, 'actually'],
  [/\b(drove|drives|driven|driving)\b/i, 'drove/driving'],
  [/\bbehind the (change|decline|increase|move)\b/i, 'behind the change'],
  [/\baccounts? for\b/i, 'accounts for'],
  [/\bcame from\b/i, 'came from'],
  [/\boutnumber(s|ed)?\b/i, 'outnumber'],
  [/\bnot a (completed|full)\b[^.]*\baudit\b/i, 'not a completed/full audit'],
  [/\bfurther-diligence\b/i, 'further-diligence'],
  [/\b(four-fifths|three-quarters|lion's share)\b/i, 'share of the total'],
  [/\bshare of the (net )?(decline|increase|change|total)\b/i, 'share of the total'],
  [/\bdominan(t|ce)\b|\bdominates?\b/i, 'dominant'],
  [/\b(blame|blamed|culprit|unexplained)\b/i, 'blame'],
  [/\bbig issuers\b/i, 'big issuers'],
];

// Sentences that use a flagged word neutrally. `where` is matched against the source label, `sentence`
// is a substring of the sentence, and every entry carries its reason:
//   { where: /page stablecoins/, sentence: 'the opening words of the sentence', reason: 'why it is neutral' }
const ALLOW = [];

const sentences = (text) =>
  text
    .split(/\n+/)
    .flatMap((line) => line.split(/(?<=[.!?])\s+(?=[A-Z0-9"“‘(−+$])/))
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

/*
 * docs: [{ where, text }]. Returns { hits: [{ where, word, name, sentence }], unusedAllow: [entry] }.
 */
function lintNeutral(docs, allow = ALLOW) {
  const hits = [],
    used = new Set();
  for (const { where, text } of docs) {
    for (const sentence of sentences(text)) {
      const name = sentence.match(NAMES);
      if (!name) continue;
      for (const [pattern, label] of FLAGGED) {
        if (!pattern.test(sentence)) continue;
        const allowed = allow.find((a) => a.where.test(where) && sentence.includes(a.sentence));
        if (allowed) {
          used.add(allowed);
          continue;
        }
        hits.push({ where, word: label, name: name[1], sentence });
      }
    }
  }
  return { hits, unusedAllow: allow.filter((a) => !used.has(a)) };
}

// Every string value in data.json, labelled by its path. Observations are numbers and dates, so the
// strings are the editorial text, labels, sources and URLs.
function dataStrings(value, at = 'src/data.json') {
  if (typeof value === 'string') return /^https?:\/\//.test(value) ? [] : [{ where: at, text: value }];
  if (Array.isArray(value)) return value.flatMap((v, i) => dataStrings(v, `${at}[${i}]`));
  if (value && typeof value === 'object')
    return Object.entries(value).flatMap(([k, v]) => dataStrings(v, `${at}.${k}`));
  return [];
}

async function collect({ dist, files }) {
  const { renderPages, scriptsIn } = require('./render-pages.cjs');
  const { blocks } = require('./check-claims.cjs');
  const data = JSON.parse(fs.readFileSync(path.join(root, 'src', 'data.json'), 'utf8'));
  const docs = [];
  const pages = await renderPages({ scripts: scriptsIn(dist), data });
  for (const [page, { html, error }] of Object.entries(pages)) {
    if (error) throw new Error(`${page} did not render, so it could not be linted:\n${error}`);
    docs.push({ where: `page ${page}`, text: blocks(html, { chips: true }).join('\n') });
  }
  for (const shell of ['index.html', '404.html'])
    if (fs.existsSync(path.join(dist, shell)))
      docs.push({
        where: `dist/${shell}`,
        text: blocks(fs.readFileSync(path.join(dist, shell), 'utf8')).join('\n'),
      });
  const llms = path.join(dist, 'llms.txt');
  if (fs.existsSync(llms)) docs.push({ where: 'dist/llms.txt', text: fs.readFileSync(llms, 'utf8') });
  docs.push(...dataStrings(data));
  for (const file of files)
    docs.push({ where: path.relative(root, file) || file, text: fs.readFileSync(file, 'utf8') });
  return docs;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const files = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--file' && args[i + 1]) files.push(path.resolve(args[++i]));
    else if (args[i] === '--baseline')
      i++; // passed through by `npm run verify -- --baseline`; not ours
    else {
      console.error(`lint-neutral: unknown argument ${args[i]}`);
      process.exit(1);
    }
  }
  const note = path.join(root, 'last-run.md');
  if (fs.existsSync(note) && !files.includes(note)) files.push(note);
  const dist = path.join(root, 'dist');
  if (!fs.existsSync(path.join(dist, 'monitor.js'))) {
    console.error('lint-neutral: no built pages in dist/. Run npm run build first.');
    process.exit(1);
  }
  collect({ dist, files })
    .then((docs) => {
      const { hits, unusedAllow } = lintNeutral(docs);
      for (const a of unusedAllow)
        console.warn(`lint-neutral: allow-list entry no longer matches anything: "${a.sentence}"`);
      if (!hits.length) {
        console.log(
          `Neutrality lint passed: ${docs.length} sources, no flagged word beside an issuer or token.`
        );
        return;
      }
      console.error(
        `Neutrality lint (${hits.length}): reword, or allow-list in scripts/lint-neutral.cjs with a reason.`
      );
      for (const h of hits) console.error(`  ${h.where}: "${h.word}" beside ${h.name}: "${h.sentence}"`);
      process.exit(1);
    })
    .catch((error) => {
      console.error(error.message || error);
      process.exit(1);
    });
}

module.exports = { lintNeutral, sentences, dataStrings, NAMES, FLAGGED, ALLOW };
