"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const lotc = require("../content/profiles/lotc");
const { createSharedEffectHandlers, createSharedPassiveHandlers } = require("../content/shared/runtime");
const { addStatus, effectiveStat } = require("../systems/statusEffects");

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

test("Evany consumes three Mischief stacks on the next damaging skill for 20% bonus damage", () => {
  const evany = actor("evany", "ally");
  const target = actor("ren", "enemy");
  const state = { actors: [evany, target], round: 1 };
  const context = {
    state,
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
  for (let i = 0; i < 3; i++) passive(evany, { run: { results: { appliedStatusCount: 1, appliedDebuffCount: 1 } } }, { action: "mischiefOnDebuff" }, context);
  assert.equal(evany.passiveFlags.mischiefStacks, 3);
  const effects = createSharedEffectHandlers(context);
  const run = { actor: evany, target, skill: { key: "dark_burst", tags: ["damaging"] }, results: {}, after: [] };
  effects.sharedAction.execute({ steps: [{ action: "damage", target: "target", power: 1, element: "Dark", scalingStat: "MPow" }] }, run);
  assert.equal(context.power, 1.2);
  assert.equal(evany.passiveFlags.mischiefStacks, 0);
});

test("Molag's below-40% trigger grants a one-turn displacement immunity", () => {
  const molag = actor("molag", "ally");
  molag.hp = Math.floor(molag.stats.HP * 0.39);
  const state = { actors: [molag], round: 1 };
  const context = {
    state,
    addShield() {},
    addStatus,
    alive: (snapshot, side) => snapshot.actors.filter((unit) => unit.alive && unit.side === side),
  };
  const passive = createSharedPassiveHandlers(context).sharedPassive;
  assert.equal((molag.passive.immunities || []).includes("displacement"), false, "immunity is not permanent");
  passive(molag, {}, { action: "belowHpShield", flag: "molagFortitude", threshold: 40, shieldPercent: 18, turns: 1 }, context);
  assert.equal(addStatus(molag, "forced_move", { turns: 1, displacement: true }), false);
  assert.equal(molag.statuses.molag_displacement_immunity.turns, 1);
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
    alive: (snapshot, side) => snapshot.actors.filter((unit) => unit.alive && unit.side === side),
    addStatus, addShield() {}, heal() {}, hitPhysical() {}, random: () => 0.5,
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


test("Zion's Legacy Guard triggers on a mark or debuff, not on a buff", () => {
  const zion = actor("zion", "ally");
  const state = { actors: [zion], round: 1 };
  const context = { state, addStatus, addShield() {}, alive: (snapshot, side) => snapshot.actors.filter((unit) => unit.alive && unit.side === side) };
  const passive = createSharedPassiveHandlers(context).sharedPassive;
  passive(zion, { run: { results: { appliedStatusCount: 1, appliedDebuffCount: 0 } } }, { action: "reduceDamageOnDebuff" }, context);
  assert.equal(zion.statuses.umbrakith_legacy_guard, undefined);
  passive(zion, { run: { results: { appliedStatusCount: 1, appliedDebuffCount: 1 } } }, { action: "reduceDamageOnDebuff" }, context);
  assert.equal(zion.statuses.umbrakith_legacy_guard.damageReductionPercent, 5);
});
