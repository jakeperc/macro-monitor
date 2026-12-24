// Checks the generated dist/ directory before it is published.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { renderPages, scriptsIn } = require('./render-pages.cjs');

const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');
const config = JSON.parse(fs.readFileSync(path.join(root, 'site.config.json'), 'utf8'));
const basePath = process.env.BASE_PATH || config.basePath;
const version = String(config.assetVersion);

const required = [
  'index.html',
  'macro/index.html',
  'stablecoins/index.html',
  'policy/index.html',
  'methodology/index.html',
  '404.html',
  'data.json',
  'metrics.js',
  'reading-copy.js',
  'charts.js',
  'monitor.js',
  'transmission.js',
  'style.css',
  'manifest.webmanifest',
  'sitemap.xml',
  'llms.txt',
  'og-image.png',
  'icons/favicon.svg',
  'icons/favicon-32.png',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'fonts/ibm-plex-sans-400-latin.woff2',
  'fonts/ibm-plex-sans-500-latin.woff2',
  'fonts/ibm-plex-sans-600-latin.woff2',
  'fonts/ibm-plex-mono-400-latin.woff2',
  'fonts/ibm-plex-mono-400-latin-ext.woff2',
  'fonts/ibm-plex-mono-500-latin.woff2',
  'fonts/ibm-plex-mono-500-latin-ext.woff2',
  'fonts/LICENSE-IBM-Plex.txt',
  'fonts/LICENSE-IBM-Plex-Sans.txt',
  'vendor/three.module.min.js',
  'vendor/three.core.js',
  'vendor/THREE-LICENSE.txt',
];
for (const relative of required) {
  if (!fs.existsSync(path.join(dist, relative))) throw new Error(`Missing build artifact: ${relative}`);
}
// At a host's root the site owns robots.txt, and it must point crawlers at the sitemap.
if (basePath === '/') {
  const siteUrl = String(config.siteUrl).replace(/\/$/, '');
  const robots = path.join(dist, 'robots.txt');
  if (!fs.existsSync(robots)) throw new Error('Missing build artifact: robots.txt (basePath is /)');
  if (!fs.readFileSync(robots, 'utf8').includes(`Sitemap: ${siteUrl}/sitemap.xml`))
    throw new Error(`robots.txt does not name ${siteUrl}/sitemap.xml`);
}

for (const file of ['metrics.js', 'reading-copy.js', 'charts.js', 'monitor.js', 'transmission.js']) {
  const result = spawnSync(process.execPath, ['--check', path.join(dist, file)], { stdio: 'inherit' });
  if (result.status !== 0) throw new Error(`Syntax check failed: ${file}`);
}

const monitor = fs.readFileSync(path.join(dist, 'monitor.js'), 'utf8');
const baseDecl = monitor.match(/const BASE\s*=\s*'([^']*)'/);
if (!baseDecl || baseDecl[1] !== basePath)
  throw new Error(`monitor.js does not carry the base path ${basePath}`);
if (/__[A-Z_]+__/.test(monitor)) throw new Error('Unfilled template token in monitor.js');
// The approval stamp carries exactly the date this build was given, or none.
const approvedDecl = monitor.match(/const APPROVED_AT = '([^']*)'/);
if (!approvedDecl || approvedDecl[1] !== (process.env.APPROVED_AT || ''))
  throw new Error(`monitor.js does not carry APPROVED_AT "${process.env.APPROVED_AT || ''}"`);

if (/googleapis|gstatic/.test(fs.readFileSync(path.join(dist, 'style.css'), 'utf8')))
  throw new Error('style.css still references Google Fonts; fonts are self-hosted');

const titles = new Set();
for (const relative of required.filter((f) => f.endsWith('.html'))) {
  const html = fs.readFileSync(path.join(dist, relative), 'utf8');
  if (/__[A-Z_]+__/.test(html)) throw new Error(`Unfilled template token in ${relative}`);
  const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1];
  if (!title || titles.has(title)) throw new Error(`Missing or duplicate <title> in ${relative}`);
  titles.add(title);
  if (!html.includes(`src="${basePath}monitor.js?v=${version}"`)) {
    throw new Error(
      `${relative} does not reference monitor.js under ${basePath} with asset version ${version}`
    );
  }
  for (const file of ['reading-copy.js', 'charts.js'])
    if (!html.includes(`src="${basePath}${file}?v=${version}"`))
      throw new Error(`${relative} does not load ${file} with asset version ${version}`);
  // The page's text is in its HTML, so it can be read before, or without, any script.
  if (
    relative !== '404.html' &&
    !(/<main [^>]*data-checked="\d{4}-\d{2}-\d{2}"/.test(html) && html.includes('<h2 id="meaning-title">'))
  )
    throw new Error(`${relative} was built without its rendered page`);
  if (relative !== '404.html' && (html.match(/ aria-current="page">/g) || []).length !== 1)
    throw new Error(`${relative} does not mark its own page in the menu`);
  if (relative !== '404.html' && !html.includes('<link rel="canonical"'))
    throw new Error(`${relative} has no canonical link`);
  // Root-relative: the routes are nested folders, so a bare "llms.txt" would resolve differently on each.
  if (!html.includes(`<link rel="alternate" type="text/markdown" href="${basePath}llms.txt"`))
    throw new Error(`${relative} does not link llms.txt in its head`);
  if (!html.includes(`<a href="${basePath}llms.txt">llms.txt</a>`))
    throw new Error(`${relative} has no <noscript> notice that points to llms.txt`);
  // Every page, the 404 included, says who drafted and approved it and where to report an error.
  if (
    !html.includes('Drafted by Claude; approved by Jake Percy before publication') ||
    !html.includes('href="https://github.com/jakeperc/macro-monitor/issues"')
  )
    throw new Error(`${relative} lacks the footer disclosure or its report-an-error link`);
}

// The narrative is hand-written for a specific set of observations. Newer data without a
// fresh review is allowed to build (the page shows a notice) but must not go unnoticed.
const data = JSON.parse(fs.readFileSync(path.join(dist, 'data.json'), 'utf8'));
// Smoke check that the built copy of the calculation module still works with the built data file.
const built = require(path.join(dist, 'metrics.js')).calculate(data);
if (!['Improving', 'Neutral', 'Restrictive'].includes(built.dollarState))
  throw new Error('Built metrics.js did not calculate a dollar-liquidity state');
if (!['Tailwind', 'Neutral', 'Headwind'].includes(built.directions?.dollar))
  throw new Error('Built metrics.js did not map the dollar-liquidity state to a direction');
const through = [
  ...Object.values(data.series).map((s) => s.observations.at(-1)[0]),
  ...data.stablecoins.assets.map((a) => a.observations.at(-1)[0]),
  ...data.market.assets.map((a) => a.observations.at(-1)[0]),
]
  .sort()
  .at(-1);
if (through > data.reviewedAt) {
  console.warn(
    `WARNING: observations run through ${through}, after the narrative was last reviewed ${data.reviewedAt}. Reread every conclusion in src/scripts/monitor.js, then set reviewedAt in src/data.json.`
  );
}
// The share card is a committed picture, so it can fall behind the data. Say so rather than fail,
// because redrawing it needs Python, which an unattended build may not have.
const ogSpecPath = path.join(root, 'src', 'og-image.json');
const ogSpec = fs.existsSync(ogSpecPath) ? JSON.parse(fs.readFileSync(ogSpecPath, 'utf8')) : null;
if (!ogSpec || ogSpec.edition !== data.edition || ogSpec.reviewedAt !== data.reviewedAt) {
  console.warn(
    `WARNING: the share card shows ${ogSpec ? `edition ${ogSpec.edition} (${ogSpec.reviewedAt})` : 'no recorded edition'}, but data.json is edition ${data.edition} (${data.reviewedAt}). Run npm run og.`
  );
}

// Render every page from the built scripts and data, as a browser would. A sentence typed for one
// direction or state that no longer fits the data stops the build here, by name, instead of going live.
(async () => {
  const pages = await renderPages({ scripts: scriptsIn(dist), data });
  const failed = Object.entries(pages).filter(([, page]) => page.error);
  if (failed.length) {
    for (const [name, page] of failed)
      console.error(`Narrative check failed on the ${name} page:\n  ${page.error}`);
    process.exit(1);
  }
  console.log(
    `Build, routes, head tags, base path (${basePath}), icons, JavaScript syntax and the narrative on all ${Object.keys(pages).length} pages verified.`
  );
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
