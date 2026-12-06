
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createLotcActor, lotcCharacterIds, createLotcBattle, registerLotcRoster } = require("../content/lotc");
const { createSharedEffectHandlers, createSharedPassiveHandlers, createSharedSummonHandlers } = require("../content/shared/runtime");
const { createSkills } = require("../characters/skills");
const { makeActor } = require("../characters/actorFactory");
const { addShield } = require("../systems/shields");
const { addStatus } = require("../systems/statusEffects");
const { calculateMasteryDamage, calculatePhysicalDamage } = require("../systems/damage");

function enemy(id = "training-target", side = "enemy") {
  return makeActor({
    id, name: id, side,
    stats: { HP: 5000, MP: 100, ATK: 50, MPow: 50, DEF: 40, RES: 40, SPD: 60, CritRate: 0, Evasion: 0 },
  });
}

function createTestSkillSet() {
  const state = { actors: [], round: 1, battleTimers: {}, rng: { seed: 123, state: 123 } };
  const effectiveStat = (actor, stat) => actor.stats[stat] || 0;
  const alive = (currentState, side) => currentState.actors.filter((actor) => actor.alive && actor.side === side);
  const applyDamage = (target, amount) => {
    const dealt = Math.min(target.hp, Math.max(0, Math.floor(amount)));
    target.hp -= dealt;
    if (target.hp <= 0) target.alive = false;
    return dealt;
  };
  const context = {
    state, say() {}, random: () => 0.05, alive, effectiveStat,
    addShield: (actor, amount, turns) => addShield(actor, amount, turns),
    addStatus: (actor, id, data) => addStatus(actor, id, data),
    applyDamage,
    heal(actor, amount) {
      const before = actor.hp;
      actor.hp = Math.min(actor.stats.HP, actor.hp + Math.max(0, Math.floor(amount)));
      return actor.hp - before;
    },
    hitMastery(actor, target, type, power, canCrit, options = {}) {
      const result = calculateMasteryDamage(
        actor, target, type, effectiveStat, power, canCrit, () => 0.05,
        options.scalingStat || "MPow", options.critRateBonus || 0,
      );
      applyDamage(target, result.damage);
      return { ...result, miss: false };
    },
    hitPhysical(actor, target, power, canCrit) {
      const result = calculatePhysicalDamage(actor, target, effectiveStat, power, canCrit, () => 0.05);
      applyDamage(target, result.damage);
      return { ...result, miss: false };
    },
    makeActor,
    pay(actor, cost) { actor.mp = Math.max(0, actor.mp - cost); },
    ready() { return true; },
    tickCooldowns() {}, tickShields() {}, tickStatuses() {}, adjustCR() {},
  };
  context.effectHandlers = createSharedEffectHandlers(context);
  context.passiveHandlers = createSharedPassiveHandlers(context);
  context.summonHandlers = createSharedSummonHandlers(context);
  return { context, skills: createSkills(context) };
}

test("LOTC pack exposes 14 normalized playable character profiles", () => {
  assert.equal(lotcCharacterIds.length, 14);
  registerLotcRoster();
  const { createPlayableRoster } = require("../characters/roster");
  assert.equal(createPlayableRoster({ side: "ally" }).length, 14);
  for (const id of lotcCharacterIds) {
    const actor = createLotcActor(id);
    assert.equal(actor.skillSet, id);
    assert.equal(actor.stats.MPow > 0, true);
    assert.equal(actor.stats.Evasion, 5);
    assert.ok(actor.passive?.events);
  }
});

test("all 58 LOTC skill variants validate and execute", () => {
  const { context, skills } = createTestSkillSet();
  let executions = 0;
  for (const id of lotcCharacterIds) {
    for (const skill of skills.skills[id]) {
      const modes = skill.targeting === "mode" ? skill.modes.map((mode) => mode.id) : [undefined];
      for (const mode of modes) {
        const actor = createLotcActor(id, "ally");
        const foe = enemy();
        const ally = enemy("support-ally", "ally");
        context.state.actors = [actor, foe, ally];
        actor.passiveFlags = {};
        actor.passiveTimers = {};
        actor.statuses = {};
        actor.shields = [];
        actor.mp = actor.stats.MP;
        actor.hp = actor.stats.HP;
        foe.hp = foe.stats.HP;
        foe.alive = true;
        foe.statuses = {};
        foe.shields = [];
        ally.hp = ally.stats.HP;
        ally.alive = true;
        ally.statuses = {};
        ally.shields = [];
        const targeting = skill.targeting === "mode"
          ? skill.modes.find((candidate) => candidate.id === mode).targeting
          : skill.targeting;
        const target = targeting === "enemy" ? foe : targeting === "ally" ? ally : undefined;
        assert.equal(skill.run(actor, { target, mode }), true, `${id}/${skill.key}/${mode || ""}`);
        executions++;
      }
    }
  }
  assert.equal(executions, 58);
});

test("LOTC passive hooks and summon lifecycle are connected to battle events", () => {
  const { context, skills } = createTestSkillSet();
  const hexxana = createLotcActor("hexxana", "ally");
  const zenyxia = createLotcActor("zenyxia", "ally");
  const ren = createLotcActor("ren", "ally");
  const floribeth = createLotcActor("floribeth", "ally");
  const foe = enemy();
  context.state.actors = [hexxana, zenyxia, ren, floribeth, foe];

  skills.onBattleStart([hexxana, zenyxia]);
  assert.equal(hexxana.passiveFlags.veil, 1);
  assert.equal(zenyxia.passiveFlags.elementalAttunement, "Fire");
  assert.equal(zenyxia.stats.masteryBonus.Fire, 10);

  ren.hp = 500;
  skills.onDamageTaken(ren, 100, "Physical", 100, { kind: "direct" });
  assert.equal(ren.passiveFlags.renResilience, true);
  assert.equal(ren.passiveFlags.renFireReady, true);
  assert.equal(ren.statuses.renResilience_buff.amount, 15);

  floribeth.hp = 400;
  skills.onRoundStart();
  assert.ok(hexxana.shields.length || zenyxia.shields.length || ren.shields.length || floribeth.shields.length);

  const floribethSkill = skills.skills.floribeth.find((skill) => skill.key === "skill2");
  assert.equal(floribethSkill.run(floribeth, {}), true);
  const treant = context.state.actors.find((actor) => actor.summonBehavior === "elderTreant");
  assert.ok(treant);
  assert.equal(treant.targetableByEnemy, true);
  assert.equal(treant.statuses.elder_treant_taunt.taunt, true);
  const { enemyTarget } = require("../ai/targeting");
  assert.equal(enemyTarget(context.state, foe, context.alive), treant);
  const hpBefore = foe.hp;
  skills.summonTurn(treant);
  assert.ok(foe.hp < hpBefore);
});

test("LOTC battle wrapper validates and constructs a separate battle", () => {
  const { createHeadlessUI } = require("../core/headlessUI");
  const battle = createLotcBattle({
    ui: createHeadlessUI(),
    partyFactory: () => [createLotcActor("ren")],
    partyOrder: ["ren"],
    opponentFactory: () => [enemy()],
    maxTurns: 1,
  });
  assert.ok(battle.state);
  assert.equal(battle.state.round, 1);
  battle.close();
});
