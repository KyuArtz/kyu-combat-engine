'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const net = require('node:net');
const path = require('node:path');
const registry = require('../content/profiles/index.js');

async function freePort() {
  const probe = net.createServer();
  await new Promise((resolve, reject) => probe.listen(0, '127.0.0.1', resolve).once('error', reject));
  const port = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

test('FOD profile normalizes the full 20-character roster and creates actors', () => {
  const profile = registry.loadProfile('fod');
  assert.equal(profile.characterIds.length, 20);
  assert.equal(profile.listCharacters().length, 20);
  const pulse = profile.createActor('pulse7', 'ally');
  assert.equal(pulse.id, 'pulse7');
  assert.equal(pulse.side, 'ally');
  assert.equal(pulse.stats.MPow, profile.source.charactersInfo.pulse7.stats.Mpow);
  assert.ok(pulse.capabilities.includes('synthetic'));
  const elishia = profile.createActor('elishia', 'enemy');
  assert.equal(elishia.side, 'enemy');
  assert.ok(elishia.stats.HP > 0);
});

test('FOD gameplay kits expose explicit executable skills for the full roster', () => {
  const profile = registry.loadProfile('fod');
  const skillSets = new Map(profile.skillSets.map((entry) => [entry.characterId, entry]));
  assert.equal(skillSets.size, 20);
  for (const id of profile.characterIds) {
    const skills = skillSets.get(id).skills;
    assert.equal(skills.length, 4);
    for (const skill of skills) {
      assert.ok(skill.description);
      const variants = skill.targeting === 'mode' ? skill.modes : [skill];
      for (const variant of variants) {
        assert.equal(variant.effects[0].type, 'sharedAction');
        assert.ok(variant.effects[0].steps.some((step) => [
          'damage', 'heal', 'shield', 'status', 'buff', 'debuff', 'dot', 'cleanse', 'summon',
        ].includes(step.action)));
      }
    }
  }
  const meo9 = skillSets.get('elishia').skills.find((skill) => skill.key === 'skill3');
  assert.equal(meo9.effects[0].steps[0].action, 'summon');
  assert.equal(meo9.effects[0].steps[0].handler, 'fodMeo9');

  const { createHeadlessUI } = require('../core/headlessUI');
  const { createEventBus } = require('../core/eventBus');
  const battle = profile.createBattle({
    ui: createHeadlessUI(), output: { log() {} }, events: createEventBus(),
    partyFactory: () => profile.characterIds.map((id) => profile.createActor(id, 'ally')),
    partyOrder: profile.characterIds, opponentFactory: () => [], maxActive: 3, enemyMaxActive: 2, maxTurns: 2,
  });
  assert.ok(battle);
  battle.close();
});

test('FOD battle preserves invalid numeric options for engine validation', () => {
  const profile = registry.loadProfile('fod');
  assert.throws(() => profile.createBattle({ maxActive: 0 }), /maxActive must be an integer from 1 to 5/);
  assert.throws(() => profile.createBattle({ maxTurns: 0 }), /maxTurns must be a positive integer/);
});

test('browser server switches profiles and returns the selected roster', async (t) => {
  const port = await freePort();
  const root = path.resolve(__dirname, '..');
  const child = spawn(process.execPath, ['ui/web/server.js'], { cwd: root, env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
  t.after(() => { if (!child.killed) child.kill('SIGTERM'); });
  const base = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let i = 0; i < 60; i += 1) {
    if (child.exitCode !== null) throw new Error(`Combat Lab server exited with ${child.exitCode}`);
    try { const res = await fetch(`${base}/api/profile`); if (res.ok) { ready = true; break; } } catch {}
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  assert.equal(ready, true, 'server should start');
  const profileResponse = await fetch(`${base}/api/profile`);
  const profile = await profileResponse.json();
  assert.deepEqual(profile.available.map((p) => p.id).sort(), ['fod', 'lotc']);
  const switchResponse = await fetch(`${base}/api/profile`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: 'fod' }) });
  assert.equal(switchResponse.ok, true);
  const switched = await switchResponse.json();
  assert.equal(switched.active.id, 'fod');
  assert.equal(switched.characters.length, 20);
  const roster = await (await fetch(`${base}/api/characters`)).json();
  assert.equal(roster.length, 20);
  assert.equal(roster.some((entry) => entry.id === 'pulse7'), true);
  const switchBack = await fetch(`${base}/api/profile`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: 'lotc' }) });
  assert.equal(switchBack.ok, true);
  const back = await switchBack.json();
  assert.equal(back.active.id, 'lotc');
  assert.equal(back.characters.length, 14);
});
