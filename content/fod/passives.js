"use strict";

const EVENTS = {
  elishia: { battleStart: "elishiaStart", skillUsed: "elishiaSkill" },
  evalete: { battleStart: "evaleteDeploy", turnStart: "evaletePulse" },
  jazen: { damageTaken: "jazenHit" },
  zenki: { turnStart: "zenkiTurn", damageTaken: "zenkiDamaged" },
  mirazhel: { damageDealt: "mirazhelHit" },
  ps: { damageDealt: "psHit" },
  lucaz: { damageTaken: "lucazHit", skillStarted: "lucazSkill" },
  clarke: { evade: "clarkeEvade", skillUsed: "clarkeSkill" },
  liezli: { allyDamageTaken: "liezliAllyHit", skillUsed: "liezliSkill", turnStart: "liezliTurn" },
  verra: { skillUsed: "verraSkill" },
  galloz: { damageDealt: "gallozHit", skillUsed: "gallozSkill" },
  claude: { skillUsed: "claudeSkill" },
  tekushiki: { damageDealt: "tekushikiHit" },
  lexer: { damageDealt: "lexerAllyHit", allyDamageDealt: "lexerAllyHit", skillUsed: "lexerSkill", allySkillUsed: "lexerSkill", unitDefeated: "lexerDefeat" },
  gdbv1: { unitDefeated: "gdbDefeat" },
  elaine: { skillUsed: "elaineSkill" },
  zaine: { skillUsed: "zaineSkill", damageTaken: "zaineDamaged" },
  pulse7: { skillStarted: "pulseSkillStart", skillUsed: "pulseSkill" },
};

function makePassive(id, character) {
  const events = {};
  for (const [event, action] of Object.entries(EVENTS[id] || {})) {
    events[event] = [{ handler: "fodPassive", action }];
  }
  const passive = {
    name: character.passiveSkill?.title || "Passive",
    description: character.passiveSkill?.description || "",
    events,
  };
  if (id === "lucaz") passive.damageTakenPercent = -10;
  if (id === "kane") passive.conditionalDamageMods = [
    { damageType: "Toxic", targetStatus: "kane_poison", percent: 10 },
  ];
  if (id === "gdbv1") { passive.immunities = ["action_delay"]; passive.singleTargetDefensePercent = 25; }
  if (id === "zaine") {
    passive.critRateVsStatuses = ["zaine_mark", "data_uplink"];
    passive.targetedDamageBonus = {
      targetFlag: "zaineCalibratedTargetId",
      transientTargetFlag: "zaineCalibratingTargetId",
      percent: 20,
      penetrationPercent: 15,
      consumeOnBasicAttack: true,
      consumeOnSkill: true,
    };
  }
  return passive;
}

function createFodPassiveHandlers(context) {
  const { addShield, addStatus, alive, heal, hitMastery, makeActor, state } = context;
  const pct = (value, amount) => Math.floor(value * amount / 100);
  const enemies = (actor) => alive(state, actor.side === "ally" ? "enemy" : "ally");
  const allies = (actor) => alive(state, actor.side).filter((unit) => !unit.summon);
  const lowest = (units) => [...units].sort((a, b) => a.hp / a.stats.HP - b.hp / b.stats.HP)[0];

  function fodPassive(actor, event, subscription) {
    if (!actor?.alive) return;
    const action = subscription.action;
    if (action === "elishiaStart") {
      addStatus(actor, "biotech_overdrive", { turns: 3, stat: "SPD", amount: 10 });
      addStatus(actor, "biotech_evasion", { turns: 3, stat: "Evasion", amount: 10 });
    } else if (action === "elishiaSkill") {
      if (event.skill?.tags?.includes("nanotech")) {
        actor.passiveFlags ||= {};
        actor.passiveFlags.nextSkillDiscount = 8;
      }
    } else if (action === "evaleteDeploy") {
      if (state.actors.some((unit) => unit.alive && unit.ownerId === actor.id && unit.id === `${actor.id}-catalyst-wing`)) return;
      const wing = makeActor({
        id: `${actor.id}-catalyst-wing`, name: "Catalyst Wing", side: actor.side, sideId: actor.sideId,
        summon: true, passiveSummon: true, targetableByEnemy: true, ownerId: actor.id,
        summonTurns: 12,
        stats: { HP: Math.max(1, Math.floor(actor.stats.HP * 0.35)), MP: 0, ATK: 1, MPow: 1, DEF: 10, RES: 10, SPD: 1, CritRate: 0, Evasion: 0 },
      });
      wing.ownerTurnLifecycle = { activation: [] };
      wing.passiveFlags = { ownerTurns: 0 };
      state.actors.push(wing);
    } else if (action === "evaletePulse") {
      const wing = state.actors.find((unit) => unit.id === `${actor.id}-catalyst-wing` && unit.alive);
      if (!wing) return;
      wing.passiveFlags ||= {};
      wing.passiveFlags.ownerTurns = (wing.passiveFlags.ownerTurns || 0) + 1;
      if (wing.passiveFlags.ownerTurns % 2 !== 0) return;
      for (const ally of alive(state, actor.side).filter((unit) => !unit.summon)) {
        heal(ally, pct(ally.stats.HP, 8));
        addShield(ally, pct(ally.stats.HP, 10), 2);
      }
    } else if (action === "jazenHit") {
      if (event.kind !== "direct" || event.amount <= actor.stats.HP * 0.10) return;
      addStatus(actor, "jazen_recoil", { stat: "MPow", amount: 10, turns: 2, stackable: true, maxStacks: 2 });
    } else if (action === "zenkiTurn") {
      if (!actor.damageTakenSinceLastTurn) addStatus(actor, "unobserved_evasion", { stat: "Evasion", amount: 12 });
      actor.damageTakenSinceLastTurn = false;
    } else if (action === "zenkiDamaged") {
      delete actor.statuses?.unobserved_evasion;
    } else if (action === "mirazhelHit") {
      if (event.kind !== "direct" || !event.target?.alive || event.target.side === actor.side) return;
      addStatus(event.target, "phantom_mark", { turns: 2, damageTakenPercent: 10, damageTakenFaction: "phantom-rebellion", debuff: true });
    } else if (action === "psHit") {
      if (event.kind !== "direct" || event.damageType !== "Anomaly" || !event.target?.alive) return;
      addStatus(event.target, "ps_anomaly_def", { stat: "DEF", amount: -10, turns: 2, debuff: true });
      addStatus(event.target, "ps_anomaly_res", { stat: "RES", amount: -10, turns: 2, debuff: true });
    } else if (action === "lucazHit") {
      if (event.kind !== "direct") return;
      addStatus(actor, "lucaz_reinforcement", { stat: "DEF", amount: 8, turns: 2, stackable: true, maxStacks: 2 });
      if ((actor.statuses?.lucaz_reinforcement?.stacks || 0) >= 2) actor.passiveFlags.lucazCryoReady = true;
    } else if (action === "lucazSkill") {
      if (actor.passiveFlags?.lucazCryoReady && event.skill?.tags?.includes("damaging")) {
        addStatus(actor, "lucaz_cryo_bonus", { turns: 2, nextSkillDamagePercent: 20, damageType: "Cryogenic" });
        actor.passiveFlags.lucazCryoReady = false;
        delete actor.statuses.lucaz_reinforcement;
      }
    } else if (action === "clarkeEvade") {
      if (!actor.statuses?.phase_advantage) addStatus(actor, "phase_advantage", { turns: 2, nextSkillDamagePercent: 20 });
    } else if (action === "clarkeSkill") {
      if (event.skill?.tags?.includes("damaging") && actor.statuses?.phase_advantage) delete actor.statuses.phase_advantage;
    } else if (action === "liezliAllyHit") {
      const patient = event.target;
      if (!patient?.alive || patient.side !== actor.side || patient.hp / patient.stats.HP >= 0.4) return;
      if ((actor.passiveTimers.liezliReady || 0) > 0) return;
      actor.passiveFlags.liezliHealReady = true;
      actor.passiveTimers.liezliReady = 2;
    } else if (action === "liezliTurn") {
      if (actor.passiveTimers.liezliReady > 0) actor.passiveTimers.liezliReady--;
    } else if (action === "liezliSkill") {
      if (actor.passiveFlags?.liezliHealReady && (event.run?.results?.healed || 0) > 0) {
        // The actual bonus is consumed by the shared heal step; clear stale tokens after the skill.
        actor.passiveFlags.liezliHealReady = false;
      }
    } else if (action === "verraSkill") {
      for (const targetId of event.run?.results?.healedTargets || []) {
        const target = state.actors.find((unit) => unit.id === targetId && unit.alive);
        if (target) addStatus(target, "verra_toxic_resistance", { turns: 2, resistancePercent: 10, resistanceType: "Toxic" });
      }
    } else if (action === "gallozHit") {
      if (event.kind !== "direct" || event.actionType !== "skill" || event.target?.side === actor.side) return;
      addStatus(actor, "galloz_charge", { turns: 3, stackable: true, maxStacks: 3 });
      actor.passiveFlags.gallozCharges = actor.statuses?.galloz_charge?.stacks || 0;
      if (actor.passiveFlags.gallozCharges >= 3) actor.passiveFlags.gallozArmedAfterSkill = event.skillKey || null;
    } else if (action === "gallozSkill") {
      const charges = actor.statuses?.galloz_charge?.stacks || 0;
      actor.passiveFlags.gallozCharges = charges;
      if (charges < 3 || !event.skill?.tags?.includes("damaging")) return;
      if (actor.passiveFlags.gallozArmedAfterSkill && actor.passiveFlags.gallozArmedAfterSkill === event.skill.key) {
        actor.passiveFlags.gallozArmedAfterSkill = null;
        return;
      }
      for (const foe of enemies(actor)) {
        hitMastery(actor, foe, "Nuclear", 0.45, false, { scalingStat: "ATK", actionType: "passive", kind: "passive", skillKey: event.skill.key });
        if (foe.alive) addStatus(foe, "reactor_radiation", {
          turns: 2, dotDamage: Math.max(1, pct(actor.stats.ATK, 20)), damageType: "Nuclear",
          turnStart: { damageField: "dotDamage", damageTypeField: "damageType" }, sourceId: actor.id, sourceSide: actor.side,
          stat: "DEF", amount: -10, debuff: true,
        });
      }
      actor.passiveFlags.gallozCharges = 0;
      delete actor.statuses.galloz_charge;
      actor.passiveFlags.gallozArmedAfterSkill = null;
    } else if (action === "claudeSkill") {
      const primaryId = event.target?.id || event.run?.results?.hitTargetIds?.[0];
      const primary = state.actors.find((unit) => unit.id === primaryId && unit.alive && unit.side !== actor.side);
      if (primary) addStatus(primary, "claude_fracture", { stat: "DEF", amount: -8, turns: 2, debuff: true });
    } else if (action === "tekushikiHit") {
      const target = event.target;
      if (event.kind !== "direct" || !target?.alive || target.side === actor.side) return;
      addStatus(target, "corrosion", { turns: 2, stackable: true, maxStacks: 3, debuff: true });
      if ((target.statuses?.corrosion?.stacks || 0) >= 3) {
        delete target.statuses.corrosion;
        addStatus(target, "tekushiki_poison", {
          turns: 2, dotDamage: Math.max(1, pct(actor.stats.ATK, 15)), damageType: "Toxic",
          turnStart: { damageField: "dotDamage", damageTypeField: "damageType" }, sourceId: actor.id, sourceSide: actor.side,
          stat: "DEF", amount: -10, debuff: true,
        });
      }
    } else if (action === "lexerSkill") {
      const marked = enemies(actor).filter((unit) => unit.statuses?.data_uplink).sort((a, b) => (a.statuses.data_uplink.appliedOrder || 0) - (b.statuses.data_uplink.appliedOrder || 0));
      while (marked.length > 2) { const oldest = marked.shift(); delete oldest.statuses.data_uplink; }
    } else if (action === "lexerAllyHit") {
      const target = event.target;
      if (!target?.alive || target.side === actor.side || !target.statuses?.data_uplink) return;
      actor.passiveFlags ||= {};
      const actionId = event.actionId || `${event.sourceActor?.id || "basic"}:${state.round}:${event.skillKey || "basic"}`;
      if (actor.passiveFlags.lexerLastArcActionId !== actionId) {
        actor.passiveFlags.lexerLastArcActionId = actionId;
        actor.passiveFlags.lexerArcTargets = {};
      }
      actor.passiveFlags.lexerArcTargets ||= {};
      const key = target.id;
      if (actor.passiveFlags.lexerArcTargets[key]) return;
      actor.passiveFlags.lexerArcTargets[key] = true;
      hitMastery(actor, target, "Electromagnetic", 0.25, false, { scalingStat: "MPow", actionType: "passive", kind: "passive" });
    } else if (action === "lexerDefeat") {
      if (event.unit?.statuses?.data_uplink) addStatus(actor, "lexer_speed", { stat: "SPD", amount: 10, turns: 2 });
    } else if (action === "gdbDefeat") {
      if (event.unit && event.unit.side !== actor.side) addStatus(actor, "gdb_overkill", { stat: "ATK", amount: 10, turns: 2, stackable: true, maxStacks: 2 });
    } else if (action === "elaineSkill") {
      const cleansed = event.run?.results?.cleansedTargets || [];
      if (!cleansed.length) return;
      const target = lowest(enemies(actor));
      if (target) hitMastery(actor, target, "Cryogenic", 0.4, false, { scalingStat: "MPow", actionType: "passive", kind: "passive" });
    } else if (action === "zaineSkill") {
      if (event.target?.alive && event.target.side !== actor.side) actor.passiveFlags.zaineCalibratedTargetId = event.target.id;
    } else if (action === "zaineDamaged") {
      if (event.amount > 0 && actor.passiveFlags?.zaineCalibratedTargetId) actor.passiveFlags.zaineCalibratedTargetId = null;
    } else if (action === "pulseSkillStart") {
      actor.passiveFlags.pulseChargesAtSkillStart = actor.statuses?.pulse_charge?.stacks || 0;
    } else if (action === "pulseSkill") {
      const chargesAtStart = actor.passiveFlags.pulseChargesAtSkillStart || 0;
      if (chargesAtStart < 3 || !event.skill?.tags?.includes("damaging")) {
        addStatus(actor, "pulse_charge", { turns: 3, stackable: true, maxStacks: 3 });
        actor.passiveFlags.pulseCharges = actor.statuses?.pulse_charge?.stacks || 0;
        actor.passiveFlags.pulseChargesAtSkillStart = 0;
        return;
      }
      for (const foe of enemies(actor)) hitMastery(actor, foe, "Energy", 0.45, false, { scalingStat: "MPow", actionType: "passive", kind: "passive", skillKey: event.skill.key });
      for (const ally of allies(actor)) ally.mp = Math.min(ally.stats.MP, ally.mp + 6);
      actor.passiveFlags.pulseCharges = 0;
      delete actor.statuses.pulse_charge;
      actor.passiveFlags.pulseArmedAfterSkill = null;
    }
  }

  return { fodPassive };
}

module.exports = { makePassive, createFodPassiveHandlers };
