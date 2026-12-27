'use strict';

const fs = require('node:fs');
const path = require('node:path');

function getUiStylePaths(root) {
  const entry = fs.readFileSync(path.join(root, 'adapters', 'browser', 'style.css'), 'utf8');
  return [...entry.matchAll(/^@import url\("(\/styles\/[^"]+\.css)"\);$/gm)].map((match) => match[1]);
}

function readUiStyles(root) {
  const paths = getUiStylePaths(root);
  if (paths.length === 0) throw new Error('No local UI stylesheets are imported.');
  return paths.map((stylePath) => fs.readFileSync(path.join(root, 'adapters', 'browser', ...stylePath.slice(1).split('/')), 'utf8')).join('\n');
}

async function fetchUiStyles(base) {
  const entryResponse = await fetch(`${base}/style.css`);
  if (!entryResponse.ok) throw new Error(`Unable to load UI stylesheet entry: ${entryResponse.status}`);
  const entry = await entryResponse.text();
  const paths = [...entry.matchAll(/^@import url\("(\/styles\/[^"]+\.css)"\);$/gm)].map((match) => match[1]);
  if (paths.length === 0) throw new Error('No local UI stylesheets are imported.');
  const responses = await Promise.all(paths.map((stylePath) => fetch(`${base}${stylePath}`)));
  const failed = responses.find((response) => !response.ok);
  if (failed) throw new Error(`Unable to load UI stylesheet: ${failed.status} ${failed.url}`);
  return (await Promise.all(responses.map((response) => response.text()))).join('\n');
}

module.exports = { fetchUiStyles, getUiStylePaths, readUiStyles };
