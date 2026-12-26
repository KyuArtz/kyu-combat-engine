"use strict";

const pct = (value, percent) => Math.floor(value * percent / 100);
const { effectiveStat } = require("../../combat-core/systems/statusEffects.js");

function createLotcPassiveHandlers(context) {
  function sharedPassive(actor, event, subscription, ctx) {
    if (!actor?.alive) return;
    const action = subscription.action;
    if (action === "renBloodheat") {
      actor.passiveFlags ||= {};
      if (event.damageType === "Physical") {
        actor.passiveFlags.bloodheatStacks = Math.min(5, (actor.passiveFlags.bloodheatStacks || 0) + 1);
        const stacks = actor.passiveFlags.bloodheatStacks;
        actor.passiveFlags.dragonbloodState = stacks >= 5;
        actor.statuses ||= {};
        actor.statuses.ren_bloodheat = {
          stat: "CritRate", amount: stacks * 2, critDamageBonus: stacks * 2,
        };
      }
      if (actor.passiveFlags.dragonbloodState) {
        const actionId = event.actionId || event.run?.actionId || `${ctx.state.round}:${event.skill?.key || "action"}`;
        if (actor.passiveFlags.renLastHealedAction !== actionId) {
          actor.passiveFlags.renLastHealedAction = actionId;
          ctx.heal(actor, pct(actor.stats.HP, 2));
        }
      }
    } else if (action === "renBroadsoulCooldown") {
      if (!actor.statuses?.broadsoul_stance) return;
      for (const [skillKey, cooldown] of Object.entries(actor.cooldowns || {})) {
        if (cooldown > 0) {
          actor.cooldowns[skillKey] = Math.max(0, cooldown - 1);
          if (actor.cooldownFresh) delete actor.cooldownFresh[skillKey];
        }
      }
    } else if (action === "renAscensionExtension") {
      if (event.unit?.lastDirectDamageSourceId !== actor.id || !actor.statuses?.bloodheat_ascension) return;
      const status = actor.statuses.bloodheat_ascension;
      ctx.addStatus(actor, "bloodheat_ascension", {
        ...status,
        turns: (status.turns || 1) + 1,
      });
    } else if (action === "rayzaZephyrInit") {
      actor.passiveFlags.rayzaZephyr = Math.max(0, Math.floor((effectiveStat(ctx.state, actor, "SPD") - 100) / 5));
    } else if (action === "rayzaPrepareSkill") {
      if ((actor.passiveFlags.rayzaZephyr || 0) >= 3) {
        actor.passiveFlags.rayzaCritDamageBonus = 15;
      }
      actor.passiveFlags.rayzaZephyr = 0;
    } else if (action === "rayzaFinishSkill") {
      delete actor.passiveFlags.rayzaCritDamageBonus;
    } else if (action === "molagForgeHeat") {
      if ((event.amount || 0) <= 0) return;
      actor.passiveFlags.forgeHeat = Math.min(5, (actor.passiveFlags.forgeHeat || 0) + 1);
    } else if (action === "feyaPrepare") {
      actor.passiveFlags.feyaHasEmber = (actor.passiveFlags.feyaEmber || 0) > 0;
    } else if (action === "feyaGainEmber") {
      const appliedBurns = event.run?.results?.appliedStatusIds?.filter((statusId) => statusId === "burn").length || 0;
      actor.passiveFlags.feyaEmber = Math.min(3, (actor.passiveFlags.feyaEmber || 0) + appliedBurns);
      actor.passiveFlags.feyaHasEmber = actor.passiveFlags.feyaEmber > 0;
    } else if (action === "hexxanaMark") {
      if (!event.target?.alive || (actor.passiveTimers.hexxanaMarkCooldown || 0) > 0) return;
      actor.passiveTimers.hexxanaMarkCooldown = 4;
      ctx.addStatus(event.target, "hexxana_mark_def", { stat: "DEF", amount: -10, turns: 2, debuff: true });
      ctx.addStatus(event.target, "hexxana_mark_res", { stat: "RES", amount: -10, turns: 2, debuff: true });
    } else if (action === "hexxanaMarkCooldown") {
      actor.passiveTimers.hexxanaMarkCooldown = Math.max(0, (actor.passiveTimers.hexxanaMarkCooldown || 0) - 1);
    } else if (action === "evanyPrepare") {
      const stacks = Number(actor.passiveFlags.mischiefStacks) || 0;
      actor.passiveFlags.unboundActive = stacks >= 5;
      actor.passiveFlags.mischiefPowerStacks = stacks >= 5 ? stacks : 0;
      if (stacks >= 5) actor.passiveFlags.mischiefStacks = 0;
    } else if (action === "evanyFinish") {
      if (actor.passiveFlags?.unboundActive) {
        const hitIds = event.run?.results?.hitTargetIds || [];
        const chaos = [
          { id: "evany_chaos_blind", data: { accuracyPenalty: 20, turns: 1, debuff: true } },
          { id: "evany_chaos_stun", data: { turns: 1, skipTurn: true, debuff: true } },
          { id: "evany_chaos_slow", data: { stat: "SPD", amount: -20, turns: 1, debuff: true } },
        ];
        for (const id of hitIds) {
          const target = ctx.state.actors.find((unit) => unit.id === id && unit.alive);
          if (target) {
            const effect = chaos[Math.floor(ctx.random() * chaos.length)];
            ctx.addStatus(target, effect.id, effect.data);
          }
        }
      }
      actor.passiveFlags.unboundActive = false;
      actor.passiveFlags.mischiefPowerStacks = 0;
    } else if (action === "zionBuildShadow") {
      const gained = Math.max(0, Number(event.run?.results?.appliedDebuffCount) || 0);
      if (gained) {
        actor.passiveFlags.shadowStacks = Math.min(5, (actor.passiveFlags.shadowStacks || 0) + gained);
        actor.statuses ||= {};
        actor.statuses.zion_shadow = {
          stat: "CritRate", amount: actor.passiveFlags.shadowStacks * 3,
          damageReductionPercent: actor.passiveFlags.shadowStacks * 2,
        };
      }
    } else if (action === "zionShieldStack") {
      if (actor.shields?.length) {
        actor.passiveFlags.shadowStacks = Math.min(5, (actor.passiveFlags.shadowStacks || 0) + 1);
        actor.statuses ||= {};
        actor.statuses.zion_shadow = {
          stat: "CritRate", amount: actor.passiveFlags.shadowStacks * 3,
          damageReductionPercent: actor.passiveFlags.shadowStacks * 2,
        };
      }
    } else if (action === "zionDefeatReward") {
      if (event.unit?.lastDirectDamageSourceId === actor.id) {
        actor.mp = Math.min(actor.stats.MP, actor.mp + 5);
        actor.cooldowns ||= {};
        actor.cooldowns.skill1 = Math.max(0, (actor.cooldowns.skill1 || 0) - 1);
      }
    } else if (action === "lunaraPrepare") {
      if (event.skill?.tags?.includes("blood")) {
        const freeBlood = actor.hp / actor.stats.HP < 0.3 || Boolean(actor.statuses?.lunara_hollow_state);
        actor.passiveFlags.lunaraBloodCostFree = freeBlood;
        actor.passiveFlags.lunaraBloodBonusPercent = actor.hp / actor.stats.HP < 0.3 ? 50 : 20;
      }
    } else if (action === "lunaraResolve") {
      if (event.skill?.tags?.includes("blood") && !actor.passiveFlags?.lunaraBloodCostFree) {
        actor.hp = Math.max(1, actor.hp - pct(actor.stats.HP, 5));
      } else if (event.skill?.tags?.includes("light")) {
        ctx.heal(actor, pct(actor.stats.HP, 5));
      }
      actor.passiveFlags.lunaraBloodCostFree = false;
      actor.passiveFlags.lunaraBloodBonusPercent = 0;
    } else if (action === "blessicaPiety") {
      actor.passiveFlags.pietyStacks = Math.min(3, (actor.passiveFlags.pietyStacks || 0) + 1);
    } else if (action === "blessicaPrepare") {
      const healingSkill = event.skill?.key === "skill4" || event.skill?.tags?.includes("healing");
      actor.passiveFlags.divineBenediction = healingSkill && (actor.passiveFlags.pietyStacks || 0) >= 3;
      if (actor.passiveFlags.divineBenediction) actor.passiveFlags.pietyStacks = 0;
    } else if (action === "blessicaFinish") {
      actor.passiveFlags.divineBenediction = false;
    } else if (action === "lilianaCrystalLink") {
      const ally = ctx.alive(ctx.state, actor.side)
        .filter((unit) => unit.id !== actor.id && !unit.summon)
        .sort((a, b) => a.hp / a.stats.HP - b.hp / b.stats.HP)[0];
      if (!ally) return;
      actor.passiveFlags.crystalLinkAllyId = ally.id;
      ctx.addShield(ally, pct(actor.stats.HP, 20), 999);
    } else if (action === "lilianaLinkMp") {
      if (event.actor?.id === actor.passiveFlags?.crystalLinkAllyId) {
        actor.mp = Math.min(actor.stats.MP, actor.mp + pct(actor.stats.MP, 3));
      }
    } else if (action === "lilianaHaloCrit") {
      const target = event.target;
      const attacker = ctx.state.actors.find((unit) => unit.id === event.sourceId && unit.alive);
      if (event.crit && target?.statuses?.frostguard_critical_link && attacker) {
        delete target.statuses.frostguard_critical_link;
        delete target.statuses.frostguard_halo;
        ctx.hitMastery(actor, attacker, "Frost", 0.80, false, { scalingStat: "MPow", actionType: "passive" });
      }
    } else if (action === "lilianaLinkBroken") {
      if (event.unit?.id === actor.passiveFlags?.crystalLinkAllyId) {
        ctx.addStatus(actor, "crystal_link_broken", { stat: "RES", amount: 30, turns: 2 });
      }
    } else if (action === "floribethBloom") {
      actor.passiveFlags.bloomStacks = Math.min(3, (actor.passiveFlags.bloomStacks || 0) + 1);
    } else if (action === "floribethPrepare") {
      const healingSkill = ["skill3", "ultimate"].includes(event.skill?.key);
      actor.passiveFlags.floribethOvergrowth = healingSkill && (actor.passiveFlags.bloomStacks || 0) >= 3;
      if (actor.passiveFlags.floribethOvergrowth) actor.passiveFlags.bloomStacks = 0;
    } else if (action === "floribethFinish") {
      actor.passiveFlags.floribethOvergrowth = false;
    } else if (action === "shelainStartFlow") {
      actor.passiveFlags.flowState = true;
      actor.passiveFlags.stormState = false;
      if (actor.statuses) delete actor.statuses.shelain_storm_crit;
    } else if (action === "shelainFlowRegen") {
      if (actor.passiveFlags?.flowState) ctx.heal(actor, pct(actor.stats.HP, 10));
    } else if (action === "shelainStateShift") {
      if (event.skill?.tags?.includes("water")) {
        actor.passiveFlags.flowState = false;
        actor.passiveFlags.stormState = true;
        ctx.addStatus(actor, "shelain_storm_crit", { stat: "CritRate", amount: 15 });
      } else if (event.skill?.tags?.includes("lightning")) {
        actor.passiveFlags.flowState = true;
        actor.passiveFlags.stormState = false;
        if (actor.statuses) delete actor.statuses.shelain_storm_crit;
      }
    } else if (action === "healLowest") {
      const allies = ctx.alive(ctx.state, actor.side).filter((unit) => !unit.summon);
      allies.sort((a, b) => a.hp / a.stats.HP - b.hp / b.stats.HP);
      const target = allies[0];
      if (target) {
        const threshold = subscription.threshold ?? 0;
        const amount = pct(target.stats.HP, target.hp / target.stats.HP * 100 < threshold
          ? (subscription.lowPercent || subscription.percent)
          : subscription.percent);
        const healingBonus = Math.max(0, ...Object.values(actor.statuses || {}).map((status) => Number(status.healingDealtPercent) || 0));
        ctx.heal(target, Math.floor(amount * (1 + healingBonus / 100)));
        if (subscription.cleanse) {
          const debuff = Object.entries(target.statuses || {}).find(([, status]) => status.debuff);
          if (debuff) delete target.statuses[debuff[0]];
        }
      }
    } else if (action === "roundShieldLowest") {
      const allies = ctx.alive(ctx.state, actor.side).filter((unit) => !unit.summon);
      allies.sort((a, b) => a.hp / a.stats.HP - b.hp / b.stats.HP);
      if (allies[0]) ctx.addShield(allies[0], pct(actor.stats.HP, subscription.percent), subscription.turns || 1);
    } else if (action === "startVeil") {
      actor.passiveFlags.veil = 1;
    } else if (action === "veilOnSkill") {
      if (actor.passiveFlags?.veil) {
        actor.passiveFlags.veil = 0;
        ctx.addStatus(actor, "oblivion_veil", { turns: 2, damageReductionPercent: 20, consumeOnDirectHit: true });
      }
    } else if (action === "belowHpFlag") {
      if (!actor.passiveFlags?.[subscription.flag] && actor.hp / actor.stats.HP * 100 < subscription.threshold) {
        actor.passiveFlags[subscription.flag] = true;
        ctx.addStatus(actor, subscription.statusId, { stat: subscription.stat, amount: subscription.amount, turns: subscription.turns });
      }
    } else if (action === "mischiefOnDebuff") {
      const results = event.run?.results || {};
      const gained = ["skill1", "skill2"].includes(event.skill?.key)
        ? (results.hitTargetIds?.length || 0)
        : (results.appliedDebuffCount || 0);
      if (gained > 0) {
        actor.passiveFlags.mischiefStacks = Math.min(5, (actor.passiveFlags.mischiefStacks || 0) + gained);
      }
    } else if (action === "evanyControlStack") {
      if (event.unit?.side !== actor.side) {
        actor.passiveFlags.mischiefStacks = Math.min(5, (actor.passiveFlags.mischiefStacks || 0) + 1);
      }
    } else if (action === "consumeVeilAfterSkill") {
      if (actor.passiveFlags?.veil) {
        actor.passiveFlags.veil = 0;
        actor.passiveTimers.veilRecharge = 3;
        ctx.addStatus(actor, "oblivion_veil", { turns: 2, damageReductionPercent: 20, consumeOnDirectHit: true });
      }
    } else if (action === "rechargeVeil") {
      if (actor.passiveFlags?.veil) return;
      actor.passiveTimers.veilRecharge = (actor.passiveTimers.veilRecharge || 0) - 1;
      if (actor.passiveTimers.veilRecharge <= 0) actor.passiveFlags.veil = 1;
    } else if (action === "zenyxiaAttune") {
      const elements = ["Fire", "Water", "Wind", "Earth"];
      if (!actor.passiveFlags.elementalAttunement) {
        actor.passiveFlags.elementalAttunement = elements[Math.floor(ctx.random() * elements.length)];
      }
      actor.passiveFlags.zenyxiaBaseMasteryBonus ||= { ...(actor.stats.masteryBonus || {}) };
      actor.passiveFlags.zenyxiaBaseMasteryResistance ||= { ...(actor.stats.masteryResistance || {}) };
      actor.passiveFlags.zenyxiaAttuned = true;
      actor.stats.masteryBonus = { ...actor.passiveFlags.zenyxiaBaseMasteryBonus, [actor.passiveFlags.elementalAttunement]: (actor.passiveFlags.zenyxiaBaseMasteryBonus[actor.passiveFlags.elementalAttunement] || 0) + 10 };
      actor.stats.masteryResistance = { ...actor.passiveFlags.zenyxiaBaseMasteryResistance, [actor.passiveFlags.elementalAttunement]: (actor.passiveFlags.zenyxiaBaseMasteryResistance[actor.passiveFlags.elementalAttunement] || 0) + 10 };
    } else if (action === "zenyxiaConsumePenetration") {
      if (["skill1", "skill2"].includes(event.skill?.key)) actor.passiveFlags.zenyxiaNextPenetration = false;
    } else if (action === "lilianaRadiantAura") {
      const foes = ctx.alive(ctx.state, actor.side === "ally" ? "enemy" : "ally");
      for (const foe of foes) {
        if (foe.undead || foe.corrupted || foe.statuses?.corruption) {
          context.hitMastery(actor, foe, "Radiant", Math.max(0.01, 0.05), false, { scalingStat: "MPow", actionType: "passive", kind: "passive" });
        }
      }
    } else if (action === "rayzaTempo") {
      const foes = ctx.alive(ctx.state, actor.side === "ally" ? "enemy" : "ally").filter((unit) => !unit.summon);
      if (foes.some((foe) => effectiveStat(ctx.state, actor, "SPD") > effectiveStat(ctx.state, foe, "SPD"))) {
        actor.passiveFlags.rayzaCritStacks = Math.min(2, (actor.passiveFlags.rayzaCritStacks || 0) + 1);
      }
    } else if (action === "focusIfNoDamage") {
      if (!actor._sharedDamagedThisTurn) actor.passiveFlags.focus = true;
      actor._sharedDamagedThisTurn = false;
    } else if (action === "focusOnEvade") {
      actor.passiveFlags.focus = true;
    } else if (action === "focusOnMarkedMiss") {
      if (event.attacker?.statuses?.arzhelune_mark?.sourceId === actor.id) {
        actor.passiveFlags.focus = true;
      }
    } else if (action === "restoreMpOnBurn") {
      if (event.run?.results?.appliedStatusIds?.includes("burn")) {
        if ((actor.passiveTimers.feyaBurnReady || 0) <= 0) {
          actor.mp = Math.min(actor.stats.MP, actor.mp + pct(actor.stats.MP, 4));
          actor.passiveTimers.feyaBurnReady = 2;
        }
      }
    } else if (action === "tickFeyaBurn") {
      if (actor.passiveTimers.feyaBurnReady > 0) actor.passiveTimers.feyaBurnReady--;
    } else if (action === "bloodSkillCost") {
      if (event.skill?.tags?.includes("blood")) {
        const foes = ctx.alive(ctx.state, actor.side === "ally" ? "enemy" : "ally");
        for (const foe of foes) ctx.addStatus(foe, "lunara_bloodbind", {
          stat: "SPD", amount: -5, turns: 2, debuff: true, stackable: true, maxStacks: 3,
        });
        actor.passiveFlags.bloodSkillCount = (actor.passiveFlags.bloodSkillCount || 0) + 1;
        if (actor.passiveFlags.bloodSkillCount % 3 === 0) {
          const cost = Math.max(1, pct(actor.hp, 5));
          actor.hp = Math.max(1, actor.hp - cost);
        }
      }
    } else if (action === "shelainTide") {
      if (event.skill?.tags?.includes("water")) {
        actor.passiveFlags.tideStacks = Math.min(2, (actor.passiveFlags.tideStacks || 0) + 1);
      }
      if (event.skill?.tags?.includes("lightning") && (actor.passiveFlags.tideStacks || 0) >= 2) {
        actor.passiveFlags.tideStacks = 0;
        actor.passiveFlags.shelainShockReady = true;
      }
    } else if (action === "arzuFocusConsume") {
      if (event.skill?.tags?.includes("damaging")) actor.passiveFlags.focus = false;
    } else if (action === "bloodheatKillHeal") {
      if (event.unit && actor.passiveFlags?.bloodheat && actor.alive) ctx.heal(actor, pct(actor.stats.HP, 8));
    } else if (action === "syncFormFlag") {
      actor.passiveFlags ||= {};
      actor.passiveFlags[subscription.flag] = Boolean(actor.statuses?.[subscription.statusId]);
    } else if (action === "treantStrike") {
      // handled by summon registry
    }
  }

  return { sharedPassive };
}

module.exports = { createLotcPassiveHandlers };
