"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const { readUiStyles } = require('./helpers/uiStyles.js');

const readUi = () => [ 'adapters/browser/app.mjs', ...require('node:fs').readdirSync('adapters/browser/modules').map((n) => 'adapters/browser/modules/' + n) ].map((p) => require('node:fs').readFileSync(p, 'utf8')).join('\n').replace(/ctx\./g, '');
test("arena cards expose only HP and MP resource bars and values", () => {
  const ui = read("adapters/browser/modules/combatPresentation.mjs");
  assert.match(ui, /bar\(unit\.hp, unit\.maxHp\)[\s\S]*?\$\{bar\(unit\.mp, unit\.maxMp, "mp"\)\}/);
  assert.doesNotMatch(ui, /unit-statline/);
  assert.match(ui, /roleBadges\(/);
});

test("lineup modal is wired beside the battle log and split by team", () => {
  const html = read("adapters/browser/index.html");
  const app = readUi();
  assert.match(html, /id="lineup-toggle"/);
  assert.match(html, /id="lineup-modal"/);
  assert.match(app, /renderTeam\("Ally lineup"/);
  assert.match(app, /renderTeam\("Enemy lineup"/);
  assert.match(app, /lineup-close/);
});

test("battle snapshots provide ability descriptions to the lineup reference", () => {
  const server = read("adapters/browser/server.js");
  assert.match(server, /passiveDescription,/);
  assert.match(server, /skills: characterSkills\.length \? characterSkills : enemySkills/);
  assert.match(server, /enemyDefinition\.passive/);
  assert.match(server, /description: skill\.description \|\| skill\.desc/);
});

test("defeated units are retained briefly for combat impact animation", () => {
  const app = readUi();
  const presentation = read("adapters/browser/modules/combatPresentation.mjs");
  assert.match(app, /retainedDefeated\.set\(defeatedId/);
  assert.match(app, /while \(fxRunning \|\| fxQueue\.length\)/);
  assert.match(presentation, /isRetained\(unit\.id\)/);
});

test("status effect feedback uses shimmer and summon cards have no outline border", () => {
  const css = readUiStyles(root);
  assert.match(css, /@keyframes status-shimmer/);
  assert.match(css, /\.summon-card\s*\{[^}]*outline:\s*0\s*!important/s);
});
