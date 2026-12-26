
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createLotcActor, lotcCharacterIds, createLotcBattle, registerLotcRoster } = require("../content/lotc/index.js");
const { createSharedEffectHandlers, createSharedPassiveHandlers, createSharedSummonHandlers } = require("../content/shared/runtime.js");
const { createSkills } = require("../characters/skills.js");
const { makeActor } = require("../characters/actorFactory.js");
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
  return {
    context,
    skills: createSkills(context, {
      characterSkillData: require("../content/lotc/index.js").skillData,
    }),
  };
}

test("LOTC pack exposes 14 normalized playable character profiles", () => {
  assert.equal(lotcCharacterIds.length, 14);
  registerLotcRoster();
  const { createPlayableRoster } = require("../characters/roster.js");
  assert.equal(createPlayableRoster({ side: "ally" }).length, 14);
  for (const id of lotcCharacterIds) {
    const actor = createLotcActor(id);
    assert.equal(actor.skillSet, id);
    assert.equal(actor.stats.MPow > 0, true);
    assert.equal(actor.stats.Evasion, 5);
    assert.ok(actor.passive?.events);
  }
});

test("all 56 LOTC active skills validate and execute", () => {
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
  assert.equal(executions, 56);
});

test("revamped LOTC passives and Bloom Golem summon are connected to battle events", () => {
  const { context, skills } = createTestSkillSet();
  const hexxana = createLotcActor("hexxana", "ally");
  const zenyxia = createLotcActor("zenyxia", "ally");
  const ren = createLotcActor("ren", "ally");
  const floribeth = createLotcActor("floribeth", "ally");
  const foe = enemy();
  context.state.actors = [hexxana, zenyxia, ren, floribeth, foe];

  skills.onBattleStart([hexxana, zenyxia]);
  skills.onDamageDealt(hexxana, foe, 50, "Dark", { kind: "direct" });
  assert.equal(foe.statuses.hexxana_mark_def.amount, -10);
  assert.equal(foe.statuses.hexxana_mark_res.amount, -10);
  assert.equal(zenyxia.passiveFlags.elementalAttunement, "Fire");
  assert.equal(zenyxia.stats.masteryBonus.Fire, 10);

  ren.hp = 500;
  for (let i = 0; i < 5; i++) skills.onDamageTaken(ren, 100, "Physical", 100, { kind: "direct" });
  assert.equal(ren.passiveFlags.bloodheatStacks, 5);
  assert.equal(ren.passiveFlags.dragonbloodState, true);
  assert.equal(ren.statuses.ren_bloodheat.critDamageBonus, 10);

  skills.onRoundStart();
  assert.equal(floribeth.passiveFlags.bloomStacks, 1);

  const floribethSkill = skills.skills.floribeth.find((skill) => skill.key === "skill2");
  assert.equal(floribethSkill.run(floribeth, {}), true);
  const golem = context.state.actors.find((actor) => actor.name === "Bloom Golem");
  assert.ok(golem);
  assert.equal(golem.targetableByEnemy, true);
  assert.equal(golem.stats.HP, Math.floor(floribeth.stats.HP * 0.15));
  assert.equal(golem.stats.MPow, floribeth.stats.MPow);
  assert.equal(golem.statuses.summon_taunt.taunt, true);
  const { enemyTarget } = require("../combat-core/ai/targeting.js");
  assert.equal(enemyTarget(context.state, foe, context.alive), golem);
  const hpBefore = foe.hp;
  skills.onTurnEnd(floribeth);
  assert.ok(foe.hp < hpBefore);
});

test("Evany's Uncaged Mischief can fail a skill and damage its user", () => {
  const { context, skills } = createTestSkillSet();
  const evany = createLotcActor("evany", "ally");
  const foe = enemy();
  context.state.actors = [evany, foe];
  evany.statuses.uncaged_mischief = { turns: 2, skillFailChance: 30, selfDamagePercent: 10 };
  const hpBefore = evany.hp;
  const foeHpBefore = foe.hp;
  const skill1 = skills.skills.evany.find((skill) => skill.key === "skill1");
  assert.equal(skill1.run(evany, { target: foe }), true);
  assert.equal(evany.hp, hpBefore - Math.floor(evany.stats.HP * 0.10));
  assert.equal(foe.hp, foeHpBefore);
  assert.equal(evany.statuses.uncaged_mischief, undefined);
});

test("Feya's ascended Ember Dash spends half current MP and has no cooldown", () => {
  const { context, skills } = createTestSkillSet();
  const feya = createLotcActor("feya", "ally");
  const foe = enemy();
  context.state.actors = [feya, foe];
  const ultimate = skills.skills.feya.find((skill) => skill.key === "ultimate");
  const dash = skills.skills.feya.find((skill) => skill.key === "skill2");
  const mpBeforeUltimate = feya.mp;
  assert.equal(ultimate.run(feya, {}), true);
  assert.equal(feya.passiveFlags.feyaAscended, true);
  assert.equal(feya.mp, mpBeforeUltimate - ultimate.cost);
  feya.cooldowns.skill2 = 2;
  const mpAfterUltimate = feya.mp;
  const firstCost = Math.floor(feya.mp * 0.5);
  assert.equal(dash.run(feya, {}), true);
  assert.equal(feya.mp, mpAfterUltimate - firstCost);
  assert.equal(feya.cooldowns.skill2, 0);
  const secondCost = Math.floor(feya.mp * 0.5);
  assert.equal(dash.run(feya, {}), true);
  assert.equal(feya.mp, mpAfterUltimate - firstCost - secondCost);
});

test("Arzhelune and Evany receive their miss and control-triggered passive events", () => {
  const { context, skills } = createTestSkillSet();
  const arzhelune = createLotcActor("arzhelune", "ally");
  const evany = createLotcActor("evany", "ally");
  const markedEnemy = enemy("marked-enemy");
  const allyTarget = enemy("ally-target", "ally");
  context.state.actors = [arzhelune, evany, markedEnemy, allyTarget];
  markedEnemy.statuses.arzhelune_mark = { sourceId: arzhelune.id, accuracyPenalty: 20 };

  skills.onMissedAttack(markedEnemy, allyTarget);
  assert.equal(arzhelune.passiveFlags.focus, true);
  skills.onControlSkip(markedEnemy, { skipTurn: true });
  assert.equal(evany.passiveFlags.mischiefStacks, 1);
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
