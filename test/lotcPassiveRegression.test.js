"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const lotc = require("../content/profiles/lotc.js");
const { createSharedEffectHandlers, createSharedPassiveHandlers } = require("../content/shared/runtime.js");
const { addStatus, effectiveStat } = require("../systems/statusEffects");
const { createLotcEffectRules } = require("../content/lotc/effectRules.js");

function actor(id, side) {
  const unit = lotc.createActor(id, side);
  unit.alive = true;
  unit.hp = unit.stats.HP;
  unit.mp = unit.stats.MP;
  unit.statuses ||= {};
  unit.passiveFlags ||= {};
  unit.passiveTimers ||= {};
  return unit;
}

test("Evany converts five Mischief stacks into an Unbound skill with 50% bonus damage", () => {
  const evany = actor("evany", "ally");
  const target = actor("ren", "enemy");
  const state = { actors: [evany, target], round: 1 };
  const context = {
    state,
    profileEffectRules: createLotcEffectRules(),
    alive: (snapshot, side) => snapshot.actors.filter((unit) => unit.alive && unit.side === side),
    addStatus,
    addShield() {},
    heal() {},
    effectiveStat: (unit, stat) => effectiveStat(state, unit, stat),
    hitPhysical() {},
    hitMastery: (_actor, _target, _type, power) => { context.power = power; return { damage: 1 }; },
    random: () => 0.5,
  };
  const passive = createSharedPassiveHandlers(context).sharedPassive;
  passive(evany, { run: { results: { appliedStatusCount: 1, appliedDebuffCount: 0 } } }, { action: "mischiefOnDebuff" }, context);
  assert.equal(evany.passiveFlags.mischiefStacks, undefined, "ordinary buffs do not grant Mischief");
  for (let i = 0; i < 5; i++) passive(evany, { run: { results: { appliedStatusCount: 1, appliedDebuffCount: 1 } } }, { action: "mischiefOnDebuff" }, context);
  assert.equal(evany.passiveFlags.mischiefStacks, 5);
  passive(evany, {}, { action: "evanyPrepare" }, context);
  assert.equal(evany.passiveFlags.mischiefStacks, 0);
  assert.equal(evany.passiveFlags.unboundActive, true);
  const effects = createSharedEffectHandlers(context);
  const run = { actor: evany, target, skill: { key: "ultimate", tags: ["damaging"] }, results: {}, after: [] };
  effects.sharedAction.execute({ steps: [{
    action: "damage", target: "target", power: 1.8, element: "Dark", scalingStat: "MPow",
    consumeStacksFlag: "mischiefStacks", perStackPercent: 10, maxBonusPercent: 50,
  }] }, run);
  assert.equal(context.power, 2.7);
  passive(evany, { run }, { action: "evanyFinish" }, context);
  assert.equal(evany.passiveFlags.unboundActive, false);
  assert.ok(Object.keys(target.statuses).some((id) => id.startsWith("evany_chaos_")));
});

test("Molag gains Forge Heat on damage and scales direct-damage reduction per stack", () => {
  const molag = actor("molag", "ally");
  const state = { actors: [molag], round: 1 };
  const context = { state };
  const passive = createSharedPassiveHandlers(context).sharedPassive;
  for (let i = 0; i < 5; i++) {
    passive(molag, { amount: 100, damageType: "Physical", kind: "direct" }, { action: "molagForgeHeat" }, context);
  }
  assert.equal(molag.passiveFlags.forgeHeat, 5);
  assert.deepEqual(molag.passive.damageReductionPerStack, [{
    flag: "forgeHeat", percentPerStack: 10, maxPercent: 50, directOnly: true,
  }]);
});

test("Arzhelune only earns Focus after a turn without a damaging active skill", () => {
  const arzhelune = actor("arzhelune", "ally");
  const state = { actors: [arzhelune], round: 1 };
  const context = { state, alive: (snapshot, side) => snapshot.actors.filter((unit) => unit.alive && unit.side === side), addStatus, addShield() {}, heal() {}, hitPhysical() {}, hitMastery() {}, random: () => 0.5 };
  const passive = createSharedPassiveHandlers(context).sharedPassive;
  const effects = createSharedEffectHandlers(context);
  effects.sharedAction.execute({ steps: [{ action: "status", target: "self", id: "test_status", data: { turns: 1 } }] }, { actor: arzhelune, skill: { key: "offensive", tags: ["damaging"] }, target: arzhelune, results: {}, after: [] });
  passive(arzhelune, {}, { action: "focusIfNoDamage" }, context);
  assert.equal(arzhelune.passiveFlags.focus, undefined);
  effects.sharedAction.execute({ steps: [{ action: "status", target: "self", id: "test_status", data: { turns: 1 } }] }, { actor: arzhelune, skill: { key: "support", tags: ["support"] }, target: arzhelune, results: {}, after: [] });
  passive(arzhelune, {}, { action: "focusIfNoDamage" }, context);
  assert.equal(arzhelune.passiveFlags.focus, true);
});

test("Zenyxia can rotate elemental attunement", () => {
  const zenyxia = actor("zenyxia", "ally");
  const target = actor("ren", "enemy");
  const state = { actors: [zenyxia, target], round: 1 };
  const context = {
    state,
    profileEffectRules: createLotcEffectRules(),
    alive: (snapshot, side) => snapshot.actors.filter((unit) => unit.alive && unit.side === side),
    addStatus, addShield() {}, heal() {}, hitPhysical() {}, random: () => 0.05,
    hitMastery: (_actor, _target, _type, power) => { context.lastPower = power; return { damage: 1 }; },
  };
  const passive = createSharedPassiveHandlers(context).sharedPassive;
  passive(zenyxia, {}, { action: "zenyxiaAttune" }, context);
  assert.equal(zenyxia.passiveFlags.elementalAttunement, "Fire");
  assert.equal(zenyxia.stats.masteryBonus.Fire, 10);
  const effects = createSharedEffectHandlers(context);
  const cycleRun = { actor: zenyxia, target: zenyxia, skill: { key: "cycle", tags: ["setup"] }, results: {}, after: [] };
  effects.sharedAction.execute({ steps: [{ action: "special", id: "cycleElement" }] }, cycleRun);
  assert.equal(zenyxia.passiveFlags.elementalAttunement, "Water");
  assert.equal(zenyxia.stats.masteryBonus.Fire, undefined);
  assert.equal(zenyxia.stats.masteryBonus.Water, 10);
});


test("Zion gains Shadow stacks from applied marks and debuffs", () => {
  const zion = actor("zion", "ally");
  const state = { actors: [zion], round: 1 };
  const context = { state };
  const passive = createSharedPassiveHandlers(context).sharedPassive;
  passive(zion, { run: { results: { appliedStatusCount: 1, appliedDebuffCount: 2 } } }, { action: "zionBuildShadow" }, context);
  assert.equal(zion.passiveFlags.shadowStacks, 2);
  assert.equal(zion.statuses.zion_shadow.stat, "CritRate");
  assert.equal(zion.statuses.zion_shadow.amount, 6);
  assert.equal(zion.statuses.zion_shadow.damageReductionPercent, 4);
});
