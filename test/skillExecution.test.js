const test = require('node:test');
const assert = require('node:assert/strict');
const { makeActor } = require('../characters/actorFactory.js');
const { createSkillInterpreter } = require('../core/skillInterpreter');
const { pay, ready } = require('../systems/cooldowns');

function actor(id, side) {
  return makeActor({ id, name: id, side, stats: { HP: 100, MP: 40, ATK: 10, MPow: 10, DEF: 0, RES: 0, SPD: 10, CritRate: 0, Evasion: 0 } });
}

test('failed skill effects roll back combatant resources and state', () => {
  const user = actor('user', 'ally');
  const target = actor('target', 'enemy');
  const state = { actors: [user, target], rng: { seed: 123, state: 456 } };
  const interpreter = createSkillInterpreter({
    state, pay, ready, say() {},
    addStatus() {}, addShield() {}, alive() { return []; }, applyDamage() {}, heal() {},
    hitMastery() {}, hitPhysical() {}, makeActor() {},
    effectRegistry: { dispatch(_effect) { target.hp = 1; user.statuses.partial = { turns: 2 }; state.rng.state = 999; state.actors.push(actor('summon', 'ally')); state.battleTimers = { broken: { turns: 1 } }; throw new Error('effect failed'); } },
  });
  const skill = { key: 'burst', name: 'Burst', cost: 12, cooldown: 3, targeting: 'enemy', effects: [{}], tags: [] };
  assert.throws(() => interpreter.runSkill({ characterId: 'test' }, skill, user, { target }), /effect failed/);
  assert.equal(user.mp, 40);
  assert.equal(user.cooldowns.burst, undefined);
  assert.deepEqual(user.statuses, {});
  assert.equal(target.hp, 100);
  assert.equal(state.rng.state, 456);
  assert.equal(state.actors.length, 2);
  assert.equal(state.battleTimers, undefined);
});

test('skill interpreter rejects dead and wrong-side targets before charging MP', () => {
  const user = actor('user', 'ally');
  const ally = actor('ally-target', 'ally');
  const state = { actors: [user, ally] };
  const interpreter = createSkillInterpreter({
    state, pay, ready, say() {}, addStatus() {}, addShield() {}, alive() { return []; }, applyDamage() {}, heal() {},
    hitMastery() {}, hitPhysical() {}, makeActor() {}, effectRegistry: { dispatch() {} },
  });
  const skill = { key: 'bolt', name: 'Bolt', cost: 10, cooldown: 2, targeting: 'enemy', effects: [{}], tags: [] };
  assert.equal(interpreter.runSkill({ characterId: 'test' }, skill, user, { target: ally }), false);
  assert.equal(user.mp, 40);
  ally.side = 'enemy'; ally.alive = false;
  assert.equal(interpreter.runSkill({ characterId: 'test' }, skill, user, { target: ally }), false);
  assert.equal(user.mp, 40);
});


test('skill execution marks newly assigned cooldowns so the first later turn does not consume them', () => {
  const user = actor('user', 'ally');
  const target = actor('target', 'enemy');
  const state = { actors: [user, target] };
  const interpreter = createSkillInterpreter({
    state, pay, ready, say() {}, addStatus() {}, addShield() {}, alive() { return []; }, applyDamage() {}, heal() {},
    hitMastery() {}, hitPhysical() {}, makeActor() {}, effectRegistry: { dispatch() {} },
  });
  const skill = { key: 'burst', name: 'Burst', cost: 5, cooldown: 2, targeting: 'enemy', effects: [{}], tags: [] };
  assert.equal(interpreter.runSkill({ characterId: 'test' }, skill, user, { target }), true);
  assert.equal(user.cooldowns.burst, 2);
  assert.equal(user.cooldownFresh.burst, true);
});
