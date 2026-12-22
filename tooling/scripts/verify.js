'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '../..');
const sourceRoots = ['ai', 'characters', 'content', 'combat-core', 'core', 'data', 'simulator', 'systems', 'test', 'testkit', 'ui', 'scripts', 'tooling', 'adapters', 'application', 'domain', 'runtime'];
const excludedDirs = new Set(['node_modules', '.git']);

function collectJavaScript(dir) {
  if (!fs.existsSync(dir)) return [];
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!excludedDirs.has(entry.name)) files.push(...collectJavaScript(path.join(dir, entry.name)));
    } else if (entry.isFile() && (entry.name.endsWith('.js') || entry.name.endsWith('.mjs'))) {
      files.push(path.join(dir, entry.name));
    }
  }
  return files;
}


function run(label, args) {
  console.log(`\n== ${label} ==`);
  const result = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit' });
  if (result.error) {
    console.error(result.error.message);
    return false;
  }
  return result.status === 0;
}


const files = [...new Set(sourceRoots.flatMap((name) => collectJavaScript(path.join(root, name))))];
console.log(`Syntax check: ${files.length} JavaScript files`);
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], { cwd: root, stdio: 'inherit' });
  if (result.status !== 0) {
    console.error(`Syntax check failed: ${path.relative(root, file)}`);
    process.exit(1);
  }
}
console.log('All JavaScript syntax checks passed.');
if (process.argv.includes('--syntax-only')) process.exit(0);

if (!run('Regression tests', ['--test', '--test-concurrency=1'])) process.exit(1);
if (!run('Profile validation', ['simulator/profileValidationCli.js'])) process.exit(1);
console.log('\nCombat Lab verification passed.');
