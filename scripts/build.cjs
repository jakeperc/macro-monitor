// Builds dist/ from src/. The site can sit at a host's root or under a base path,
// so every root-relative URL in the source is written as the token __BASE__ and
// filled in here. Per-route titles, descriptions and canonical URLs are also filled
// at build time so that crawlers and link previews see them before JavaScript runs.
const fs = require('node:fs');
const path = require('node:path');
const { renderLlms, noscriptHtml } = require('./render-llms.cjs');
const { renderPages, scriptsIn } = require('./render-pages.cjs');

const root = path.resolve(__dirname, '..');
const source = path.join(root, 'src');
const output = path.join(root, 'dist');
const config = JSON.parse(fs.readFileSync(path.join(root, 'site.config.json'), 'utf8'));

const basePath = process.env.BASE_PATH || config.basePath;
if (!/^\/([a-z0-9-]+\/)*$/.test(basePath)) {
  throw new Error(
    `basePath must start and end with "/" and use only lowercase letters, digits and hyphens: ${basePath}`
  );
}
const siteUrl = String(config.siteUrl).replace(/\/$/, '');
// The author's own site. llms.txt links its llms.txt; the portfolio's validator requires that link.
const hubUrl = String(config.hubUrl ?? '').replace(/\/$/, '');
if (!/^https:\/\/[a-z0-9.-]+$/.test(hubUrl)) {
  throw new Error(`hubUrl in site.config.json must be an https origin with no path: ${config.hubUrl}`);
}
const version = String(config.assetVersion);
const origin = siteUrl + basePath;

const routes = [
  {
    slug: '',
    page: 'overview',
    title: 'Digital Asset Macro & Policy Monitor | Jake Percy',
    description:
      'Bank reserves, stablecoin supply, crypto volatility and U.S. crypto rules, read each edition with dated sources and stated limits.',
  },
  {
    slug: 'macro',
    page: 'macro',
    title: 'Macro | Digital Asset Monitor · Jake Percy',
    description:
      'Bank reserves, Treasury cash, financial conditions and real yields from FRED, with BTC and ETH realized volatility.',
  },
  {
    slug: 'stablecoins',
    page: 'stablecoins',
    title: 'Stablecoins | Digital Asset Monitor · Jake Percy',
    description:
      'USDT and USDC circulating supply on matched daily dates, with each token’s 30-day change and what supply cannot show.',
  },
  {
    slug: 'policy',
    page: 'policy',
    title: 'Policy | Digital Asset Monitor · Jake Percy',
    description: 'Current U.S. crypto rulemaking: who is affected, comment deadlines and what matters next.',
  },
  {
    slug: 'methodology',
    page: 'methodology',
    title: 'Methodology | Digital Asset Monitor · Jake Percy',
    description:
      'How the four directional signals are formed, source coverage and freshness, and the limits of this monitor.',
  },
];

if (!fs.existsSync(path.join(source, 'index.html')))
  throw new Error('Refusing to build: src/index.html is missing.');
if (path.dirname(output) !== root || path.basename(output) !== 'dist')
  throw new Error('Refusing to build outside the project dist directory.');

const escapeHtml = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const fill = (template, vars) =>
  template.replace(/__([A-Z_]+)__/g, (match, key) => {
    if (!(key in vars)) throw new Error(`No value for token ${match}`);
    return vars[key];
  });
const write = (relative, content) => {
  const target = path.join(output, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
};
const copy = (from, to) => {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
};

fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });

const template = fs.readFileSync(path.join(source, 'index.html'), 'utf8');
const data = JSON.parse(fs.readFileSync(path.join(source, 'data.json'), 'utf8'));
// The date the edition was approved for publication. The deploy workflow (.github/workflows/pages.yml)
// passes the date the edition's content landed on main, which is its merge date. A local build has none,
// and the pages say the edition is not yet approved. A date is never invented here.
const approvedAt = process.env.APPROVED_AT || '';
if (approvedAt && !/^\d{4}-\d{2}-\d{2}$/.test(approvedAt))
  throw new Error(`APPROVED_AT must be a date written YYYY-MM-DD: ${approvedAt}`);
if (approvedAt && approvedAt < data.reviewedAt)
  throw new Error(
    `APPROVED_AT (${approvedAt}) is earlier than the edition's reviewedAt (${data.reviewedAt}).`
  );
// llms.txt describes the monitor in plain text for AI readers. It must never be the reason a build fails,
// so a problem is reported here and the build carries on (verify-build.cjs then notices the missing file).
let llms = null;
try {
  llms = renderLlms({ data, routes, origin, hubUrl, approvedAt });
} catch (error) {
  console.warn(`[llms] llms.txt not written: ${error.message}`);
}
const noscript = noscriptHtml(basePath);
// The share card is drawn per edition by `npm run og`. Its URL carries the edition it shows, because
// LinkedIn and others cache a preview by URL and would otherwise keep showing an old card.
const ogSpecPath = path.join(source, 'og-image.json');
const ogSpec = fs.existsSync(ogSpecPath) ? JSON.parse(fs.readFileSync(ogSpecPath, 'utf8')) : null;
const ogImage = origin + 'og-image.png' + (ogSpec ? `?e=${ogSpec.edition}` : '');
const page = ({ page, title, description, url, headExtra, main, mainAttrs = '' }) =>
  fill(template, {
    BASE: basePath,
    V: version,
    PAGE: page,
    TITLE: escapeHtml(title),
    DESCRIPTION: escapeHtml(description),
    URL: url,
    OG_IMAGE: ogImage,
    HEAD_EXTRA: headExtra,
    NOSCRIPT: noscript,
    MAIN: main,
    MAIN_ATTRS: mainAttrs,
    // The menu marks the page it is on, with or without scripts.
  }).replace(new RegExp(`(<a [^>]*data-page="${page}")>`), '$1 aria-current="page">');

// Scripts: monitor.js carries the base path and asset version; transmission.js imports its vendor files relatively.
write(
  'monitor.js',
  fill(fs.readFileSync(path.join(source, 'scripts', 'monitor.js'), 'utf8'), {
    BASE: basePath,
    V: version,
    APPROVED_AT: approvedAt,
  })
);
copy(path.join(source, 'scripts', 'metrics.js'), path.join(output, 'metrics.js'));
copy(path.join(source, 'scripts', 'reading-copy.js'), path.join(output, 'reading-copy.js'));
copy(path.join(source, 'scripts', 'charts.js'), path.join(output, 'charts.js'));
copy(path.join(source, 'scripts', 'transmission.js'), path.join(output, 'transmission.js'));
copy(path.join(source, 'styles', 'style.css'), path.join(output, 'style.css'));
copy(path.join(source, 'data.json'), path.join(output, 'data.json'));
copy(path.join(source, 'og-image.png'), path.join(output, 'og-image.png'));
fs.cpSync(path.join(source, 'vendor'), path.join(output, 'vendor'), { recursive: true });
fs.cpSync(path.join(source, 'icons'), path.join(output, 'icons'), { recursive: true });
fs.cpSync(path.join(source, 'fonts'), path.join(output, 'fonts'), { recursive: true });

write(
  'manifest.webmanifest',
  JSON.stringify(
    {
      name: config.siteName,
      short_name: 'Macro Monitor',
      start_url: basePath,
      scope: basePath,
      display: 'browser',
      background_color: '#0e1613',
      theme_color: '#0e1613',
      icons: [
        { src: basePath + 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: basePath + 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      ],
    },
    null,
    2
  ) + '\n'
);

// A sitemap may live under the base path as long as it only lists URLs beneath it.
write(
  'sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${routes.map((r) => `  <url><loc>${origin}${r.slug ? r.slug + '/' : ''}</loc><lastmod>${data.reviewedAt}</lastmod></url>`).join('\n')}\n</urlset>\n`
);
// Crawlers read robots.txt only from a host's root. At the root (its own subdomain) the site writes one
// that points at the sitemap; under a base path the root belongs to another site, so none is written.
if (basePath === '/') write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${origin}sitemap.xml\n`);

// Plain text for readers that do not run scripts; see scripts/render-llms.cjs.
if (llms) write('llms.txt', llms.text);

write(
  '404.html',
  page({
    page: 'not-found',
    title: 'Page not found | Digital Asset Monitor · Jake Percy',
    description: 'That page does not exist in the Digital Asset Macro & Policy Monitor.',
    url: origin,
    headExtra: '<meta name="robots" content="noindex">',
    main: `<h1>Page not found.</h1><p class="intro"><a href="${basePath}">Return to the Overview</a></p>`,
  })
);

// Each page's text is rendered here, by the page's own script over the same data, and written into its HTML:
// a reader, a crawler or a fetch without scripts gets the whole page, and nothing moves when the script
// arrives. If a page does not render (a sentence that no longer fits the data, for one), its HTML carries a
// placeholder in the page's shape instead; verify-build.cjs then fails and names the sentence.
const skeleton = `<div class="skeleton" aria-hidden="true"><span class="sk sk-short"></span><span class="sk sk-title"></span><span class="sk sk-title sk-mid"></span><span class="sk"></span><span class="sk sk-block"></span></div><p class="sr-only" role="status">Loading the latest edition.</p>`;
(async () => {
  const pages = await renderPages({
    scripts: scriptsIn(output),
    data,
    now: Date.parse(data.reviewedAt + 'T12:00:00Z'),
  });
  for (const route of routes) {
    const url = origin + (route.slug ? route.slug + '/' : ''),
      { html, error } = pages[route.page];
    if (error) console.warn(`[page] ${route.page} was built without its text: ${error.slice(0, 300)}`);
    write(
      route.slug ? path.join(route.slug, 'index.html') : 'index.html',
      page({
        ...route,
        url,
        headExtra: `<link rel="canonical" href="${url}">`,
        main: html || skeleton,
        mainAttrs: html ? ` data-checked="${data.reviewedAt}" data-build="${version}"` : '',
      })
    );
  }
  console.log(
    `Built ${routes.length} routes plus 404 into dist/ for ${origin} (assets v${version}, ${approvedAt ? `approved ${approvedAt}` : 'not yet approved'})${llms ? `, with llms.txt (${Buffer.byteLength(llms.text)} bytes)` : ''}.`
  );
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
