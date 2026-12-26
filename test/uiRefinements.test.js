"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const { readUiStyles } = require('./helpers/uiStyles');

const readUi = () => [ 'ui/web/app.mjs', ...require('node:fs').readdirSync('ui/web/modules').map((n) => 'ui/web/modules/' + n) ].map((p) => require('node:fs').readFileSync(p, 'utf8')).join('\n').replace(/ctx\./g, '');
test("arena cards expose only HP and MP resource bars and values", () => {
  const ui = read("ui/web/modules/combatPresentation.mjs");
  assert.match(ui, /bar\(unit\.hp, unit\.maxHp\)[\s\S]*?\$\{bar\(unit\.mp, unit\.maxMp, "mp"\)\}/);
  assert.doesNotMatch(ui, /unit-statline/);
  assert.match(ui, /roleBadges\(/);
});

test("lineup modal is wired beside the battle log and split by team", () => {
  const html = read("ui/web/index.html");
  const app = readUi();
  assert.match(html, /id="lineup-toggle"/);
  assert.match(html, /id="lineup-modal"/);
  assert.match(app, /renderTeam\("Ally lineup"/);
  assert.match(app, /renderTeam\("Enemy lineup"/);
  assert.match(app, /lineup-close/);
});

test("battle snapshots provide ability descriptions to the lineup reference", () => {
  const server = read("ui/web/server.js");
  assert.match(server, /passiveDescription:/);
  assert.match(server, /skills:\s*\(\(\)\s*=>/);
});

test("defeated units are retained briefly for combat impact animation", () => {
  const app = readUi();
  const presentation = read("ui/web/modules/combatPresentation.mjs");
  assert.match(app, /retainedDefeated\.set\(defeatedId/);
  assert.match(app, /while \(fxRunning \|\| fxQueue\.length\)/);
  assert.match(presentation, /isRetained\(unit\.id\)/);
});

test("status feedback uses color-coded edge glows and respects reduced motion", () => {
  const css = readUiStyles(root);
  assert.match(css, /\.unit-portrait\.status-feedback\.buff/);
  assert.match(css, /\.unit-portrait\.status-feedback\.debuff/);
  assert.match(css, /@keyframes status-edge-glow/);
  assert.match(css, /@keyframes status-elemental-wash/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.doesNotMatch(css, /@keyframes status-shimmer/);
  assert.match(css, /\.summon-card\s*\{[^}]*outline:\s*0\s*!important/s);
});;
