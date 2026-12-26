"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const lotc = require("../content/lotc/index.js");
const { createMeo9Handler } = require("../content/profiles/fod.js");
const { createSharedEffectHandlers } = require("../content/shared/runtime.js");
const { createActionResolver } = require("../core/actionResolver");
const { createBattleDamageRuntime } = require("../core/battleDamage");
const { addStatus } = require("../systems/statusEffects");
const { addShield } = require("../systems/shields");
const { calculateMasteryDamage, calculatePhysicalDamage } = require("../systems/damage");
const { createEventBus } = require("../core/eventBus");

function actor(id, side, stats = {}) {
  const unit = lotc.createLotcActor(id, side);
  unit.alive = true;
  unit.hp = unit.stats.HP;
  unit.statuses ||= {};
  unit.passiveFlags ||= {};
  Object.assign(unit.stats, stats);
  return unit;
}

function effectHarness(actors) {
  const state = { actors, round: 1 };
  const hits = [];
  const context = {
    state,
    alive: (snapshot, side) => snapshot.actors.filter((unit) => unit.alive && unit.side === side),
    addStatus,
    addShield() {},
    heal() {},
    effectiveStat: (unit, stat) => Number(unit.stats[stat]) || 0,
    random: () => 0.99,
    hitPhysical: (source, target, power, canCrit, options = {}) => { hits.push({ source, target, element: "Physical", power, critRateBonus: options.critRateBonus || 0 }); return { damage: 1, miss: false }; },
    hitMastery: (source, target, element, power, canCrit, options = {}) => { hits.push({ source, target, element, power, critRateBonus: options.critRateBonus || 0 }); return { damage: 1, miss: false }; },
  };
  return { state, hits, context, effects: createSharedEffectHandlers(context) };
}

test("Ren's Dragonblood basic attack adds 15% MPow Fire damage", () => {
  const ren = actor("ren", "ally");
  const target = actor("rayza", "enemy", { DEF: 0, RES: 0 });
  ren.passiveFlags.dragonbloodState = true;
  const applied = [];
  const effectiveStat = (unit, stat) => Number(unit.stats[stat]) || 0;
  const resolver = createActionResolver({
    state: { round: 1 }, effectiveStat, say() {}, random: () => 0.99,
    applyDamage(unit, amount, type, source) {
      applied.push({ amount, type, source });
      unit.hp -= amount;
      if (unit.hp <= 0) unit.alive = false;
    },
  });
  resolver.basicAttack(ren, target);
  const fire = applied.find((entry) => entry.type === "Fire");
  const expected = calculateMasteryDamage(ren, target, "Fire", effectiveStat, 0.15, false, () => 0.99, "MPow", 0);
  assert.ok(fire);
  assert.equal(fire.amount, expected.damage);
  assert.equal(ren.passiveFlags.dragonbloodState, true);
  assert.match(ren.characterData.passiveSkill.description, /15% bonus Fire DMG/);
});

test("Arzhelune's ultimate fires four arrows at every active enemy", () => {
  const arzhelune = actor("arzhelune", "ally");
  const foes = [actor("ren", "enemy"), actor("rayza", "enemy")];
  const h = effectHarness([arzhelune, ...foes]);
  const ultimate = lotc.skillSets.find((entry) => entry.id === "arzhelune").definition.skills.find((skill) => skill.key === "ultimate");
  assert.match(ultimate.description, /four Nature-infused arrows/);
  arzhelune.passiveFlags.focus = true;
  h.effects.sharedAction.execute(ultimate.effects[0], {
    actor: arzhelune, skill: ultimate, results: {}, after: [],
  });
  assert.equal(h.hits.length, 10);
  assert.ok(h.hits.every((hit) => hit.critRateBonus === 20));
  assert.equal(arzhelune.passiveFlags.focus, false);
  for (const foe of foes) {
    const targetHits = h.hits.filter((hit) => hit.target === foe);
    assert.equal(targetHits.length, 5);
    assert.ok(targetHits.every((hit) => hit.element === "Nature" && hit.power === 0.5));
  }
});

test("Arzhelune's Focus critical-rate bonus also applies to physical multi-target skills", () => {
  const arzhelune = actor("arzhelune", "ally");
  const foes = [actor("ren", "enemy"), actor("rayza", "enemy")];
  const h = effectHarness([arzhelune, ...foes]);
  const skill2 = lotc.skillSets.find((entry) => entry.id === "arzhelune").definition.skills.find((skill) => skill.key === "skill2");
  arzhelune.passiveFlags.focus = true;
  h.effects.sharedAction.execute(skill2.effects[0], {
    actor: arzhelune, skill: skill2, target: foes[0], results: {}, after: [],
  });
  assert.equal(h.hits.length, 2);
  assert.ok(h.hits.every((hit) => hit.element === "Physical" && hit.critRateBonus === 20));
  assert.equal(arzhelune.passiveFlags.focus, 1);
});

test("physical damage calculations honor Arzhelune's Focus critical-rate bonus", () => {
  const arzhelune = actor("arzhelune", "ally", { CritRate: 0 });
  const target = actor("ren", "enemy", { DEF: 0 });
  const resolver = createActionResolver({
    state: { round: 1 }, effectiveStat: (unit, stat) => Number(unit.stats[stat]) || 0,
    applyDamage() {}, say() {}, random: () => 0.15,
  });
  const outcome = resolver.hitPhysical(arzhelune, target, 1, true, { critRateBonus: 20 });
  assert.equal(outcome.crit, true);
});

test("critical damage combines Bloodheat and Arzhelune's mark bonuses", () => {
  const attacker = actor("ren", "ally", { ATK: 100, CritRate: 100 });
  const target = actor("rayza", "enemy", { DEF: 0 });
  attacker.statuses.ren_bloodheat = { critDamageBonus: 10 };
  target.statuses.arzhelune_mark = { sourceId: attacker.id, critDamageBonusAgainstSource: 15 };
  const outcome = calculatePhysicalDamage(
    attacker, target, (unit, stat) => Number(unit.stats[stat]) || 0, 1, true, () => 0,
  );
  assert.equal(outcome.damage, 175);
  assert.equal(outcome.crit, true);
});

test("Rayza's multi-hit strike uses 25% Crit Rate and adds flat ATK power against control", () => {
  const rayza = actor("rayza", "ally");
  const target = actor("ren", "enemy");
  target.statuses.stun = { turns: 1, skipTurn: true };
  const h = effectHarness([rayza, target]);
  const skill1 = lotc.skillSets.find((entry) => entry.id === "rayza").definition.skills
    .find((skill) => skill.key === "skill1");
  h.effects.sharedAction.execute(skill1.effects[0], {
    actor: rayza, skill: skill1, target, results: {}, after: [],
  });
  assert.equal(h.hits.length, 3);
  assert.ok(h.hits.every((hit) => Math.abs(hit.power - 0.45) < 1e-9));
  assert.ok(h.hits.every((hit) =>
    hit.critRateBonus === 25 - rayza.stats.CritRate));
});

test("Molag spends five Forge Heat stacks to turn his next basic attack into Smite", () => {
  const molag = actor("molag", "ally", { ATK: 100 });
  const target = actor("rayza", "enemy", { DEF: 0, RES: 0 });
  molag.passiveFlags.forgeHeat = 5;
  const applied = [];
  const resolver = createActionResolver({
    state: { round: 1 }, effectiveStat: (unit, stat) => Number(unit.stats[stat]) || 0,
    addStatus, say() {}, random: () => 0.99,
    applyDamage(unit, amount, type, source) { applied.push({ unit, amount, type, source }); },
  });
  resolver.basicAttack(molag, target);
  assert.equal(applied.length, 1);
  assert.equal(applied[0].type, "Earth");
  assert.equal(applied[0].amount, calculateMasteryDamage(
    molag, target, "Earth", (unit, stat) => Number(unit.stats[stat]) || 0,
    0.8, true, () => 0.99, "ATK",
  ).damage);
  assert.equal(target.statuses.stagger.skipTurn, true);
  assert.equal(molag.passiveFlags.forgeHeat, 0);
  assert.equal(molag.passive.damageReductionPerStack[0].flag, "forgeHeat");
});

test("targeted basic-attack bonuses are driven by passive metadata", () => {
  const attacker = actor("ren", "ally", { ATK: 100, CritRate: 0 });
  const target = actor("rayza", "enemy", { DEF: 0 });
  attacker.passive = {
    targetedDamageBonus: {
      targetFlag: "aimedTargetId", percent: 20, consumeOnBasicAttack: true,
    },
  };
  attacker.passiveFlags.aimedTargetId = target.id;
  let actualDamage = 0;
  const resolver = createActionResolver({
    state: { round: 1 }, effectiveStat: (unit, stat) => Number(unit.stats[stat]) || 0,
    addStatus, say() {}, random: () => 0.99,
    applyDamage(_unit, amount) { actualDamage = amount; },
  });

  resolver.basicAttack(attacker, target);

  const baseDamage = calculatePhysicalDamage(
    attacker, target, (unit, stat) => Number(unit.stats[stat]) || 0, 1, false, () => 0.99,
  ).damage;
  assert.ok(actualDamage > baseDamage);
  assert.equal(attacker.passiveFlags.aimedTargetId, null);
});

test("Blessica reduces Dark damage and applies Blind only when her shield breaks", () => {
  const blessica = actor("blessica", "ally");
  const attacker = actor("ren", "enemy");
  const state = { actors: [blessica, attacker], round: 1, incomingPressureTelemetry: {} };
  const runtime = createBattleDamageRuntime({
    state, events: createEventBus(), say() {},
    effectiveStat: (unit, stat) => Number(unit.stats[stat]) || 0,
    formation: { deployFirstReserve: () => null },
    queueTriggeredReinforcements() {},
    getPassiveHooks: () => ({}), getSummonDestroyed: () => () => {},
    getSkillSet: () => ({ onBattleStart() {} }),
  });
  const hpBefore = blessica.hp;
  runtime.applyTargetDamage(blessica, 100, "Dark", attacker, { kind: "direct" });
  assert.equal(blessica.hp, hpBefore - 90);

  blessica.hp = blessica.stats.HP;
  const darkMasteryAttacker = actor("zion", "enemy");
  runtime.applyTargetDamage(blessica, 100, "Physical", darkMasteryAttacker, { kind: "direct" });
  assert.equal(blessica.hp, blessica.stats.HP - 90);

  const molag = actor("molag", "ally");
  const molagAttacker = actor("ren", "enemy");
  const molagState = { actors: [molag, molagAttacker], round: 1, incomingPressureTelemetry: {} };
  const molagRuntime = createBattleDamageRuntime({
    state: molagState, events: createEventBus(), say() {},
    effectiveStat: (unit, stat) => Number(unit.stats[stat]) || 0,
    formation: { deployFirstReserve: () => null },
    queueTriggeredReinforcements() {},
    getPassiveHooks: () => ({}), getSummonDestroyed: () => () => {},
    getSkillSet: () => ({ onBattleStart() {} }),
  });
  molag.passiveFlags.forgeHeat = 5;
  const molagHpBefore = molag.hp;
  molagRuntime.applyTargetDamage(molag, 100, "Physical", molagAttacker, { kind: "direct" });
  assert.equal(molag.hp, molagHpBefore - 50);
  const reflectedHp = molag.hp;
  molagRuntime.applyTargetDamage(molag, 100, "Physical", molagAttacker, { kind: "reflected" });
  assert.equal(molag.hp, reflectedHp - 100);

  blessica.hp = blessica.stats.HP;
  blessica.shields = [];
  addShield(blessica, 10, 2);
  addStatus(blessica, "celestial_aegis_break", {
    turns: 2,
    shieldBreakStatus: {
      id: "celestial_aegis_blind",
      data: { turns: 1, accuracyPenalty: 50, debuff: true },
    },
  });
  runtime.applyTargetDamage(blessica, 10, "Physical", attacker, {
    kind: "direct", actionType: "basic",
  });
  assert.equal(attacker.statuses.celestial_aegis_blind.accuracyPenalty, 50);
});

test("healing-share passives share with eligible allies and respect external-healing restrictions", () => {
  const floribeth = actor("floribeth", "ally");
  const ally = actor("ren", "ally");
  const restrictedAlly = actor("lunara", "ally");
  const foe = actor("zion", "enemy");
  const state = {
    actors: [floribeth, ally, restrictedAlly, foe], round: 1,
    incomingPressureTelemetry: {},
  };
  const runtime = createBattleDamageRuntime({
    state, events: createEventBus(), say() {},
    effectiveStat: (unit, stat) => Number(unit.stats[stat]) || 0,
    formation: { deployFirstReserve: () => null },
    queueTriggeredReinforcements() {},
    getPassiveHooks: () => ({}), getSummonDestroyed: () => () => {},
    getSkillSet: () => ({ onBattleStart() {} }),
  });
  floribeth.hp -= 100;
  ally.hp -= 100;
  restrictedAlly.hp -= 100;
  restrictedAlly.statuses.hollow_state = { noExternalHealing: true };
  const allyHp = ally.hp;
  const restrictedHp = restrictedAlly.hp;

  assert.equal(runtime.trackedHeal(floribeth, 100), 100);
  assert.equal(ally.hp, allyHp + 20);
  assert.equal(restrictedAlly.hp, restrictedHp);
});

test("Blessica purifies and deals bonus damage to enemies with Dark mastery", () => {
  const blessica = actor("blessica", "ally");
  const darkEnemy = actor("zion", "enemy");
  darkEnemy.statuses.power_up = { stat: "ATK", amount: 10, turns: 2 };
  const h = effectHarness([blessica, darkEnemy]);
  const skill2 = lotc.skillSets.find((entry) => entry.id === "blessica").definition.skills
    .find((skill) => skill.key === "skill2");
  h.effects.sharedAction.execute(skill2.effects[0], {
    actor: blessica, skill: skill2, target: darkEnemy, results: {}, after: [],
  });
  assert.ok(Math.abs(h.hits[0].power - 1.68) < 1e-9);
  assert.equal(darkEnemy.statuses.power_up, undefined);
});

test("Zenyxia's Prismatic Cataclysm hits with all four elements and grants four stacks", () => {
  const zenyxia = actor("zenyxia", "ally");
  const foes = [actor("ren", "enemy"), actor("rayza", "enemy")];
  const h = effectHarness([zenyxia, ...foes]);
  const ultimate = lotc.skillSets.find((entry) => entry.id === "zenyxia").definition.skills.find((skill) => skill.key === "ultimate");
  h.effects.sharedAction.execute(ultimate.effects[0], {
    actor: zenyxia, skill: ultimate, results: {}, after: [],
  });
  assert.equal(h.hits.length, 8);
  assert.deepEqual([...new Set(h.hits.map((hit) => hit.element))].sort(), ["Earth", "Fire", "Water", "Wind"]);
  assert.equal(zenyxia.passiveFlags.prismaticMastery, 4);
  assert.ok(zenyxia.statuses.prismatic_mastery);
});

test("Meo-9 uses Elishia's ATK and scales from 75% to 100% during Nanotech Singularity", () => {
  const owner = { id: "elishia", side: "ally", alive: true, stats: { ATK: 240 }, statuses: {} };
  const summon = { id: "meo-9", name: "Meo-9", side: "ally", ownerId: "elishia", alive: true, stats: { ATK: 1 } };
  const target = { id: "enemy", side: "enemy", alive: true, summon: false };
  const state = { actors: [owner, summon, target] };
  const hits = [];
  const fod = require("../content/profiles/fod.js");
  const elishiaSkills = fod.skillSets.find((entry) => entry.characterId === "elishia").skills;
  assert.match(elishiaSkills.find((skill) => skill.key === "skill3").description, /75% of Elishia's ATK/);
  assert.match(elishiaSkills.find((skill) => skill.key === "ultimate").description, /100% of Elishia's ATK/);
  const handler = createMeo9Handler({
    state,
    alive: (snapshot, side) => snapshot.actors.filter((unit) => unit.alive && unit.side === side),
    effectiveStat: (unit, stat) => Number(unit.stats[stat]) || 0,
    heal() {},
    hitPhysical: (source, victim, power) => hits.push({ source, victim, power }),
  });
  handler(summon);
  assert.equal(summon.stats.ATK, 240);
  assert.equal(hits[0].power, 0.75);
  owner.statuses.nano_singularity_atk = { amount: 15, turns: 3 };
  handler(summon);
  assert.equal(hits[1].power, 1.0);
});
