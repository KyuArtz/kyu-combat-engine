const test = require('node:test');
const assert = require('node:assert/strict');
const { makeActor } = require('../characters/actorFactory.js');
const { addShield } = require('../systems/shields');
const { applyDamage } = require('../systems/damageApplication');
const { calculateMasteryDamage } = require('../systems/damage');
const { addStatus, effectiveStat: calculateEffectiveStat, processTurnStartStatuses, tickStatuses } = require('../systems/statusEffects');
const { tickCooldowns, ready } = require('../systems/cooldowns');
const { createEnemyAI } = require('../combat-core/ai/enemyAI.js');
const { createDefaultEffectHandlers } = require('../systems/effects/defaultHandlers');

function actor(id, side, stats = {}) {
  return makeActor({
    id, name: id, side,
    stats: { HP: 100, MP: 40, ATK: 20, MPow: 40, DEF: 0, RES: 0, SPD: 10, CritRate: 0, Evasion: 0, masteryBonus: {}, masteryResistance: {}, ...stats },
  });
}
const effectiveStat = (unit, stat) => unit.stats[stat] ?? 0;

test('damage-over-time resolves at turn start and shields absorb the tick first', () => {
  const source = actor('source', 'ally');
  const target = actor('target', 'enemy');
  target.statuses.burn = {
    dotDamage: 30, damageType: 'Plasma', turns: 2,
    sourceId: source.id, sourceSide: source.side,
    turnStart: { damageField: 'dotDamage', damageTypeField: 'damageType' },
  };
  addShield(target, 20, 2);
  processTurnStartStatuses(target, {
    state: { actors: [source, target] }, say() {},
    applyDamage: (unit, amount) => applyDamage(unit, amount, () => {}),
  });
  assert.equal(target.hp, 90);
  assert.equal(target.shields.length, 0);
  assert.equal(target.alive, true);
});

test('mastery resistance reduces damage before shields absorb the remainder', () => {
  const attacker = actor('attacker', 'ally');
  const target = actor('target', 'enemy');
  addStatus(target, 'plasmaWard', { stackable: true, turns: 2, resistancePercent: 25, resistanceType: 'Plasma' });
  addStatus(target, 'plasmaWard', { stackable: true, turns: 2, resistancePercent: 25, resistanceType: 'Plasma' });
  const outcome = calculateMasteryDamage(attacker, target, 'Plasma', effectiveStat, 1, false);
  assert.equal(outcome.damage, 20);
  addShield(target, 12, 2);
  applyDamage(target, outcome.damage, () => {});
  assert.equal(target.hp, 92);
  assert.equal(target.shields.length, 0);
});

test('reapplying a stackable DoT adds an independent stack and expires each duration independently', () => {
  const target = actor('target', 'enemy');
  const source = actor('source', 'ally');
  const tick = { damageField: 'dotDamage', damageTypeField: 'damageType' };
  addStatus(target, 'bleed', { stackable: true, turns: 2, dotDamage: 5, damageType: 'Plasma', turnStart: tick });
  addStatus(target, 'bleed', { stackable: true, turns: 1, dotDamage: 5, damageType: 'Plasma', turnStart: tick });
  assert.equal(target.statuses.bleed.stacks, 2);
  assert.deepEqual(target.statuses.bleed.stackDurations, [2, 1]);
  addStatus(target, 'focus', { stackable: true, stat: 'ATK', amount: 10, turns: 2 });
  addStatus(target, 'focus', { stackable: true, stat: 'ATK', amount: 10, turns: 1 });
  assert.equal(calculateEffectiveStat({}, target, 'ATK'), 24);
  processTurnStartStatuses(target, {
    state: { actors: [source, target] }, say() {},
    applyDamage: (unit, amount) => applyDamage(unit, amount, () => {}),
  });
  assert.equal(target.hp, 90); // two five-damage stacks
  tickStatuses(target);
  assert.deepEqual(target.statuses.bleed.stackDurations, [1]);
  assert.equal(target.statuses.bleed.stacks, 1);
  assert.equal(target.statuses.bleed.turns, 1);
  tickStatuses(target);
  assert.equal(target.statuses.bleed, undefined);
});

test('cooldown is not decremented on the first turn-start after the skill is used', () => {
  const user = actor('user', 'ally');
  user.cooldowns.burst = 2;
  user.cooldownFresh.burst = true;
  tickCooldowns(user);
  assert.equal(user.cooldowns.burst, 2);
  assert.equal(ready(user, 'burst', 0), false);
  tickCooldowns(user);
  assert.equal(user.cooldowns.burst, 1);
  tickCooldowns(user);
  assert.equal(user.cooldowns.burst, 0);
  assert.equal(ready(user, 'burst', 0), true);
});

test('enemy AI selects a ready skill when its HP threshold condition is met', () => {
  const player = actor('player', 'ally');
  const enemy = actor('enemy', 'enemy');
  enemy.hp = 40;
  enemy.aiPolicy = 'tactical';
  enemy.skillSet = 'caster';
  const skill = { key: 'finisher', name: 'Finisher', cost: 5, cooldown: 2, run() { return true; } };
  const state = { actors: [player, enemy] };
  const ai = createEnemyAI({
    state, skills: { caster: [skill] }, ready: () => true,
    alive: (s, side) => s.actors.filter((unit) => unit.alive && unit.side === side),
    basicAttack() {},
    policies: {
      tactical: {
        id: 'tactical',
        rules: [{ when: [{ type: 'hpRatioAtMost', value: 0.5 }, { type: 'skillReady', key: 'finisher' }], action: { type: 'skill', key: 'finisher', target: 'current' } }],
        fallback: { type: 'basic', target: 'current' },
      },
    },
  });
  const decision = ai.decide(enemy);
  assert.equal(decision.type, 'enemySkill');
  assert.equal(decision.skillKey, 'finisher');
  assert.equal(decision.targetId, player.id);
});

test('multi-hit skill stops when the target is defeated and reports landed hits', () => {
  const user = actor('user', 'ally');
  const target = actor('target', 'enemy');
  let calls = 0;
  const handlers = createDefaultEffectHandlers({
    state: { actors: [user, target] }, alive: (_state, side) => [user, target].filter((unit) => unit.alive && unit.side === side),
    hitMastery(_attacker, victim) {
      calls++;
      victim.hp -= 60;
      if (victim.hp <= 0) victim.alive = false;
      return { damage: 60, miss: false };
    },
    addShield() {}, addStatus() {}, applyDamage() {}, calculateMastery() {}, effectiveStat,
    heal() {}, hitPhysical() {}, makeActor() {},
  });
  const run = { actor: user, target, skill: { key: 'combo' }, results: {} };
  handlers.masteryMultiHit({ hits: [1, 1, 1, 1], element: 'Plasma', canCrit: false }, run);
  assert.equal(calls, 2);
  assert.equal(run.results.hitsLanded, 2);
  assert.deepEqual(run.results.hitDamages, [60, 60]);
  assert.equal(run.results.damage, 120);
  assert.equal(target.alive, false);
});
