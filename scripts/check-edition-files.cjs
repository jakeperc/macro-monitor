// An edition branch may change only the files an edition is made of. CI runs this on every pull request
// from an `edition/*` branch (.github/workflows/ci.yml); anything else belongs in its own pull request.
//
//   node scripts/check-edition-files.cjs <base ref> <head ref>
//
// Allowed: src/data.json, src/scripts/monitor.js, archive/editions/<file>.json, src/og-image.png,
// src/og-image.json, src/llms.txt.tpl, last-run.md (the routine's run notes, at the repository root,
// never deployed), and site.config.json when only its assetVersion changed.
const { execFileSync } = require('node:child_process');

const EXACT = new Set([
  'src/data.json',
  'src/scripts/monitor.js',
  'src/og-image.png',
  'src/og-image.json',
  'src/llms.txt.tpl',
  'last-run.md',
]);
const ARCHIVE = /^archive\/editions\/[^/]+\.json$/;

// site.config.json may differ only in assetVersion. Missing or unparsable on either side is a change.
function onlyAssetVersion(before, after) {
  try {
    const strip = (text) => {
      const { assetVersion, ...rest } = JSON.parse(text);
      return JSON.stringify(rest, Object.keys(rest).sort());
    };
    return strip(before) === strip(after);
  } catch {
    return false;
  }
}

// Returns the changed paths an edition branch may not touch, each with the reason.
function disallowed(files, { configBefore = null, configAfter = null } = {}) {
  const out = [];
  for (const file of files) {
    if (EXACT.has(file) || ARCHIVE.test(file)) continue;
    if (file === 'site.config.json') {
      if (configBefore !== null && configAfter !== null && onlyAssetVersion(configBefore, configAfter))
        continue;
      out.push(`${file} (only assetVersion may change)`);
      continue;
    }
    out.push(file);
  }
  return out;
}

if (require.main === module) {
  const [base, head] = process.argv.slice(2);
  if (!base || !head) {
    console.error('usage: node scripts/check-edition-files.cjs <base ref> <head ref>');
    process.exit(2);
  }
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
  const show = (ref) => {
    try {
      return git('show', `${ref}:site.config.json`);
    } catch {
      return null;
    }
  };
  // --no-renames lists a moved file under both its old and its new path, so neither slips through.
  const files = git('diff', '--name-only', '--no-renames', base, head).split('\n').filter(Boolean);
  const bad = disallowed(files, { configBefore: show(base), configAfter: show(head) });
  console.log(`Changed in this edition: ${files.length ? files.join(', ') : 'nothing'}.`);
  if (bad.length) {
    console.error(
      `An edition branch may change only the edition files (docs/AUTOMATION.md). Outside them:\n  ${bad.join('\n  ')}`
    );
    process.exit(1);
  }
  console.log('Only edition files changed.');
}

module.exports = { disallowed, onlyAssetVersion };
