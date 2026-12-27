'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const net = require('node:net');
const { readUiStyles } = require('./helpers/uiStyles.js');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', resolve).once('error', reject));
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

async function startServer(t) {
  const port = await freePort();
  const child = spawn(process.execPath, ['adapters/browser/server.js'], { cwd: root, env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
  t.after(() => { if (!child.killed) child.kill('SIGTERM'); });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 60; i += 1) {
    try { if ((await fetch(`${base}/api/profile`)).ok) return base; } catch {}
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
  throw new Error('GUI server did not start');
}

const readUi = () => [ 'adapters/browser/app.mjs', ...require('node:fs').readdirSync('adapters/browser/modules').map((n) => 'adapters/browser/modules/' + n) ].map((p) => require('node:fs').readFileSync(p, 'utf8')).join('\n').replace(/ctx\./g, '');
test('Combat Lab workspace is tabbed and preserves panel content while switching', () => {
  const html = read('adapters/browser/index.html');
  const workspace = read('adapters/browser/modules/workspace.mjs');
  for (const tab of ['roster', 'batch', 'composition', 'import']) {
    assert.match(html, new RegExp(`data-tab="${tab}"`));
    assert.match(html, new RegExp(`data-panel="${tab}"`));
  }
  assert.match(workspace, /localStorage\.setItem\("combatlab-workspace-tab"/);
  assert.match(workspace, /localStorage\.getItem\("combatlab-workspace-tab"/);
  assert.match(workspace, /panel\.hidden = !active/);
  assert.match(html, /id="roster-grid"/);
  assert.match(html, /id="batch-results"/);
  assert.match(html, /id="composition-results"/);
  assert.match(html, /id="experiment-compare-results"/);
});

test('combat presentation separates passive summons, active summons, reserves and incapacitated enemies', () => {
  const view = read('adapters/browser/modules/combatPresentation.mjs');
  const css = readUiStyles(root);
  const server = read('adapters/browser/server.js');
  assert.match(view, /passiveSummon\s*\|\|\s*unit\.untargetable/);
  assert.match(readUi(), /character-info-content/);
  assert.match(view, /summon-pills/);
  assert.match(view, /\.slice\(0,\s*2\)/);
  assert.match(view, /enemyActiveStates/);
  assert.match(view, /enemy-reserve-states/);
  assert.match(view, /ally-reserve-states/);
  assert.match(view, /unit\.reserve/);
  assert.match(server, /incapacitated:\s*!actor\.alive/);
  assert.match(server, /state\.actors\.filter\(\(entry\)\s*=>\s*entry\.side\s*===\s*"enemy"/);
  assert.match(css, /\.combat-side\s*\{[^}]*flex-wrap:\s*wrap/s);
  assert.match(css, /\.unit-state-chip/);
  assert.match(css, /\.summon-pill/);
  assert.match(css, /\.reserve-row/);
  assert.match(view, /owner-summons/);
  assert.match(view, /statusIcons/);
  assert.match(view, /activeSummonsAlly[\s\S]*?slice\(0, 2\)/);
  assert.match(view, /activeSummonsEnemy[\s\S]*?slice\(0, 2\)/);
  assert.match(css, /\.arena-unit-state\.is-down/);
  assert.match(view, /is-reserve/);
  assert.match(view, /Reserve/);
  assert.match(css, /\.arena-unit-state\.is-reserve/);
  assert.match(css, /#enemy-reserve\s*\{\s*display:\s*none/);
  assert.match(read('adapters/browser/styles/animations.css'), /@keyframes status-border-out/);
  assert.match(css, /overflow:\s*visible\s*!important/);
});

test('arena fullscreen stage contains the command dock and uses a fluid arena', () => {
  const html = read('adapters/browser/index.html');
  const css = readUiStyles(root);
  const workspace = read('adapters/browser/modules/workspace.mjs');
  const stageStart = html.indexOf('id="battle-stage"');
  const stageEnd = html.indexOf('id="combat-log-panel"');
  const stage = html.slice(stageStart, stageEnd);
  assert.ok(stage.includes('id="combat-arena"'));
  assert.ok(stage.includes('class="battle-dock-layout"'));
  assert.ok(stage.includes('class="command-dock"'));
  assert.match(workspace, /stage\.requestFullscreen/);
  assert.match(css, /\.compact-arena\s*\{[^}]*height:\s*auto/s);
  assert.match(css, /\.battle-stage:fullscreen\s+\.battle-dock-layout/);
});

test('critical damage metadata is carried into the visual event stream', () => {
  const resolver = read('combat-core/core/actionResolver.js');
  const damage = read('combat-core/core/battleDamage.js');
  const events = read('runtime/combatEvents.js');
  const app = readUi();
  assert.match(resolver, /crit:\s*Boolean\(outcome\.crit\)/);
  assert.match(damage, /crit:\s*Boolean\(metadata\.crit\)/);
  assert.match(events, /DamageApplied:.*"crit"/);
  assert.match(app, /fx\.crit\s*\?\s*"crit"/);
  assert.match(require('node:fs').readFileSync('adapters/browser/modules/combatFx.mjs','utf8'), /e\.type\s*===\s*"Healed"/);
});

test('GUI serves the new UI modules and snapshot includes explicit reserve/incapacitated fields', async (t) => {
  const base = await startServer(t);
  for (const file of ['/modules/workspace.mjs', '/modules/combatPresentation.mjs']) {
    const response = await fetch(`${base}${file}`);
    assert.equal(response.status, 200, `${file} should be served`);
    assert.match(response.headers.get('content-type') || '', /javascript/);
  }
  const characterIcon = await fetch(`${base}/assets/shared/units/icons/ren.webp`);
  assert.equal(characterIcon.status, 200);
  assert.ok((characterIcon.headers.get("content-type") || "").includes("image/webp"));
  assert.equal(characterIcon.headers.get("x-portrait-fallback"), null);
  const iconResponse = await fetch(`${base}/assets/shared/units/icons/no-such-unit.webp`);
  assert.equal(iconResponse.status, 200);
  assert.match(iconResponse.headers.get('content-type') || '', /image\/svg\+xml/);
  const roster = await (await fetch(`${base}/api/characters`)).json();
  const started = await fetch(`${base}/api/start`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ party: roster.slice(0, 3).map((entry) => entry.id), seed: 909 }),
  });
  assert.equal(started.status, 200);
  let state = await started.json();
  for (let i = 0; i < 50 && !state.pending; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 20));
    state = await (await fetch(`${base}/api/state`)).json();
  }
  assert.ok(state.enemies.length > 0);
  assert.ok(state.enemies.every((enemy) => typeof enemy.reserve === 'boolean'));
  assert.ok(state.enemies.every((enemy) => typeof enemy.incapacitated === 'boolean'));
  assert.ok(state.enemies.every((enemy) => enemy.stats && Number.isFinite(enemy.stats.ATK)));
});

test('untargetable summons render as full disabled arena cards and shield feedback stays visible', () => {
  const view = read('adapters/browser/modules/combatPresentation.mjs');
  const css = readUiStyles(root);
  assert.match(view, /untargetableSummon[\s\S]*?unit\.passiveSummon[\s\S]*?unit\.targetableByEnemy\s*===\s*false/);
  assert.match(view, /passiveAllies[\s\S]*?unitCard\(unit, i, "ally"\)/);
  assert.match(view, /passiveEnemies[\s\S]*?unitCard\(unit, i, "enemy"\)/);
  assert.match(view, /hp-shield/);
  assert.match(css, /\.unit-portrait\.shielded[\s\S]*?box-shadow/);
});
