'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const assetRoot = path.resolve(__dirname, '..', 'adapters', 'browser', 'assets');
const profiles = ['lotc', 'fod'];

test('profile splash covers have up-to-date separate card portraits', () => {
  const problems = [];
  let checked = 0;

  for (const profile of profiles) {
    const characterRoot = path.join(assetRoot, 'profiles', profile, 'characters');
    const coverDir = path.join(characterRoot, 'covers');
    const portraitDir = path.join(characterRoot, 'portraits');
    const manifestPath = path.join(portraitDir, 'manifest.json');
    assert.ok(fs.existsSync(coverDir), `${profile} splash cover folder must exist`);
    assert.ok(fs.existsSync(portraitDir), `${profile} card portrait folder must exist`);
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const covers = fs.readdirSync(coverDir).filter((name) => name.endsWith('.webp'));

    for (const name of covers) {
      const hash = crypto.createHash('sha256').update(fs.readFileSync(path.join(coverDir, name))).digest('hex');
      const portraitPath = path.join(portraitDir, name);
      if (!fs.existsSync(portraitPath)) problems.push(`${profile}/${name}: card portrait missing`);
      else if (manifest.files?.[name]?.sha256 !== hash) problems.push(`${profile}/${name}: card portrait is stale`);
      else checked += 1;
    }
  }

  assert.ok(checked > 0, 'profile splash covers should be tracked');
  assert.ok(fs.existsSync(path.join(assetRoot, 'shared', 'characters', 'portraits', 'silhouette.webp')),
    'shared silhouette portrait must exist');
  assert.deepEqual(problems, [], `Run \`npm run portraits\`. ${problems.join('; ')}`);
});
