// Renders every page the way a browser would, in Node, so verify and the tests can read the narrative
// without a browser. The page scripts run in a sandbox with a small stand-in for the DOM and are handed
// the data directly; nothing is fetched. A page whose narrative premises fail (see `premise` in
// src/scripts/monitor.js) comes back with the error that names each sentence, never with its text.
//
//   const { renderPages, scriptsIn } = require('./render-pages.cjs');
//   const pages = await renderPages({ scripts: scriptsIn('dist'), data });
//   pages.overview -> { html, error }
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const PAGES = [
  ['overview', ''],
  ['macro', 'macro'],
  ['stablecoins', 'stablecoins'],
  ['policy', 'policy'],
  ['methodology', 'methodology'],
];

// The page scripts, from dist/ (flat) or from src/scripts/.
function scriptsIn(dir) {
  const read = (name) => fs.readFileSync(path.join(dir, name), 'utf8');
  return {
    metrics: read('metrics.js'),
    readingCopy: read('reading-copy.js'),
    charts: read('charts.js'),
    monitor: read('monitor.js'),
  };
}

const noop = () => {};
// Anything the page asks of the DOM beyond <main> gets an object that accepts every call.
function inert() {
  return new Proxy(noop, {
    get: (target, key) =>
      key === Symbol.iterator
        ? function* () {}
        : key === Symbol.toPrimitive
          ? () => 0
          : key === 'then'
            ? undefined
            : key === 'length'
              ? 0
              : inert(),
    apply: () => inert(),
    set: () => true,
  });
}

function renderPage({ scripts, data, page, slug, now }) {
  return new Promise((resolve) => {
    const errors = [];
    let settled = false;
    const timer = setTimeout(() => finish({ html: null, error: `${page}: the page did not render` }), 5000);
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };
    // No dataset: the page has not been painted yet, so the script writes all of it.
    const main = {
      set innerHTML(html) {
        // The first write is the page, or the error page if rendering threw.
        finish(errors.length ? { html: null, error: errors.join('\n') } : { html, error: null });
      },
    };
    const windowStub = {
      addEventListener: noop,
      removeEventListener: noop,
      matchMedia: () => ({ matches: false, addEventListener: noop }),
      // Present, so the ribbon is never loaded: it would need a real module loader and WebGL.
      IntersectionObserver: class {
        observe() {}
        disconnect() {}
      },
      innerHeight: 800,
      scrollY: 0,
      scrollTo: noop,
    };
    const base = (scripts.monitor.match(/const BASE\s*=\s*'([^']*)'/) || [])[1] || '/';
    const sandbox = {
      document: {
        querySelector: (selector) => (selector === 'main' ? main : inert()),
        querySelectorAll: () => [],
        getElementById: () => inert(),
        addEventListener: noop,
        documentElement: { dataset: { page }, scrollHeight: 0 },
        title: '',
      },
      window: windowStub,
      location: { pathname: base + (slug ? slug + '/' : ''), hash: '' },
      fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve(structuredClone(data)) }),
      ResizeObserver: class {
        observe() {}
      },
      IntersectionObserver: windowStub.IntersectionObserver,
      Event: class {},
      requestAnimationFrame: () => 0,
      cancelAnimationFrame: noop,
      setTimeout: noop,
      getComputedStyle: () => ({}),
      console: { ...console, error: (error) => errors.push(String(error?.message ?? error)) },
    };
    vm.createContext(sandbox);
    vm.runInContext(`Date.now = () => ${Number(now)};`, sandbox);
    vm.runInContext(scripts.metrics, sandbox, { filename: 'metrics.js' });
    vm.runInContext(scripts.readingCopy, sandbox, { filename: 'reading-copy.js' });
    vm.runInContext(scripts.charts, sandbox, { filename: 'charts.js' });
    vm.runInContext(scripts.monitor, sandbox, { filename: 'monitor.js' });
  });
}

// Returns { [page]: { html, error } } for the five routes.
async function renderPages({ scripts, data, now = Date.now() }) {
  const out = {};
  for (const [page, slug] of PAGES) out[page] = await renderPage({ scripts, data, page, slug, now });
  return out;
}

// Visible text of a rendered page, one block per line.
const text = (html) =>
  html
    .replace(/<[^>]+>/g, '\n')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');

module.exports = { renderPages, scriptsIn, text, PAGES };
