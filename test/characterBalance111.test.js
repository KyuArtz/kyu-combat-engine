"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const lotc = require("../content/lotc");
const { createMeo9Handler } = require("../content/profiles/fod");
const { createSharedEffectHandlers } = require("../content/shared/runtime");
const { createActionResolver } = require("../core/actionResolver");
const { addStatus } = require("../systems/statusEffects");
const { calculateMasteryDamage } = require("../systems/damage");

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

test("Ren's unspecified passive Fire bonus receives a documented initial value of 20% MPow", () => {
  const ren = actor("ren", "ally");
  const target = actor("rayza", "enemy", { DEF: 0, RES: 0 });
  ren.passiveFlags.renFireReady = true;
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
  const expected = calculateMasteryDamage(ren, target, "Fire", effectiveStat, 0.20, false, () => 0.99, "MPow", 0);
  assert.ok(fire);
  assert.equal(fire.amount, expected.damage);
  assert.equal(ren.passiveFlags.renFireReady, false);
  assert.match(ren.characterData.passiveSkill.description, /20% of his MPow/);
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
  assert.equal(h.hits.length, 8);
  assert.ok(h.hits.every((hit) => hit.critRateBonus === 20));
  assert.equal(arzhelune.passiveFlags.focus, false);
  for (const foe of foes) {
    const targetHits = h.hits.filter((hit) => hit.target === foe);
    assert.equal(targetHits.length, 4);
    assert.ok(targetHits.every((hit) => hit.element === "Nature" && hit.power === 0.5));
  }
});

test("Arzhelune's Focus critical-rate bonus also applies to physical multi-target skills", () => {
  const arzhelune = actor("arzhelune", "ally");
  const foes = [actor("ren", "enemy"), actor("rayza", "enemy")];
  const h = effectHarness([arzhelune, ...foes]);
  const skill2 = lotc.skillSets.find((entry) => entry.id === "arzhelune").definition.skills.find((skill) => skill.key === "skill2");
  arzhelune.passiveFlags.focus = true;
  h.effects.sharedAction.execute(skill2.effects[0], { actor: arzhelune, skill: skill2, results: {}, after: [] });
  assert.equal(h.hits.length, 2);
  assert.ok(h.hits.every((hit) => hit.element === "Physical" && hit.critRateBonus === 20));
  assert.equal(arzhelune.passiveFlags.focus, false);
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

test("Zenyxia's Prismatic Cataclysm reduces all active enemies' RES without weakness metadata", () => {
  const zenyxia = actor("zenyxia", "ally");
  const foes = [actor("ren", "enemy"), actor("rayza", "enemy")];
  const h = effectHarness([zenyxia, ...foes]);
  const ultimate = lotc.skillSets.find((entry) => entry.id === "zenyxia").definition.skills.find((skill) => skill.key === "ultimate");
  h.effects.sharedAction.execute(ultimate.effects[0], {
    actor: zenyxia, skill: ultimate, results: {}, after: [],
  });
  for (const foe of foes) {
    assert.equal(foe.statuses.elemental_resonance_break.stat, "RES");
    assert.equal(foe.statuses.elemental_resonance_break.amount, -15);
    assert.equal(foe.statuses.elemental_resonance_break.turns, 2);
  }
  assert.doesNotMatch(JSON.stringify(ultimate.effects), /weaknessBonusPercent/);
});

test("Meo-9 uses Elishia's ATK and scales from 75% to 100% during Nanotech Singularity", () => {
  const owner = { id: "elishia", side: "ally", alive: true, stats: { ATK: 240 }, statuses: {} };
  const summon = { id: "meo-9", name: "Meo-9", side: "ally", ownerId: "elishia", alive: true, stats: { ATK: 1 } };
  const target = { id: "enemy", side: "enemy", alive: true, summon: false };
  const state = { actors: [owner, summon, target] };
  const hits = [];
  const fod = require("../content/profiles/fod");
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
