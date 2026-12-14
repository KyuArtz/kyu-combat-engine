"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("arena cards expose only HP and MP resource bars and values", () => {
  const ui = read("ui/web/modules/combatPresentation.mjs");
  assert.match(ui, /\$\{bar\(unit\.hp, unit\.maxHp\)\}\$\{bar\(unit\.mp, unit\.maxMp, "mp"\)\}/);
  assert.doesNotMatch(ui, /unit-statline/);
  assert.doesNotMatch(ui, /unit-role/);
});

test("lineup modal is wired beside the battle log and split by team", () => {
  const html = read("ui/web/index.html");
  const app = read("ui/web/app.mjs");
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
  const app = read("ui/web/app.mjs");
  const presentation = read("ui/web/modules/combatPresentation.mjs");
  assert.match(app, /retainedDefeated\.set\(defeatedId/);
  assert.match(app, /while \(fxRunning \|\| fxQueue\.length\)/);
  assert.match(presentation, /isRetained\(unit\.id\)/);
});

test("status effect feedback uses shimmer and summon cards have no outline border", () => {
  const css = read("ui/web/style.css");
  assert.match(css, /@keyframes status-shimmer/);
  assert.match(css, /\.summon-card\s*\{[^}]*outline:\s*0\s*!important/s);
});
