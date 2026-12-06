'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const portraitDir = path.resolve(__dirname, '..', 'ui', 'web', 'portraits');
const thumbDir = path.join(portraitDir, 'thumb');

// Needs no Pillow: thumbnails are tracked by the SHA-256 of each original, so a replaced or
// newly added original that has not been rebuilt fails here with an actionable message.
test('every portrait original has an up-to-date thumbnail (run `npm run portraits` to rebuild)', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(thumbDir, 'manifest.json'), 'utf8'));
  const originals = fs.readdirSync(portraitDir).filter((name) => name.endsWith('.webp'));
  assert.ok(originals.includes('silhouette.webp'), 'silhouette.webp fallback must exist');
  const problems = [];
  for (const name of originals) {
    const hash = crypto.createHash('sha256').update(fs.readFileSync(path.join(portraitDir, name))).digest('hex');
    if (!fs.existsSync(path.join(thumbDir, name))) problems.push(`${name}: thumbnail missing`);
    else if (manifest.files?.[name]?.sha256 !== hash) problems.push(`${name}: thumbnail is stale`);
  }
  assert.deepEqual(problems, [], `Run \`npm run portraits\`. ${problems.join('; ')}`);
});
