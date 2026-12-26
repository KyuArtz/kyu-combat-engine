const test = require('node:test');
const assert = require('node:assert/strict');
const { makeActor } = require('../characters/actorFactory.js');
const { calculatePhysicalDamage, calculateMasteryDamage } = require('../systems/damage');
const { applyDamage, heal } = require('../systems/damageApplication');
const { addStatus } = require('../systems/statusEffects');
const cooldowns = require('../systems/cooldowns');
const { enemyTarget } = require('../combat-core/ai/targeting.js');
const { validatePolicy } = require('../combat-core/ai/enemyAI.js');

function actor(id, side, stats = {}) {
  return makeActor({
    id, name: id, side,
    stats: { HP: 100, MP: 30, ATK: 100, MPow: 80, DEF: 0, RES: 0, SPD: 10, CritRate: 0, Evasion: 0, masteryBonus: {}, masteryResistance: {}, ...stats },
  });
}
const effectiveStat = (unit, stat) => unit.stats[stat] ?? 0;

test('critical chance is bounded to 0–100 percent', () => {
  const attacker = actor('a', 'ally', { CritRate: 150 });
  const target = actor('t', 'enemy');
  assert.equal(calculatePhysicalDamage(attacker, target, effectiveStat, 1, true, () => 0.99).crit, true);
  attacker.stats.CritRate = -20;
  assert.equal(calculatePhysicalDamage(attacker, target, effectiveStat, 1, true, () => 0).crit, false);
});

test('negative defense cannot amplify damage or create a singular denominator', () => {
  const attacker = actor('a', 'ally');
  const target = actor('t', 'enemy', { DEF: -200, RES: -500 });
  const physical = calculatePhysicalDamage(attacker, target, effectiveStat, 1, false, () => 0.5);
  const mastery = calculateMasteryDamage(attacker, target, 'Plasma', effectiveStat, 1, false, () => 0.5);
  assert.equal(physical.damage, 100);
  assert.equal(mastery.damage, 80);
});

test('damage calculators reject invalid power and invalid RNG values', () => {
  const attacker = actor('a', 'ally');
  const target = actor('t', 'enemy');
  assert.throws(() => calculatePhysicalDamage(attacker, target, effectiveStat, -1), /Physical power/);
  assert.throws(() => calculateMasteryDamage(attacker, target, 'Plasma', effectiveStat, NaN), /Mastery power/);
  assert.throws(() => calculatePhysicalDamage(attacker, target, effectiveStat, 1, true, () => 1), /random\(\)/);
  assert.equal(calculatePhysicalDamage(attacker, target, effectiveStat, 1, false, () => { throw new Error('must not roll'); }).crit, false);
});

test('damage and healing reject negative or non-finite amounts', () => {
  const target = actor('t', 'enemy');
  assert.throws(() => applyDamage(target, -5, () => {}), /Damage amount/);
  assert.throws(() => applyDamage(target, Infinity, () => {}), /Damage amount/);
  assert.throws(() => heal(target, -5), /Healing amount/);
  assert.throws(() => heal(target, NaN), /Healing amount/);
  assert.equal(applyDamage(target, 0, () => {}), 0);
  assert.equal(heal(target, 0), 0);
});

test('status application validates input, initializes status storage and ignores defeated targets', () => {
  const target = actor('t', 'enemy');
  delete target.statuses;
  assert.equal(addStatus(target, 'burn', { turns: 2 }), true);
  assert.equal(target.statuses.burn.turns, 2);
  target.alive = false;
  assert.equal(addStatus(target, 'stun', { turns: 1 }), false);
  assert.throws(() => addStatus(target, '', {}), /Status ID/);
  assert.throws(() => addStatus(target, 'bad', null), /Status data/);
  assert.throws(() => addStatus(target, 'bad-duration', { turns: 0 }), /positive integer/);
  assert.throws(() => addStatus(target, 'bad-dot', { dotDamage: -1 }), /dotDamage/);
});

test('cooldown API validates costs and skill keys and clamps corrupt cooldowns', () => {
  const unit = actor('a', 'ally');
  assert.throws(() => cooldowns.actualCost(unit, -1), /Skill cost/);
  assert.throws(() => cooldowns.ready(unit, '', 1), /Skill key/);
  assert.equal(cooldowns.ready(unit, 'strike', 5), true);
  assert.equal(cooldowns.pay(unit, 5), true);
  assert.equal(unit.mp, 25);
  unit.cooldowns = { strike: -3, corrupt: NaN, later: 2 };
  cooldowns.tickCooldowns(unit);
  assert.deepEqual(unit.cooldowns, { strike: 0, corrupt: 0, later: 1 });
});

test('enemy targeting safely handles actors with missing or zero max HP', () => {
  const invalid = actor('invalid', 'ally');
  invalid.stats.HP = 0;
  invalid.hp = 0;
  const valid = actor('valid', 'ally');
  const state = { actors: [invalid, valid], party: { active: [invalid, valid] } };
  const selected = enemyTarget(state, { targetSelection: 'weakest' }, (s) => s.actors.filter((u) => u.alive && u.side === 'ally'));
  assert.equal(selected, invalid); // invalid HP ratio is treated as full health, stable first candidate
});

test('enemy AI rejects malformed thresholds and action targets', () => {
  assert.throws(() => validatePolicy({ id: 'bad', rules: [{ when: [{ type: 'hpRatioAtMost', value: 1.5 }], action: { type: 'basic' } }], fallback: { type: 'basic' } }), /hpRatioAtMost/);
  assert.throws(() => validatePolicy({ id: 'bad', rules: [], fallback: { type: 'skill' } }), /Invalid action/);
  assert.equal(validatePolicy({ id: 'ok', rules: [{ when: [{ type: 'chance', value: 0.25 }], action: { type: 'basic', target: 'current' } }], fallback: { type: 'basic' } }), true);
});
