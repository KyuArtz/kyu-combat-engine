"use strict";

/** LOTC-owned character exceptions consumed by the profile-neutral shared effect executor. */
function createLotcEffectRules() {
  return {
    resolveTargets({ actor, run, selector, foes, allies }) {
      if (selector === "target") {
        if (actor.id === "feya" && run.skill?.key === "skill1" && actor.passiveFlags?.feyaAscended) return foes;
        if (actor.id === "zion" && run.skill?.key === "skill1" && actor.statuses?.zion_throne) {
          return foes.filter((unit) => unit.statuses?.zion_mark);
        }
        if (["skill1", "skill2"].includes(run.skill?.key) && actor.id === "shelain" && actor.statuses?.raging_tide) return foes;
        if (actor.id === "zenyxia" && run.skill?.key === "skill1" && actor.statuses?.prismatic_mastery) return foes;
      }
      if (selector === "adjacentEnemies" && actor.id === "shelain" && run.skill?.key === "skill2" && actor.statuses?.raging_tide) return [];
      if (selector === "oneAlly" && actor.id === "blessica" && run.skill?.key === "skill1" && actor.statuses?.final_benediction) return allies;
      return undefined;
    },
    resolveStackBonus({ actor, run, stackBonusFlag }) {
      if (actor.id === "evany" && run.skill?.key === "ultimate") return Number(actor.passiveFlags?.mischiefPowerStacks) || 0;
      return Number(actor.passiveFlags?.[stackBonusFlag]) || 0;
    },
    modifyDamagePower({ actor, run, power }) {
      if (actor.id === "evany" && actor.passiveFlags?.unboundActive && run.skill?.key !== "ultimate") return power * 1.5;
      if (actor.id === "lunara" && run.skill?.tags?.includes("blood")) {
        return power * (1 + (Number(actor.passiveFlags?.lunaraBloodBonusPercent) || 0) / 100);
      }
      return power;
    },
    resolveResistancePenetration({ actor, run }) {
      return actor.id === "zenyxia" && actor.passiveFlags?.zenyxiaNextPenetration &&
        ["skill1", "skill2"].includes(run.skill?.key) ? 15 : 0;
    },
    resolveActualPower({ actor, run, power }) {
      return actor.id === "shelain" && run.skill?.key === "skill2" && actor.statuses?.raging_tide ? power * 2 : power;
    },
    modifyHotStatus({ actor, target, statusData, applyStatus }) {
      if (actor.id !== "floribeth" || !actor.passiveFlags?.floribethOvergrowth) return;
      statusData.hotPercentMaxHP *= 1.15;
      applyStatus(actor, target, { id: "floribeth_overgrowth_regen", data: { turns: 2, hotPercentMaxHP: 3 } });
    },
    resolveHealingBonuses({ actor, target }) {
      return {
        conditionalPercent: actor.id === "elaine" && target.hp / target.stats.HP < 0.5 ? 30 : 0,
        passivePercent: actor.id === "blessica" && actor.passiveFlags?.divineBenediction ? 20 : 0,
        overgrowthPercent: actor.id === "floribeth" && actor.passiveFlags?.floribethOvergrowth ? 15 : 0,
      };
    },
    executeSpecial({ actor, step, results }) {
      if (step.id !== "cycleElement") return false;
      const elements = ["Fire", "Water", "Wind", "Earth"];
      const flags = actor.passiveFlags;
      const current = flags.elementalAttunement || "Fire";
      const next = elements[(elements.indexOf(current) + 1 + elements.length) % elements.length];
      flags.elementalAttunement = next;
      flags.zenyxiaBaseMasteryBonus ||= { ...(actor.stats.masteryBonus || {}) };
      flags.zenyxiaBaseMasteryResistance ||= { ...(actor.stats.masteryResistance || {}) };
      actor.stats.masteryBonus = { ...flags.zenyxiaBaseMasteryBonus, [next]: (flags.zenyxiaBaseMasteryBonus[next] || 0) + 10 };
      actor.stats.masteryResistance = { ...flags.zenyxiaBaseMasteryResistance, [next]: (flags.zenyxiaBaseMasteryResistance[next] || 0) + 10 };
      results.elementalAttunement = next;
      return true;
    },
    beforeSharedAction({ actor }) {
      if (actor.id !== "feya" || (actor.passiveFlags?.feyaEmber || 0) < 3) return null;
      actor.passiveFlags.feyaEmber = 0;
      actor.passiveFlags.feyaHasEmber = false;
      return { flashpoint: true };
    },
    afterSharedAction({ actionState, run, executeStep }) {
      if (!actionState?.flashpoint) return;
      executeStep({
        action: "damage", target: "allEnemies", power: 0.20, element: "Fire", scalingStat: "MPow",
        status: { id: "burn", data: { turns: 2, debuff: true } },
      }, run);
    },
  };
}

module.exports = { createLotcEffectRules };
