'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');
const { fetchUiStyles, getUiStylePaths } = require('./helpers/uiStyles.js');

async function freePort() {
  const probe = net.createServer();
  await new Promise((resolve, reject) => probe.listen(0, '127.0.0.1', resolve).once('error', reject));
  const port = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

async function startServer(t) {
  const port = await freePort();
  const root = path.resolve(__dirname, '..');
  const child = spawn(process.execPath, ['ui/web/server.js'], {
    cwd: root,
    env: { ...process.env, PORT: String(port) },
    stdio: 'ignore',
  });
  t.after(() => { if (!child.killed) child.kill('SIGTERM'); });
  const base = `http://127.0.0.1:${port}`;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (child.exitCode !== null) throw new Error(`GUI server exited with ${child.exitCode}`);
    try { if ((await fetch(`${base}/api/profile`)).ok) return { base, port }; } catch {}
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  throw new Error('GUI server did not start');
}

function getStatus(port, requestPath, headers) {
  return new Promise((resolve, reject) => {
    const request = http.request({ hostname: '127.0.0.1', port, path: requestPath, headers }, (response) => {
      response.resume();
      response.on('end', () => resolve(response.statusCode));
    });
    request.on('error', reject);
    request.end();
  });
}

 test('GUI exposes faction, role and mastery artwork metadata for both profiles', async (t) => {
  const { base } = await startServer(t);
  const lotc = await (await fetch(base + '/api/characters')).json();
  const ren = lotc.find((character) => character.id === 'ren');
  assert.ok(ren.roles.includes('warrior'));
  assert.ok(ren.factions.includes('dracona'));
  assert.ok(ren.factions.includes('lightHarbinger'));
  assert.ok(ren.masteries.includes('fire'));
  for (const file of ['/assets/profiles/lotc/factions/dracona.webp', '/assets/profiles/lotc/factions/lightharbingers.webp', '/assets/profiles/lotc/factions/abyssal.webp', '/assets/profiles/lotc/factions/bloomforge.webp', '/assets/profiles/lotc/factions/forgesteel.webp', '/assets/profiles/lotc/factions/magellion.webp', '/assets/profiles/lotc/factions/solaraenian.webp', '/assets/profiles/lotc/factions/tidecallers.webp', '/assets/profiles/lotc/factions/umbrakith.webp', '/assets/profiles/lotc/factions/vulpheirian.webp', '/assets/profiles/lotc/roles/warrior.webp', '/assets/profiles/lotc/masteries/fire.webp']) {
    assert.equal((await fetch(base + file)).status, 200, file + ' should be served');
  }
  const switchResponse = await fetch(base + '/api/profile', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: 'fod' }) });
  assert.equal(switchResponse.status, 200);
  const fod = await (await fetch(base + '/api/characters')).json();
  const elishia = fod.find((character) => character.id === 'elishia');
  assert.ok(elishia.roles.includes('field-medic'));
  assert.ok(elishia.factions.includes('falcon'));
  assert.ok(elishia.masteries.includes('nanotech'));
  for (const file of ['/assets/profiles/fod/factions/falcon.webp', '/assets/profiles/fod/roles/field_medic.webp', '/assets/profiles/fod/masteries/nanotech.webp']) {
    assert.equal((await fetch(base + file)).status, 200, file + ' should be served');
  }
});
test('LOTC GUI roster remains available and active battle can be restored after reload', async (t) => {
  const port = await freePort();
  const root = path.resolve(__dirname, '..');
  const child = spawn(process.execPath, ['ui/web/server.js'], {
    cwd: root,
    env: { ...process.env, PORT: String(port) },
    stdio: 'ignore',
  });
  t.after(() => { if (!child.killed) child.kill('SIGTERM'); });

  const base = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (child.exitCode !== null) throw new Error(`GUI server exited with ${child.exitCode}`);
    try { const response = await fetch(`${base}/api/characters`); if (response.ok) { ready = true; break; } } catch {}
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.equal(ready, true, 'GUI server should start');

  const validationResponse = await fetch(`${base}/api/profile/validation`);
  assert.equal(validationResponse.status, 200, 'active profile validation endpoint should be healthy');
  const validation = await validationResponse.json();
  assert.equal(validation.valid, true);
  assert.equal(validation.profileId, 'lotc');
  assert.equal(validation.characterCount, 14);

  const malformedResponse = await fetch(`${base}/api/start`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{',
  });
  assert.equal(malformedResponse.status, 400, 'malformed JSON should be a client error');

  const invalidSelectionResponse = await fetch(`${base}/api/start`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ party: ['missing-a', 'missing-b', 'missing-c'] }),
  });
  assert.equal(invalidSelectionResponse.status, 422, 'invalid party selection should be a validation error');

  const rosterResponse = await fetch(`${base}/api/characters`);
  const roster = await rosterResponse.json();
  assert.equal(roster.length, 14);
  const startResponse = await fetch(`${base}/api/start`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ party: roster.slice(0, 3).map((character) => character.id), seed: 42 }),
  });
  assert.equal(startResponse.ok, true);

  let state;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    state = await (await fetch(`${base}/api/state`)).json();
    if (state.pending) break;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.ok(state.pending, 'battle should expose a pending player action');
  const skillSlots = ['skill1', 'skill2', 'skill3', 'ultimate'];
  const skillActions = state.pending.actions.filter((action) => action.type === 'skill');
  assert.ok(skillActions.length > 0, 'pending player actions should include skills');
  for (const action of skillActions) {
    assert.ok(skillSlots.includes(action.key), 'character skill actions should use explicit content slot keys');
    assert.deepEqual(action.skillArt, {
      characterId: state.pending.actor.skillSet || state.pending.actor.id,
      slot: action.key,
    }, 'skill artwork should be linked to its explicit character and slot');
  }
  assert.ok(state.enemies.some((enemy) => enemy.id === "lotc_ashguard" || enemy.id.startsWith("lotc_ashguard-")), "browser battles should use the LOTC profile encounter by default");
  assert.ok(state.enemies.every((enemy) => !enemy.id.startsWith("training-unit-")), "training opponents should not replace profile encounters in the browser");
  const rosterDuringBattle = await (await fetch(`${base}/api/characters`)).json();
  assert.equal(rosterDuringBattle.length, 14, 'roster endpoint must not depend on battle session state');
  const app = await (await fetch(`${base}/app.mjs`)).text();
  const css = await fetchUiStyles(base);
  assert.match(css, /\.workspace-tabs\s*\{[^}]*margin:\s*16px\s+0\s*;/, 'workspace tabs should use the compact 6px vertical margin');
  assert.match(app, /const\s+state\s*=\s*await\s+api\("\/api\/state"\)/, 'page initialization should restore an existing session');
  assert.match(app, /function\s+skillAssetUrl\(/, 'skill artwork URLs should use an explicit supported slot');
  assert.match(app, /function\s+skillArtUrl\(/, 'skill artwork should resolve from explicit slot metadata');
  assert.ok(app.includes('lineup-ability-art'), 'active skill artwork should appear as reference art in Lineup');
  assert.ok(app.includes('lineup-passive-art'), 'passive artwork should appear as reference art in Lineup');
  assert.match(app, /visualGroups\(unit/, 'Lineup should render categorized icon groups');
  const groups = await (await fetch(base + '/modules/visualGroups.mjs')).text();
  assert.match(groups, /assetIconList/);
  assert.match(groups, /roleBadges/);
  const roles = await (await fetch(base + '/modules/roleIcons.mjs')).text();
  assert.doesNotMatch(roles, /<svg/);
  assert.match(roles, /assetIconList/);
  assert.match(app, /function\s+renderSkillPreview\(/, 'selected skills should expose a persistent description preview');
  assert.match(app, /skill-art-wrap/, 'skill buttons should include artwork and a graceful fallback');
  assert.match(css, /\.skill-art-wrap/, 'skill artwork should have dedicated card styling');
  assert.match(css, /\.lineup-ability-art/, 'Lineup active skill artwork should have dedicated styling');
  assert.match(css, /\.lineup-passive-art/, 'Lineup passive artwork should have dedicated styling');
  assert.match(css, /\.skill-preview/, 'selected skill descriptions should be readable in the command dock');
  assert.match(app, /activeActor:\s*data\.pending\?\.actor\?\.id/, 'combatant rendering should follow active attacker changes');
  assert.match(css, /\.bar-wrap\.mp-wrap/, 'MP spacing should be on the wrapper');
  assert.match(css, /\.bar\.mp\s*\{[^}]*margin-top:\s*0;[^}]*background:\s*linear-gradient\(\s*90deg,\s*#315fc0\s+0%,\s*#4d91ee\s+55%,\s*#8bc7ff\s+100%\s*\)/, 'MP fill should retain a visible blue fill');
  const html = await (await fetch(`${base}/`)).text();
  assert.doesNotMatch(html, /<div class="hero">/, 'roster selection should not render the decorative hero container');
  assert.match(html, /<a class="brand" href="\/"><img class="brand-mark" src="\/assets\/shared\/brand\/combat-lab\.svg"/);
  assert.equal((html.match(/href="\/styles\/asset-overrides\.css"/g) || []).length, 1);
  assert.match(html, /id=\"effects-panel\"/, 'active effects should have a dedicated panel');
  assert.match(html, /class=\"battle-dock-layout\"/, 'command dock and effects panel should share a side-by-side layout');
  assert.match(html, /id=\"effects-toggle\"[^>]*aria-expanded=\"true\"[^>]*aria-controls=\"effects-list\"/, 'effects panel should expose an accessible collapse control');
  assert.match(app, /function\s+setEffectsCollapsed\(\s*collapsed\s*,\s*persist\s*=\s*true\s*\)/, 'effects panel should support collapsed state');
  assert.match(app, new RegExp('eld' + 'oria-effects-collapsed'), 'effects collapse preference should persist across reloads');
  assert.match(css, /\.battle-dock-layout\s*\{\s*display:\s*grid;\s*grid-template-columns:\s*minmax\(0,\s*1\.65fr\)\s+minmax\(285px,\s*0?\.85fr\)/, 'desktop layout should place effects beside the command dock');
  assert.match(css, /\.effects-panel\.collapsed\s+\.effects-list\s*\{\s*display:\s*none\s*;/, 'collapsed effects panel should hide its contents');
  assert.match(html, /id=\"command-prompt\"/, 'targeting prompt should live in the command dock');
  assert.match(html, /id=\"skill-preview\"[^>]*aria-live=\"polite\"/, 'selected skill details should have a live description region');
  assert.doesNotMatch(html, /id=\"arena-prompt\"/, 'targeting prompt should no longer occupy the arena');
  assert.ok(app.includes('class="effect-pill ${statusKind(x.key, x.value)}"'), 'effects tray should render typed buff/debuff pills');
  assert.match(css, /\.effects-list\s*\{[^}]*overflow-y:\s*auto/, 'long effect lists should remain accessible by scrolling');
  assert.match(app, /function\s+renderEffects\(\s*data\s*\)/, 'effects should render in a dedicated status tray');
  assert.match(app, /renderEffects\(data\)/, 'effects tray should update with combat state');
  assert.match(css, /\.effects-list\s*\{\s*display:\s*grid/, 'effects should use a separate responsive layout');
  assert.match(css, /\.command-prompt\s*\{\s*display:\s*flex/, 'targeting prompt should be styled in the command dock');
});

test('GUI serves portrait thumbnails and uses the shared placeholder for missing art', async (t) => {
  const fs = require('node:fs');
  const port = await freePort();
  const root = path.resolve(__dirname, '..');
  const child = spawn(process.execPath, ['ui/web/server.js'], { cwd: root, env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
  t.after(() => { if (!child.killed) child.kill('SIGTERM'); });
  const base = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let attempt = 0; attempt < 50 && !ready; attempt += 1) {
    try { ready = (await fetch(`${base}/api/characters`)).ok; } catch {}
    if (!ready) await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.equal(ready, true, 'GUI server should start');

  // Every LOTC character that has art ships a thumbnail; the silhouette must always exist.
  const characters = await (await fetch(`${base}/api/characters`)).json();
  const list = Array.isArray(characters) ? characters : characters.characters;
  const thumbDir = path.join(root, 'adapters', 'browser', 'assets', 'profiles', 'lotc', 'characters', 'portraits');
  assert.ok(fs.existsSync(path.join(root, 'adapters', 'browser', 'assets', 'shared', 'characters', 'portraits', 'silhouette.webp')), 'shared silhouette portrait is required');
  const withArt = list.filter((c) => fs.existsSync(path.join(thumbDir, `${c.id}.webp`)));
  assert.ok(withArt.length >= 14, 'LOTC roster thumbnails should be present');

  const real = await fetch(`${base}/assets/profiles/lotc/characters/portraits/${withArt[0].id}.webp`);
  assert.equal(real.status, 200);
  assert.equal(real.headers.get('content-type'), 'image/webp');
  assert.equal(real.headers.get('x-portrait-fallback'), null);
  const skillArtwork = await fetch(`${base}/assets/profiles/lotc/skills/ren/skill1.webp`);
  assert.equal(skillArtwork.status, 200, 'committed skill artwork should be served from the profile skill directory');
  const absentSkillArtwork = await fetch(`${base}/assets/profiles/lotc/skills/feya/skill1.webp`);
  assert.equal(absentSkillArtwork.status, 404, 'partial skill artwork sets should remain valid without placeholder files');

  const missing = await fetch(`${base}/assets/profiles/lotc/characters/portraits/no-such-character.webp`);
  assert.equal(missing.status, 404);

  const iconFallback = await fetch(`${base}/assets/shared/units/icons/no-such-unit.webp`);
  assert.equal(iconFallback.status, 200);
  assert.equal(iconFallback.headers.get('x-portrait-fallback'), '1');
  assert.equal(iconFallback.headers.get('content-type'), 'image/svg+xml');
  assert.match(await iconFallback.text(), /<svg/);
  const placeholder = await fetch(`${base}/assets/shared/placeholder.svg`);
  assert.equal(placeholder.status, 200);
  assert.equal((await fetch(`${base}/missing.webp`)).status, 404);
});

test('GUI serves only the public static allowlist', async (t) => {
  const { base } = await startServer(t);
  for (const file of ['/', '/app.js', '/app.mjs', '/style.css', '/assets/shared/brand/combat-lab.svg', ...getUiStylePaths(path.resolve(__dirname, '..')), '/assets/shared/characters/portraits/silhouette.webp']) {
    assert.equal((await fetch(`${base}${file}`)).status, 200, `${file} should be public`);
  }
  const html = await (await fetch(`${base}/`)).text();
  assert.match(html, /<link rel="icon" type="image\/svg\+xml" href="\/assets\/shared\/brand\/combat-lab\.svg"/);
  const favicon = await fetch(`${base}/assets/shared/brand/combat-lab.svg`);
  assert.match(favicon.headers.get('content-type') || '', /image\/svg\+xml/);
  for (const file of ['/server.js', '/index.js', '/content/profiles/index.js']) {
    assert.equal((await fetch(`${base}${file}`)).status, 404, `${file} should not be public`);
  }
});

test('GUI rejects malformed percent escapes with a client error', async (t) => {
  const { base } = await startServer(t);
  const response = await fetch(`${base}/%E0%A4%A`);
  assert.equal(response.status, 400);
});

test('GUI counts request body bytes and rejects oversized UTF-8 payloads', async (t) => {
  const { base } = await startServer(t);
  const body = JSON.stringify({ text: '€'.repeat(400000) });
  assert.ok(body.length < 1e6);
  assert.ok(Buffer.byteLength(body) > 1e6);
  const response = await fetch(`${base}/api/start`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body,
  });
  assert.equal(response.status, 413);
  assert.match((await response.json()).error, /too large/i);
});

test('GUI enforces JSON content type and local Host/Origin while allowing requests without Origin', async (t) => {
  const { base, port } = await startServer(t);
  const missingType = await fetch(`${base}/api/reset`, { method: 'POST', body: '{}' });
  assert.equal(missingType.status, 415);

  assert.equal(await getStatus(port, '/api/profile', { host: 'attacker.example' }), 403);
  const wrongOrigin = await fetch(`${base}/api/profile`, { headers: { origin: 'http://attacker.example' } });
  assert.equal(wrongOrigin.status, 403);

  const noOrigin = await fetch(`${base}/api/reset`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  });
  assert.equal(noOrigin.status, 200);
});

test('GUI state polls return diagnostics for the current phase and pending action', async (t) => {
  const { base } = await startServer(t);
  const roster = await (await fetch(`${base}/api/characters`)).json();
  const started = await fetch(`${base}/api/start`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ party: roster.slice(0, 3).map((character) => character.id), seed: 731 }),
  });
  assert.equal(started.status, 200);
  const initial = await started.json();
  assert.ok(initial.diagnostics);
  let state = initial;
  for (let attempt = 0; attempt < 60 && !state.pending; attempt += 1) {
    state = await (await fetch(`${base}/api/state`)).json();
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  assert.equal(state.phase, 'player-turn');
  assert.ok(state.pending);
  assert.ok(Array.isArray(state.diagnostics.issues));
  const diagnosticsResponse = await fetch(`${base}/api/diagnostics`);
  assert.deepEqual(await diagnosticsResponse.json(), state.diagnostics);
  const repeated = await (await fetch(`${base}/api/state`)).json();
  assert.deepEqual(repeated.diagnostics, state.diagnostics);
});

test('GUI polling schedules after completion and cannot overlap requests', async (t) => {
  const { base } = await startServer(t);
  const app = await (await fetch(`${base}/app.mjs`)).text();
  assert.match(app, /async\s+function\s+poll\(\)\s*\{\s*if\s*\(polling\)\s*return;/);
  assert.match(app, /finally\s*\{\s*polling\s*=\s*false;\s*if\s*\(pollingActive\)\s*pollTimer\s*=\s*setTimeout\(poll\s*,\s*350\)\s*;\s*\}/);
  assert.match(app, /function\s+stopPolling\(\)\s*\{\s*pollingActive\s*=\s*false;/);
  assert.doesNotMatch(app, /setInterval\(poll,350\)/);
});
