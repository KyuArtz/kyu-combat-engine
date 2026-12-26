"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const profile = require("../content/profiles/fod.js");
const { createFodPassiveHandlers } = require("../content/fod/passives.js");
const { createPassiveRegistry } = require("../systems/passives/registry");

function harness() {
  const state = { actors: [], round: 1 };
  const alive = (snapshot, side) => snapshot.actors.filter((unit) => unit.alive && (!side || unit.side === side));
  const addStatus = (target, id, data) => {
    target.statuses ||= {};
    const previous = target.statuses[id];
    if (previous && data.stackable) {
      target.statuses[id] = { ...previous, ...data, stacks: Math.min(data.maxStacks || 99, (previous.stacks || 1) + 1) };
    } else target.statuses[id] = { ...data, ...(data.stackable ? { stacks: 1 } : {}) };
    return true;
  };
  const addShield = (target, amount, turns) => { target.shields ||= []; target.shields.push({ value: amount, turns }); };
  const heal = (target, amount) => { const before = target.hp; target.hp = Math.min(target.stats.HP, target.hp + amount); return target.hp - before; };
  const hitMastery = (actor, target, type, power, canCrit, options) => { state.hits.push({ actor, target, type, power, options }); return { damage: 1 }; };
  const makeActor = (data) => ({ ...data, alive: true, hp: data.stats.HP, mp: data.stats.MP || 0, statuses: {}, shields: [], passiveFlags: {}, passiveTimers: {} });
  state.hits = [];
  const context = { state, alive, addStatus, addShield, heal, hitMastery, makeActor };
  return { state, context, handlers: createFodPassiveHandlers(context).fodPassive };
}

function actor(id, side = "ally", hp = 1000) {
  const unit = profile.createActor(id, side);
  unit.stats.HP = hp;
  unit.hp = hp;
  unit.stats.MP = unit.stats.MP || 100;
  unit.mp = unit.stats.MP;
  unit.statuses = {};
  unit.passiveFlags ||= {};
  unit.passiveTimers ||= {};
  return unit;
}

test("all 20 FOD actors now carry executable, validated passive event definitions", () => {
  for (const id of profile.characterIds) {
    const unit = profile.createActor(id);
    assert.ok(unit.passive?.name, `${id} has passive metadata`);
    const hasEventHandler = Object.values(unit.passive.events || {}).flat().some((entry) => entry.handler === "fodPassive");
    const hasStaticModifier = Boolean(unit.passive.conditionalDamageMods?.length || unit.passive.damageTakenPercent || unit.passive.immunities?.length);
    const zackrySkillPassive = id === "zackry" && profile.skillSets.find((set) => set.characterId === id).skills.some((skill) => JSON.stringify(skill).includes("evasionPenalty"));
    assert.ok(hasEventHandler || hasStaticModifier || zackrySkillPassive, `${id} has an executable passive modifier`);
    const registry = createPassiveRegistry({ passiveHandlers: { fodPassive() {} } });
    if (hasEventHandler) assert.doesNotThrow(() => registry.dispatch(unit, Object.keys(unit.passive.events)[0]));
  }
});

test("Elishia's battle-start boost and Nanotech skill discount are wired", () => {
  const h = harness();
  const elishia = actor("elishia");
  h.state.actors.push(elishia);
  h.handlers(elishia, {}, { action: "elishiaStart" });
  assert.equal(elishia.statuses.biotech_overdrive.amount, 10);
  assert.equal(elishia.statuses.biotech_evasion.amount, 10);
  h.handlers(elishia, { skill: { tags: ["nanotech"] } }, { action: "elishiaSkill" });
  assert.equal(elishia.passiveFlags.nextSkillDiscount, 8);
});

test("Evalete's Catalyst Wing pulses on every second owner turn and can be destroyed", () => {
  const h = harness();
  const evalete = actor("evalete");
  const ally = actor("ps");
  ally.hp = 500;
  h.state.actors.push(evalete, ally);
  h.handlers(evalete, {}, { action: "evaleteDeploy" });
  const wing = h.state.actors.find((unit) => unit.id === "evalete-catalyst-wing");
  assert.ok(wing);
  assert.equal(wing.summonTurns, 12);
  h.handlers(evalete, {}, { action: "evaletePulse" });
  assert.equal(ally.hp, 500, "first owner turn does not pulse");
  h.handlers(evalete, {}, { action: "evaletePulse" });
  assert.equal(ally.hp, 580, "pulse occurs at the start of owner turn 2");
  assert.equal(ally.shields.at(-1).value, 100);
  wing.alive = false;
  h.handlers(evalete, {}, { action: "evaletePulse" });
  assert.equal(ally.hp, 580, "destroying the Wing disables future pulses");
});

test("Jazen, Zenki, Mirazhel and P.S. react to their correct combat events", () => {
  const h = harness();
  const jazen = actor("jazen");
  h.handlers(jazen, { kind: "direct", amount: 101 }, { action: "jazenHit" });
  assert.equal(jazen.statuses.jazen_recoil.amount, 10);
  assert.equal(jazen.statuses.jazen_recoil.stacks, 1);
  h.handlers(jazen, { kind: "direct", amount: 101 }, { action: "jazenHit" });
  assert.equal(jazen.statuses.jazen_recoil.stacks, 2);

  const zenki = actor("zenki");
  h.handlers(zenki, {}, { action: "zenkiTurn" });
  assert.equal(zenki.statuses.unobserved_evasion.amount, 12);
  assert.equal(zenki.statuses.unobserved_evasion.turns, undefined, "evasion persists until damage removes it");
  h.handlers(zenki, {}, { action: "zenkiDamaged" });
  assert.equal(zenki.statuses.unobserved_evasion, undefined);

  const mirazhel = actor("mirazhel");
  const foe = actor("zackry", "enemy");
  h.state.actors.push(mirazhel, foe);
  h.handlers(mirazhel, { kind: "direct", target: foe }, { action: "mirazhelHit" });
  assert.equal(foe.statuses.phantom_mark.damageTakenPercent, 10);

  const ps = actor("ps");
  h.handlers(ps, { kind: "direct", damageType: "Anomaly", target: foe }, { action: "psHit" });
  assert.equal(foe.statuses.ps_anomaly_def.amount, -10);
  assert.equal(foe.statuses.ps_anomaly_res.amount, -10);
});

test("Lucaz, Clarke, Liezli and Verra passive state is consumed or applied correctly", () => {
  const h = harness();
  const lucaz = actor("lucaz");
  h.handlers(lucaz, { kind: "direct" }, { action: "lucazHit" });
  h.handlers(lucaz, { kind: "direct" }, { action: "lucazHit" });
  assert.equal(lucaz.passiveFlags.lucazCryoReady, true);
  h.handlers(lucaz, { skill: { tags: ["damaging"] } }, { action: "lucazSkill" });
  assert.equal(lucaz.statuses.lucaz_cryo_bonus.nextSkillDamagePercent, 20);
  const { consumeNextSkillDamageModifier } = require("../systems/statusEffects");
  assert.equal(consumeNextSkillDamageModifier(lucaz, "lucaz-next", "Cryogenic"), 20);
  assert.equal(lucaz.statuses.lucaz_cryo_bonus, undefined);

  const clarke = actor("clarke");
  h.handlers(clarke, {}, { action: "clarkeEvade" });
  assert.equal(clarke.statuses.phase_advantage.nextSkillDamagePercent, 20);

  const liezli = actor("liezli");
  const patient = actor("ps");
  patient.hp = 300;
  h.state.actors.push(liezli, patient);
  h.handlers(liezli, { target: patient }, { action: "liezliAllyHit" });
  assert.equal(liezli.passiveFlags.liezliHealReady, true);

  const verra = actor("verra");
  h.state.actors.push(verra);
  h.handlers(verra, { run: { results: { healedTargets: [patient.id] } } }, { action: "verraSkill" });
  assert.equal(patient.statuses.verra_toxic_resistance.resistancePercent, 10);
});

test("Galloz, Tekushiki and PULSE-7 charge and resolve their passive payloads", () => {
  const h = harness();
  const galloz = actor("galloz");
  const foe = actor("zackry", "enemy");
  h.state.actors.push(galloz, foe);
  for (let i = 0; i < 3; i++) h.handlers(galloz, { kind: "direct", actionType: "skill", target: foe, skillKey: `skill${i}` }, { action: "gallozHit" });
  assert.equal(galloz.passiveFlags.gallozCharges, 3);
  assert.equal(galloz.statuses.galloz_charge.turns, 3);
  h.handlers(galloz, { skill: { key: "ultimate", tags: ["damaging"] } }, { action: "gallozSkill" });
  assert.equal(galloz.passiveFlags.gallozCharges, 0);
  assert.equal(foe.statuses.reactor_radiation.damageType, "Nuclear");

  const tekushiki = actor("tekushiki");
  h.handlers(tekushiki, { kind: "direct", target: foe }, { action: "tekushikiHit" });
  h.handlers(tekushiki, { kind: "direct", target: foe }, { action: "tekushikiHit" });
  h.handlers(tekushiki, { kind: "direct", target: foe }, { action: "tekushikiHit" });
  assert.equal(foe.statuses.corrosion, undefined);
  assert.equal(foe.statuses.tekushiki_poison.damageType, "Toxic");

  const pulse = actor("pulse7");
  for (let i = 0; i < 3; i++) {
    h.handlers(pulse, {}, { action: "pulseSkillStart" });
    h.handlers(pulse, { skill: { key: `skill${i}`, tags: ["support"] } }, { action: "pulseSkill" });
  }
  const mpBefore = pulse.mp;
  h.handlers(pulse, {}, { action: "pulseSkillStart" });
  h.handlers(pulse, { skill: { key: "ultimate", tags: ["damaging"] } }, { action: "pulseSkill" });
  assert.equal(pulse.passiveFlags.pulseCharges, 0);
  assert.equal(pulse.statuses.pulse_charge, undefined);
  assert.equal(pulse.mp, Math.min(pulse.stats.MP, mpBefore + 6));
});

test("GDB-V1 ignores action-delay effects and receives single-target DEF protection", () => {
  const { addStatus } = require("../systems/statusEffects");
  const { calculatePhysicalDamage, calculateMasteryDamage } = require("../systems/damage");
  const gdb = actor("gdbv1");
  assert.equal(addStatus(gdb, "stun_test", { turns: 1, skipAction: true }), false);
  const attacker = actor("zackry", "enemy");
  const stat = (unit, key) => unit.stats[key] || 0;
  const baseline = calculatePhysicalDamage(attacker, gdb, stat, 1, false, () => 0.5).damage;
  gdb._singleTargetDefenseActive = true;
  const protectedDamage = calculatePhysicalDamage(attacker, gdb, stat, 1, false, () => 0.5).damage;
  delete gdb._singleTargetDefenseActive;
  assert.ok(protectedDamage < baseline);
  const masteryBaseline = calculateMasteryDamage(attacker, gdb, "Anomaly", stat, 1, false, () => 0.5).damage;
  gdb._singleTargetDefenseActive = true;
  const masteryProtected = calculateMasteryDamage(attacker, gdb, "Anomaly", stat, 1, false, () => 0.5).damage;
  delete gdb._singleTargetDefenseActive;
  assert.ok(masteryProtected < masteryBaseline, "single-target protection also scales the mastery defensive channel");
});

test("timed Reactor and Residual Circuit charges expire after their three-turn lifetime", () => {
  const { addStatus, tickStatuses } = require("../systems/statusEffects");
  const galloz = actor("galloz");
  const pulse = actor("pulse7");
  galloz._isTakingTurn = true; pulse._isTakingTurn = true;
  addStatus(galloz, "galloz_charge", { turns: 3, stackable: true, maxStacks: 3 });
  addStatus(pulse, "pulse_charge", { turns: 3, stackable: true, maxStacks: 3 });
  tickStatuses(galloz); tickStatuses(pulse);
  delete galloz._isTakingTurn; delete pulse._isTakingTurn;
  for (let i = 0; i < 3; i++) { tickStatuses(galloz); tickStatuses(pulse); }
  assert.equal(galloz.statuses.galloz_charge, undefined);
  assert.equal(pulse.statuses.pulse_charge, undefined);
});

test("Zackry's Tactical Mark already carries its passive Evasion penalty", () => {
  const skills = profile.skillSets.find((set) => set.characterId === "zackry").skills;
  const markStep = skills.flatMap((skill) => skill.effects || skill.modes?.flatMap((mode) => mode.effects) || [])
    .flatMap((effect) => effect.steps || [])
    .find((step) => step.id === "tactical_mark");
  assert.equal(markStep.data.evasionPenalty, 10);
});

test("Elishia's Nanotech discount is consumed by exactly the next active skill", () => {
  const { createSkillInterpreter } = require("../core/skillInterpreter");
  const { fodSkillSets } = require("../content/fod/skillSets.js");
  const elishia = actor("elishia");
  const ally = actor("evalete");
  const foe = actor("zackry", "enemy");
  const state = { actors: [elishia, ally, foe], round: 1 };
  const paid = [];
  const context = {
    state,
    pay: (unit, cost) => { paid.push(cost); unit.mp -= cost; },
    ready: (unit, _key, cost) => unit.mp >= cost,
    say() {},
    random: () => 0.5,
    alive: (snapshot, side) => snapshot.actors.filter((unit) => unit.alive && unit.side === side),
    addStatus: (target, id, data) => { target.statuses[id] = { ...data }; return true; },
    addShield() {}, heal() {}, hitMastery() {}, hitPhysical() {}, makeActor: (data) => ({ ...data, alive: true }),
    passiveHandlers: createFodPassiveHandlers({
      state,
      alive: (snapshot, side) => snapshot.actors.filter((unit) => unit.alive && unit.side === side),
      addStatus: (target, id, data) => { target.statuses[id] = { ...data }; return true; },
      addShield() {}, heal() {}, hitMastery() {}, makeActor: (data) => ({ ...data, alive: true }),
    }),
    effectHandlers: { sharedAction: { execute() {} } },
  };
  const interpreter = createSkillInterpreter(context);
  const skills = interpreter.buildSkills(fodSkillSets.elishia);
  const initialMp = elishia.mp;
  assert.equal(skills[0].run(elishia, { mode: "disrupt", target: foe }), true);
  assert.equal(elishia.passiveFlags.nextSkillDiscount, 8);
  const secondCost = skills[1].cost;
  assert.equal(skills[1].run(elishia, { target: ally }), true);
  assert.equal(paid[1], secondCost - 8);
  assert.equal(elishia.passiveFlags.nextSkillDiscount, 0);
  assert.equal(initialMp - elishia.mp, paid[0] + paid[1]);
});

test("Phantom marks, Kane's Toxic bonus and Zaine's calibration/critical modifiers use profile mechanics", () => {
  const { calculateMasteryDamage, calculatePhysicalDamage } = require("../systems/damage");
  const stat = (unit, key) => unit.stats[key] || 0;
  const phantomAttacker = actor("ps");
  const falconAttacker = actor("elishia");
  const marked = actor("zackry", "enemy");
  marked.statuses.phantom_mark = { turns: 2, damageTakenPercent: 10, damageTakenFaction: "phantom-rebellion" };
  const phantomDamage = calculateMasteryDamage(phantomAttacker, marked, "Anomaly", stat, 1, false, () => 0.5).damage;
  const falconDamage = calculateMasteryDamage(falconAttacker, marked, "Anomaly", stat, 1, false, () => 0.5).damage;
  assert.ok(phantomDamage > falconDamage, "only Phantom Rebellion attackers receive the mark bonus");

  const kane = actor("kane");
  const poisoned = actor("zackry", "enemy");
  poisoned.statuses.kane_poison = { turns: 2 };
  const toxicBonusDamage = calculateMasteryDamage(kane, poisoned, "Toxic", stat, 1, false, () => 0.5).damage;
  delete poisoned.statuses.kane_poison;
  const normalToxicDamage = calculateMasteryDamage(kane, poisoned, "Toxic", stat, 1, false, () => 0.5).damage;
  assert.ok(toxicBonusDamage > normalToxicDamage);

  const zaine = actor("zaine");
  const zaineTarget = actor("zackry", "enemy");
  zaineTarget.statuses.zaine_mark = { turns: 2 };
  zaine.stats.CritRate = 0;
  const critical = calculatePhysicalDamage(zaine, zaineTarget, stat, 1, true, () => 0.05);
  assert.equal(critical.crit, true, "+10 CritRate applies against Zaine Marked targets");
  zaine.passiveFlags.zaineCalibratedTargetId = zaineTarget.id;
  const calibrated = calculateMasteryDamage(zaine, zaineTarget, "Electromagnetic", stat, 1, false, () => 0.5).damage;
  zaine.passiveFlags.zaineCalibratedTargetId = null;
  const uncalibrated = calculateMasteryDamage(zaine, zaineTarget, "Electromagnetic", stat, 1, false, () => 0.5).damage;
  assert.ok(calibrated > uncalibrated, "calibration penetrates the mastery defensive channel");
});

test("Claude, Lexer, GDB-V1 and Elaine passives react to skill, ally-attack and defeat events", () => {
  const h = harness();
  const claude = actor("claude");
  const lexer = actor("lexer");
  const gdb = actor("gdbv1");
  const elaine = actor("elaine");
  const foes = [actor("zackry", "enemy"), actor("jazen", "enemy"), actor("ps", "enemy")];
  h.state.actors.push(claude, lexer, gdb, elaine, ...foes);

  h.handlers(claude, { target: foes[0] }, { action: "claudeSkill" });
  assert.equal(foes[0].statuses.claude_fracture.amount, -8);

  foes[0].statuses.data_uplink = { appliedOrder: 1, damageTakenPercent: 15 };
  h.handlers(lexer, { target: foes[0], actionId: "ally-action-1", sourceActor: claude }, { action: "lexerAllyHit" });
  h.handlers(lexer, { target: foes[0], actionId: "ally-action-1", sourceActor: claude }, { action: "lexerAllyHit" });
  assert.equal(h.state.hits.length, 1, "one EM Arc per target per attack");
  h.handlers(lexer, { target: foes[0], actionId: "ally-action-2", sourceActor: claude }, { action: "lexerAllyHit" });
  assert.equal(h.state.hits.length, 2, "a later attack can trigger another Arc");

  foes[1].statuses.data_uplink = { appliedOrder: 2 };
  foes[2].statuses.data_uplink = { appliedOrder: 3 };
  h.handlers(lexer, {}, { action: "lexerSkill" });
  assert.equal(foes[0].statuses.data_uplink, undefined, "oldest Uplink is replaced beyond the two-target cap");
  assert.ok(foes[1].statuses.data_uplink && foes[2].statuses.data_uplink);
  h.handlers(lexer, { unit: foes[2] }, { action: "lexerDefeat" });
  assert.equal(lexer.statuses.lexer_speed.amount, 10);

  h.handlers(gdb, { unit: foes[0] }, { action: "gdbDefeat" });
  h.handlers(gdb, { unit: foes[1] }, { action: "gdbDefeat" });
  assert.equal(gdb.statuses.gdb_overkill.stacks, 2);

  foes[0].hp = 100;
  foes[1].hp = 500;
  h.handlers(elaine, { run: { results: { cleansedTargets: [claude.id] } } }, { action: "elaineSkill" });
  assert.equal(h.state.hits.at(-1).target.id, foes[0].id, "Elaine targets the lowest HP ratio enemy");
  assert.equal(h.state.hits.at(-1).power, 0.4);
});
