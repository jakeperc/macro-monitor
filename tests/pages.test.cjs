// What every page's markup must hold whatever the edition says: these read the live pages for structure,
// never for a figure or a sentence.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { renderLive } = require('./editions.cjs');

const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'styles', 'style.css'), 'utf8');

test('each page has one h1, no skipped heading level and no repeated id', async (t) => {
  const pages = await renderLive(t);
  if (!pages) return;
  for (const [name, { html, error }] of Object.entries(pages)) {
    assert.equal(error, null, name);
    const levels = [...html.matchAll(/<h([1-6])\b/g)].map((m) => Number(m[1]));
    assert.equal(levels[0], 1, `${name} opens with its h1`);
    assert.equal(levels.filter((l) => l === 1).length, 1, `${name} has one h1`);
    levels.forEach((l, i) =>
      assert.ok(!i || l <= levels[i - 1] + 1, `${name}: h${levels[i - 1]} then h${l}`)
    );
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(
      ids.filter((id, i) => ids.indexOf(id) !== i),
      [],
      `${name} repeats an id`
    );
  }
});

test('every link inside the site goes to a section that exists', async (t) => {
  const pages = await renderLive(t);
  if (!pages) return;
  const ids = Object.fromEntries(
    Object.entries(pages).map(([name, { html }]) => [
      name,
      new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])),
    ])
  );
  let checked = 0;
  for (const [name, { html }] of Object.entries(pages))
    for (const [, slug, id] of html.matchAll(/href="(?:__BASE__(?:([a-z]+)\/)?)?#([^"]+)"/g)) {
      const target = html.includes(`href="#${id}"`) && !slug ? name : slug || 'overview';
      assert.ok(ids[target]?.has(id), `${name} links to ${target}#${id}`);
      checked++;
    }
  assert.ok(checked >= 6, `found ${checked} links to check`);
});

test('a direction is always written out, never left to color', async (t) => {
  const pages = await renderLive(t);
  if (!pages) return;
  let checked = 0;
  for (const [name, { html }] of Object.entries(pages))
    for (const [, tone, label] of html.matchAll(
      /<span class="chip (tailwind|neutral|headwind)[^"]*">([^<]*)</g
    )) {
      assert.match(label, new RegExp(tone, 'i'), `${name}: "${label}" is colored ${tone}`);
      checked++;
    }
  assert.ok(checked >= 8, `found ${checked} directions to check`);
});

test('the stylesheet asks nobody to watch motion, and loads nothing from another host', () => {
  assert.match(css, /@media \(prefers-reduced-motion:reduce\)/);
  assert.ok(!/infinite/.test(css), 'nothing in the page moves on its own');
  assert.ok(!/url\(["']?(?:https?:)?\/\//.test(css), 'no remote file');
  assert.ok(!/text-transform:\s*uppercase/.test(css), 'no uppercase labels');
});
