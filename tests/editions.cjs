// The two editions the tests render.
//
// edition5: frozen data and the page script written for it (tests/fixtures/). Assertions about exact
//   sentences and figures belong here, because the narrative changes every week and this pair does not. The
//   calculation and the word lists still come from src/, so a change to either is tested against real prose.
// live: src/ as it stands. Tests on it check rules only, never a figure or a sentence of one edition.
const fs = require('node:fs');
const path = require('node:path');
const { renderPages, scriptsIn } = require('../scripts/render-pages.cjs');

const srcScripts = scriptsIn(path.join(__dirname, '..', 'src', 'scripts'));
const edition5 = {
  data: require('./fixtures/edition-5.json'),
  scripts: {
    ...srcScripts,
    monitor: fs.readFileSync(path.join(__dirname, 'fixtures', 'edition-5-monitor.js'), 'utf8'),
  },
};
const live = { data: require('../src/data.json'), scripts: srcScripts };

// Renders the live pages, or skips the test while an edition is being drafted: after `npm run fetch` and
// before the narrative is rewritten, a sentence that no longer fits the new data stops its page. That is
// verify-build.cjs's failure to report, by sentence; it is not a fault in the code under test.
async function renderLive(t, { now } = {}) {
  const pages = await renderPages({
    ...live,
    now: now ?? Date.parse(live.data.reviewedAt + 'T12:00:00Z'),
  });
  const waiting = Object.values(pages).find((p) => /Narrative sentences no longer fit/.test(p.error || ''));
  if (waiting) {
    t.skip('the narrative is waiting to be rewritten for new data; npm run verify names the sentences');
    return null;
  }
  return pages;
}

module.exports = { edition5, live, renderLive };
