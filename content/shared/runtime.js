
"use strict";

const pct = (value, percent) => Math.floor(value * percent / 100);
const { consumeNextSkillDamageModifier, consumeNextSkillPowerModifier, effectiveStat } = require("../../systems/statusEffects");
const opposite = (side) => side === "ally" ? "enemy" : "ally";

function hasMastery(actor, mastery) {
  const expected = mastery.toLowerCase();
  const imageNames = expected === "dark" ? ["dark.webp", "darkness.webp"] : [`${expected}.webp`];
  const declared = [actor.mastery, ...(Array.isArray(actor.masteries) ? actor.masteries : [])]
    .some((value) => typeof value === "string" && value.toLowerCase() === expected);
  if (declared) return true;
  const images = actor.masterImages || actor.characterData?.masterImages || [];
  return images.some((path) => typeof path === "string" &&
    imageNames.some((imageName) => path.toLowerCase().endsWith(`/${imageName}`)));
}

function createSharedEffectHandlers(context) {
  function targets(actor, run, selector = "target") {
    const foes = context.alive(context.state, opposite(actor.side)).filter((unit) => !unit.summon);
    const allies = context.alive(context.state, actor.side).filter((unit) => !unit.summon);
    if (selector === "self") return [actor];
    if (selector === "allEnemies") return foes;
    if (selector === "allAllies") return allies;
    if (selector === "lowestHpEnemy") {
      return foes.sort((a, b) => a.hp / a.stats.HP - b.hp / b.stats.HP).slice(0, 1);
    }
    if (selector === "target") {
      if (actor.id === "feya" && run.skill?.key === "skill1" && actor.passiveFlags?.feyaAscended) return foes;
      if (actor.id === "zion" && run.skill?.key === "skill1" && actor.statuses?.zion_throne) {
        return foes.filter((unit) => unit.statuses?.zion_mark);
      }
      if (actor.id === "shelain" && run.skill?.key === "skill1" && actor.statuses?.raging_tide) return foes;
      if (actor.id === "shelain" && run.skill?.key === "skill2" && actor.statuses?.raging_tide) return foes;
      if (actor.id === "zenyxia" && run.skill?.key === "skill1" && actor.statuses?.prismatic_mastery) return foes;
      return run.target ? [run.target] : [];
    }
    if (selector === "adjacentEnemies") {
      if (actor.id === "shelain" && run.skill?.key === "skill2" && actor.statuses?.raging_tide) return [];
      return run.target ? foes.filter((unit) => unit.id !== run.target.id).slice(0, 2) : [];
    }
    if (selector === "targetAndTwo") {
      if (!run.target) return [];
      return [run.target, ...foes.filter((unit) => unit.id !== run.target.id).slice(0, 2)];
    }
    if (selector === "targetAndOne") {
      if (!run.target) return [];
      return [run.target, ...foes.filter((unit) => unit.id !== run.target.id).slice(0, 1)];
    }
    if (selector === "oneAlly") {
      if (actor.id === "blessica" && run.skill?.key === "skill1" && actor.statuses?.final_benediction) return allies;
      return run.target ? [run.target] : [];
    }
    return [];
  }

  function applyStatus(actor, target, status) {
    if (!target || !target.alive || !status?.id) return false;
    if (status.id === "silence" && target.boss) return false;
    if (status.id === "stagger") {
      const resistance = Math.max(0, ...Object.values(target.statuses || {}).map((entry) => Number(entry.staggerResistance) || 0));
      if (resistance > 0 && context.random() * 100 < resistance) return false;
    }
    const data = structuredClone(status.data || {});
    data.sourceId ||= actor.id;
    data.sourceSide ||= actor.side;
    if (status.dot) {
      const base = status.dot.maxHpPercent
        ? target.stats.HP * status.dot.maxHpPercent
        : context.effectiveStat(actor, status.scalingStat || "MPow") * status.dot.power;
      data.dotDamage = Math.max(1, Math.floor(base));
      data.damageType = status.dot.element;
      data.turnStart = { damageField: "dotDamage", damageTypeField: "damageType" };
      data.sourceId = actor.id;
      data.sourceSide = actor.side;
      data.debuff = true;
    }
    return context.addStatus(target, status.id, data);
  }

  function executeStep(step, run) {
    const actor = run.actor;
    const chosen = targets(actor, run, step.target || "target");
    const results = run.results;
    actor.passiveFlags ||= {};
    run.actionId ||= `${actor.id}:${context.state.round || 0}:${(actor.passiveFlags.actionCounter = (actor.passiveFlags.actionCounter || 0) + 1)}`;
    if (step.whenFlag && !actor.passiveFlags?.[step.whenFlag]) return;
    if (step.unlessFlag && actor.passiveFlags?.[step.unlessFlag]) return;
    if (step.whenTideStacks && (actor.passiveFlags?.tideStacks || 0) < step.whenTideStacks) return;
    if (step.whenTargetStatus && !run.target?.statuses?.[step.whenTargetStatus]) return;
    if (step.whenNoTargetStatus && run.target?.statuses?.[step.whenNoTargetStatus]) return;
    if (step.whenActorStatus && !actor.statuses?.[step.whenActorStatus]) return;
    if (step.unlessActorStatus && actor.statuses?.[step.unlessActorStatus]) return;
    if (step.whenHitTargetsAtLeast && (results.hitTargetIds?.length || 0) < step.whenHitTargetsAtLeast) return;

    if (step.action === "stacks") {
      const current = Number(actor.passiveFlags[step.id]) || 0;
      const increment = step.perUniqueElementHits
        ? new Set((results.hits || []).filter((hit) => !hit.miss).map((hit) => hit.element)).size
        : step.perHitTargets
          ? (step.amount || 1) * (results.hitTargetIds?.length || 0)
          : (step.amount || 1);
      actor.passiveFlags[step.id] = Math.min(step.max || Infinity, current + increment);
      return;
    }

    if (step.action === "cooldown") {
      const current = Number(actor.cooldowns?.[step.skillKey]) || 0;
      const conditionMet = (!step.whenTargetDefeated || (results.defeatedTargetIds?.length || 0) > 0) &&
        (!step.whenTargetHit || (results.hitTargetIds?.length || 0) > 0);
      if (conditionMet) {
        actor.cooldowns ||= {};
        actor.cooldowns[step.skillKey] = Math.max(0, current - (step.turns || 1));
        if (actor.cooldowns[step.skillKey] === 0 && actor.cooldownFresh) delete actor.cooldownFresh[step.skillKey];
      }
      return;
    }

    if (step.action === "damage") {
      const allHits = [];
      const modifierKey = `${step.element || "Physical"}:${step.scalingStat || "MPow"}`;
      run.skillPowerModifiers ||= {};
      run.skillDamageModifiers ||= {};
      if (!Object.prototype.hasOwnProperty.call(run.skillPowerModifiers, modifierKey)) {
        run.skillPowerModifiers[modifierKey] = consumeNextSkillPowerModifier(actor, run.skill?.key, step.element, step.scalingStat || "MPow");
      }
      if (!Object.prototype.hasOwnProperty.call(run.skillDamageModifiers, modifierKey)) {
        run.skillDamageModifiers[modifierKey] = consumeNextSkillDamageModifier(actor, run.skill?.key, step.element);
      }
      const skillPowerAdd = run.skillPowerModifiers[modifierKey];
      const skillDamageBonus = run.skillDamageModifiers[modifierKey];
      const stackBonusFlag = step.bonusPerStackFlag || step.consumeStacksFlag;
      const stackBonus = Number(actor.passiveFlags?.[stackBonusFlag]) ||
        (actor.id === "evany" && run.skill?.key === "ultimate" ? Number(actor.passiveFlags?.mischiefPowerStacks) || 0 : 0);
      const critDamageBonusFromFlag = Number(actor.passiveFlags?.[step.critDamageBonusFromFlag]) || 0;
      if (step.consumeStacksFlag && stackBonus > 0) {
        run.consumedStacks ||= {};
        run.consumedStacks[step.consumeStacksFlag] = stackBonus;
        actor.passiveFlags[step.consumeStacksFlag] = 0;
      }
      for (const target of chosen) {
        if (!target.alive) continue;
        let power = step.power || 1;
        power += skillPowerAdd;
        if (skillDamageBonus > 0) power *= 1 + skillDamageBonus / 100;
        if (stackBonus > 0) power *= 1 + Math.min(step.maxBonusPercent || 100, stackBonus * (step.perStackPercent || 0)) / 100;
        if (actor.id === "evany" && actor.passiveFlags?.unboundActive && run.skill?.key !== "ultimate") power *= 1.5;
        if (actor.id === "lunara" && run.skill?.tags?.includes("blood")) {
          power *= 1 + (Number(actor.passiveFlags?.lunaraBloodBonusPercent) || 0) / 100;
        }
        const targetedBonus = actor.passive?.targetedDamageBonus;
        const targeted = targetedBonus &&
          actor.passiveFlags?.[targetedBonus.targetFlag] === target.id;
        if (targeted) {
          power *= 1 + (Number(targetedBonus.percent) || 0) / 100;
          if (targetedBonus.transientTargetFlag) actor.passiveFlags[targetedBonus.transientTargetFlag] = target.id;
        }
        const targetHpPercent = target.stats.HP > 0 ? target.hp / target.stats.HP * 100 : 0;
        const hasAnyRequiredStatus = !step.bonusWhenAnyTargetStatus ||
          step.bonusWhenAnyTargetStatus.some((statusId) => target.statuses?.[statusId]);
        const hasAnyMark = !step.bonusWhenTargetMarked ||
          Object.values(target.statuses || {}).some((status) => status.mark);
        const statusOrMasteryMet = !step.bonusWhenTargetStatusOrMastery ||
          Boolean(target.statuses?.[step.bonusWhenTargetStatusOrMastery.status] ||
            hasMastery(target, step.bonusWhenTargetStatusOrMastery.mastery));
        const bonusConditionMet = (!step.bonusWhenTargetStatus || target.statuses?.[step.bonusWhenTargetStatus]) &&
          hasAnyRequiredStatus &&
          hasAnyMark &&
          statusOrMasteryMet &&
          (step.bonusWhenTargetHpPercentBelow === undefined || targetHpPercent < step.bonusWhenTargetHpPercentBelow);
        if (step.bonusPercent && bonusConditionMet) {
          power *= 1 + step.bonusPercent / 100;
        }
        if (step.bonusPower && bonusConditionMet) power += step.bonusPower;
        if (step.bonusFlag && actor.passiveFlags?.[step.bonusFlag]) power *= 1 + (step.bonusFlagPercent || 0) / 100;
        if (step.consumeFlag && actor.passiveFlags?.[step.consumeFlag]) {
          power *= 1 + (step.consumeFlagPercent || 0) / 100;
          actor.passiveFlags[step.consumeFlag] = false;
        }
        if (step.powerMultiplierFlag && actor.passiveFlags?.[step.powerMultiplierFlag]) {
          power *= Number(actor.passiveFlags[step.powerMultiplierFlag]);
        }
        const bonusHits = step.bonusHitsWhenStatus && target.statuses?.[step.bonusHitsWhenStatus]
          ? (step.bonusHits || 0) : 0;
        const flagBonusHits = step.bonusHitsWhenFlag && actor.passiveFlags?.[step.bonusHitsWhenFlag]
          ? (step.bonusHits || 0) : 0;
        const hits = (step.hits || 1) + bonusHits + flagBonusHits +
          (step.bonusHitFlag && actor.passiveFlags?.[step.bonusHitFlag] ? 1 : 0);
        if (step.consumeBonusHitFlag && actor.passiveFlags?.[step.consumeBonusHitFlag]) actor.passiveFlags[step.consumeBonusHitFlag] = false;
        for (let i = 0; i < hits && target.alive; i++) {
          const element = step.dynamicElementFlag
            ? (actor.passiveFlags?.[step.dynamicElementFlag] || step.element)
            : step.element;
          let outcome;
          const critBonus = (step.critRateOverride !== undefined
            ? step.critRateOverride - context.effectiveStat(actor, "CritRate")
            : (step.critRateBonus || 0)) +
            (step.focusCritFlag && actor.passiveFlags?.[step.focusCritFlag] ? (step.focusCritBonus || 0) : 0) +
            (actor.passiveFlags?.rayzaCritStacks ? actor.passiveFlags.rayzaCritStacks * 10 : 0);
          const critDamageBonus = (step.critDamageBonus || 0) + critDamageBonusFromFlag +
            (step.critDamageBonusWhenTargetStatus && target.statuses?.[step.critDamageBonusWhenTargetStatus]
              ? (step.conditionalCritDamageBonus || 0) : 0);
          const zenyxiaPenetrationBonus = actor.id === "zenyxia" &&
            actor.passiveFlags?.zenyxiaNextPenetration &&
            ["skill1", "skill2"].includes(run.skill?.key) ? 15 : 0;
          const actualPower = actor.id === "shelain" && run.skill?.key === "skill2" && actor.statuses?.raging_tide
            ? power * 2 : power;
          if (element === "Physical") {
            outcome = context.hitPhysical(actor, target, actualPower, step.canCrit !== false, {
              actionType: "skill", skillKey: run.skill?.key, targeting: ["allEnemies", "allAllies", "allUnits"].includes(step.target) ? "none" : run.targeting, actionId: run.actionId, critRateBonus: critBonus,
              critDamageBonus,
            });
          } else {
            outcome = context.hitMastery(actor, target, element, actualPower, step.canCrit !== false, {
              scalingStat: step.scalingStat || "MPow",
              critRateBonus: critBonus,
              critDamageBonus,
              resPenetrationBonus: zenyxiaPenetrationBonus,
              actionType: "skill", skillKey: run.skill?.key, targeting: ["allEnemies", "allAllies", "allUnits"].includes(step.target) ? "none" : run.targeting, actionId: run.actionId,
            });
          }
          if (actor.passiveFlags?.nextElementPenetration && element !== "Physical") {
            actor.passiveFlags.nextElementPenetration = false;
          }
          results.totalDamage = (results.totalDamage || 0) + (outcome.damage || 0);
          allHits.push({ targetId: target.id, element, damage: outcome.damage || 0, crit: Boolean(outcome.crit), miss: Boolean(outcome.miss) });
          if (!outcome.miss) {
            results.hitTargetIds ||= [];
            if (!results.hitTargetIds.includes(target.id)) results.hitTargetIds.push(target.id);
            if (!target.alive) {
              results.defeatedTargetIds ||= [];
              if (!results.defeatedTargetIds.includes(target.id)) results.defeatedTargetIds.push(target.id);
            }
            if (step.status) {
              const chance = step.status.chance ?? 100;
              const statusFlagMet = !step.status.whenFlag || actor.passiveFlags?.[step.status.whenFlag];
              if (statusFlagMet && (chance >= 100 || context.random() * 100 < chance)) {
                if (applyStatus(actor, target, step.status)) {
                  results.appliedStatusCount = (results.appliedStatusCount || 0) + 1;
                  results.appliedStatusIds ||= [];
                  results.appliedStatusIds.push(step.status.id);
                  if (step.status.data?.debuff || step.status.debuff || step.status.data?.mark || /mark/i.test(step.status.id || "")) {
                    results.appliedDebuffCount = (results.appliedDebuffCount || 0) + 1;
                  }
                }
              }
            }
            if (outcome.crit && step.onCritStatus) applyStatus(actor, actor, step.onCritStatus);
            if (step.healFromDamagePercent) context.heal(actor, pct(outcome.damage || 0, step.healFromDamagePercent));
            if (step.consumeTargetStatus && target.statuses?.[step.consumeTargetStatus]) {
              delete target.statuses[step.consumeTargetStatus];
            }
          }
        }
        if (targeted) {
          if (targetedBonus.transientTargetFlag) actor.passiveFlags[targetedBonus.transientTargetFlag] = null;
          if (targetedBonus.consumeOnSkill) actor.passiveFlags[targetedBonus.targetFlag] = null;
        }
      }
      if (actor.passiveFlags?.rayzaCritStacks) actor.passiveFlags.rayzaCritStacks = 0;
      results.hits ||= [];
      results.hits.push(...allHits);
      if (step.consumeFocus && actor.passiveFlags?.focus) actor.passiveFlags.focus = false;
      if (step.consumeRayzaCrit) actor.passiveFlags.rayzaCritStacks = 0;
      if (step.consumeNextElementPenetration && actor.passiveFlags?.nextElementPenetration) actor.passiveFlags.nextElementPenetration = false;
      if (step.markActorDamaged) actor._sharedDamagedThisTurn = true;
      return;
    }

    if (step.action === "status" || step.action === "buff" || step.action === "debuff" || step.action === "hot") {
      for (const target of chosen) {
        if (step.whenEachTargetStatus && !target.statuses?.[step.whenEachTargetStatus]) continue;
        if (step.whenEachTargetMarked && !Object.values(target.statuses || {}).some((status) => status.mark)) continue;
        if (step.chance !== undefined && context.random() * 100 >= step.chance) continue;
        const statusData = { ...(step.data || {}) };
        if (step.action === "hot") {
          statusData.hotPercentMaxHP = step.percent || 0;
          if (step.turnsWhenActorStatus && actor.statuses?.[step.whenActorStatus]) {
            statusData.turns = step.turnsWhenActorStatus;
          }
          if (actor.id === "floribeth" && actor.passiveFlags?.floribethOvergrowth) {
            statusData.hotPercentMaxHP *= 1.15;
            applyStatus(actor, target, {
              id: "floribeth_overgrowth_regen",
              data: { turns: 2, hotPercentMaxHP: 3 },
            });
          }
        }
        if (step.id === "data_uplink") { actor.passiveFlags ||= {}; statusData.appliedOrder = ++actor.passiveFlags.lexerUplinkClock || (actor.passiveFlags.lexerUplinkClock = 1); }
        const status = { id: step.id, data: statusData };
        if (step.action === "debuff") status.data.debuff = true;
        if (applyStatus(actor, target, status)) {
          results.appliedStatusCount = (results.appliedStatusCount || 0) + 1;
          results.appliedStatusIds ||= [];
          results.appliedStatusIds.push(step.id);
          if (status.data.debuff || status.data.mark || /mark/i.test(step.id || "")) {
            results.appliedDebuffCount = (results.appliedDebuffCount || 0) + 1;
          }
        }
      }
      return;
    }

    if (step.action === "dot") {
      for (const target of chosen) {
        if (applyStatus(actor, target, { id: step.id, data: { turns: step.turns }, dot: step })) {
          results.appliedStatusCount = (results.appliedStatusCount || 0) + 1;
          results.appliedStatusIds ||= [];
          results.appliedStatusIds.push(step.id);
          results.appliedDebuffCount = (results.appliedDebuffCount || 0) + 1;
        }
      }
      return;
    }

    if (step.action === "shield") {
      for (const target of chosen) {
        if (step.onlyBelowHpPercent !== undefined && target.hp / target.stats.HP * 100 >= step.onlyBelowHpPercent) continue;
        const amount = step.stat
          ? Math.floor(context.effectiveStat(actor, step.stat) * step.multiplier)
          : pct(step.basedOnActor ? actor.stats.HP : target.stats.HP, step.percentHP || 0);
        context.addShield(target, amount, step.turns || 1, step.adaptive);
        if (step.breakDamageMultiplier && step.breakDamageStat) {
          const breakStatus = step.breakStatus ? structuredClone(step.breakStatus) : null;
          applyStatus(actor, target, {
            id: step.breakStatusId || "eldoria_shield_break",
            data: {
              turns: step.turns || 1,
              shieldBreakDamage: Math.floor(context.effectiveStat(actor, step.breakDamageStat) * step.breakDamageMultiplier),
              shieldBreakDamageType: step.breakDamageType || "Radiant",
              shieldBreakSourceId: actor.id,
              ...(breakStatus ? { shieldBreakStatus: breakStatus } : {}),
              freezeEnemiesOnShieldBreak: Boolean(step.freezeEnemiesOnShieldBreak),
            },
          });
        } else if (step.breakStatus) {
          applyStatus(actor, target, {
            id: "shield_break_status",
            data: { turns: step.turns || 1, shieldBreakStatus: structuredClone(step.breakStatus) },
          });
        }
        if (step.status) applyStatus(actor, target, step.status);
      }
      return;
    }

    if (step.action === "heal") {
      const healingBonus = Math.max(0, ...Object.values(actor.statuses || {}).map((status) => Number(status.healingDealtPercent) || 0));
      const liezliBonus = actor.passiveFlags?.liezliHealReady ? 15 : 0;
      for (const target of chosen) {
        if (actor.id !== target.id &&
          Object.values(target.statuses || {}).some((status) => status.noExternalHealing)) continue;
        const baseAmount = step.stat
          ? Math.floor(context.effectiveStat(actor, step.stat) * step.multiplier)
          : pct(target.stats.HP, step.percentHP || 0);
        const elaineBonus = actor.id === "elaine" && target.hp / target.stats.HP < 0.5 ? 30 : 0;
        const stackCount = run.consumedStacks?.[step.bonusPerStackFlag] ??
          (Number(actor.passiveFlags?.[step.bonusPerStackFlag]) || 0);
        const stackBonus = Math.min(step.maxBonusPercent || 100, stackCount * (step.perStackPercent || 0));
        const passiveBonus = actor.id === "blessica" && actor.passiveFlags?.divineBenediction ? 20 : 0;
        const overgrowthBonus = actor.id === "floribeth" && actor.passiveFlags?.floribethOvergrowth ? 15 : 0;
        const amount = Math.floor(baseAmount * (1 + (healingBonus + liezliBonus + elaineBonus + stackBonus + passiveBonus + overgrowthBonus) / 100));
        const healed = context.heal(target, amount);
        results.healed = (results.healed || 0) + healed;
        if (healed > 0) { results.healedTargets ||= []; if (!results.healedTargets.includes(target.id)) results.healedTargets.push(target.id); }
        if (passiveBonus > 0) {
          const minorDebuff = Object.entries(target.statuses || {}).find(([, status]) => status.debuff && !status.skipTurn && !status.skipAction);
          if (minorDebuff) delete target.statuses[minorDebuff[0]];
        }
        if (overgrowthBonus > 0) context.addStatus(target, "floribeth_overgrowth_regen", { turns: 2, hotPercentMaxHP: 3 });
      }
      if (liezliBonus) actor.passiveFlags.liezliHealReady = false;
      return;
    }

    if (step.action === "cleanse") {
      for (const target of chosen) {
        const entries = Object.entries(target.statuses || {})
          .filter(([, status]) => {
            const condition = step.whenEachTargetStatusOrMastery;
            return !condition || Boolean(target.statuses?.[condition.status] || hasMastery(target, condition.mastery));
          })
          .filter(([, status]) => step.removeBuffs ? !status.debuff : status.debuff)
          .filter(([, status]) => !step.controlOnly || status.skipTurn || status.skipAction || status.control)
          .sort((a, b) => (a[1].cleansePriority || 0) - (b[1].cleansePriority || 0));
        const count = step.all ? entries.length : Math.min(step.count || 1, entries.length);
        const selected = entries.slice(0, count);
        for (const [id] of selected) delete target.statuses[id];
        if (selected.length) { results.cleansedTargets ||= []; if (!results.cleansedTargets.includes(target.id)) results.cleansedTargets.push(target.id); }
      }
      return;
    }

    if (step.action === "flag") {
      actor.passiveFlags ||= {};
      actor.passiveFlags[step.id] = step.value;
      return;
    }

    if (step.action === "special" && step.id === "cycleElement") {
      const elements = ["Fire", "Water", "Wind", "Earth"];
      const current = actor.passiveFlags.elementalAttunement || "Fire";
      const next = elements[(elements.indexOf(current) + 1 + elements.length) % elements.length];
      actor.passiveFlags.elementalAttunement = next;
      actor.passiveFlags.zenyxiaBaseMasteryBonus ||= { ...(actor.stats.masteryBonus || {}) };
      actor.passiveFlags.zenyxiaBaseMasteryResistance ||= { ...(actor.stats.masteryResistance || {}) };
      actor.stats.masteryBonus = { ...actor.passiveFlags.zenyxiaBaseMasteryBonus, [next]: (actor.passiveFlags.zenyxiaBaseMasteryBonus[next] || 0) + 10 };
      actor.stats.masteryResistance = { ...actor.passiveFlags.zenyxiaBaseMasteryResistance, [next]: (actor.passiveFlags.zenyxiaBaseMasteryResistance[next] || 0) + 10 };
      results.elementalAttunement = next;
      return;
    }

    if (step.action === "buffByStatusCount") {
      const count = context.alive(context.state, opposite(actor.side))
        .filter((foe) => foe.statuses?.[step.statusId]).length;
      const amount = Math.min(step.maxAmount || 15, count * (step.perTargetAmount || 5));
      if (amount > 0) applyStatus(actor, actor, {
        id: step.id,
        data: { stat: step.stat, amount, turns: step.turns || 1 },
      });
      return;
    }

    if (step.action === "restoreMP") {
      actor.mp = Math.min(actor.stats.MP, actor.mp + (step.amount || pct(actor.stats.MP, step.percent || 0)));
      return;
    }

    if (step.action === "healFromDamage") {
      const healingBonus = Math.max(0, ...Object.values(actor.statuses || {}).map((status) => Number(status.healingDealtPercent) || 0));
      const liezliBonus = actor.passiveFlags?.liezliHealReady ? 15 : 0;
      const amount = Math.floor(pct(results.totalDamage || 0, step.percent || 0) * (1 + (healingBonus + liezliBonus) / 100));
      context.heal(actor, amount);
      if (liezliBonus) actor.passiveFlags.liezliHealReady = false;
      return;
    }

    if (step.action === "damageReduction") {
      for (const target of chosen) {
        applyStatus(actor, target, {
          id: step.id || "eldoria_guard",
          data: {
            turns: step.turns || 1,
            damageReductionPercent: step.percent || 0,
            ...(step.requiresSourceAlive ? { requiresSourceAlive: true } : {}),
          },
        });
      }
      return;
    }

    if (step.action === "summonTreant") {
      const id = `${actor.id}-elder-treant-${context.state.round}`;
      if (context.state.actors.some((unit) => unit.id === id && unit.alive)) return;
      const summon = context.makeActor({
        id, name: "Elder Treant", side: actor.side, sideId: actor.sideId,
        summon: true, summonTurns: step.turns || 2, ownerId: actor.id,
        summonBehavior: "elderTreant", targetableByEnemy: true,
        stats: { HP: 360, MP: 0, ATK: 0, MPow: 65, DEF: 70, RES: 80, SPD: 1, CritRate: 0, Evasion: 0 },
      });
      summon.lifecycle = {
        activation: [{ handler: "lotcTreantStrike", power: step.power || 0.65 }],
        expireMessage: "The Elder Treant returns to the earth.",
      };
      context.addStatus(summon, "elder_treant_taunt", { turns: step.turns || 2, taunt: true });
      context.state.actors.push(summon);
      results.summoned = id;
      return;
    }

    if (step.action === "summon") {
      const id = `${actor.id}-${step.handler}-${context.state.round}`;
      if (context.state.actors.some((unit) => unit.id === id && unit.alive)) return;
      const stats = { ...(step.stats || { HP: 1, MP: 0, ATK: 1, MPow: 1, DEF: 1, RES: 1, SPD: 1, CritRate: 0, Evasion: 0 }) };
      if (step.hpPercentOfActor) stats.HP = pct(actor.stats.HP, step.hpPercentOfActor);
      if (step.mpowPercentOfActor) stats.MPow = pct(actor.stats.MPow, step.mpowPercentOfActor);
      const summon = context.makeActor({
        id, name: step.name || step.handler, side: actor.side, sideId: actor.sideId,
        summon: true, summonTurns: step.turns || 1, ownerId: actor.id,
        targetableByEnemy: true,
        stats,
      });
      summon.ownerTurnLifecycle = {
        activation: [{ handler: step.handler, ...(step.rule || {}) }],
      };
      if (step.skipDeploymentTurn) summon.skipNextOwnerTurnEnd = true;
      if (step.taunt) context.addStatus(summon, "summon_taunt", { turns: step.turns || 1, taunt: true });
      context.state.actors.push(summon);
      run.results.summoned = id;
      return;
    }
  }

  return {
    sharedAction: {
      targeting: ["enemy", "ally", "none", "mode"],
      validate(effect) {
        return Array.isArray(effect.steps) && effect.steps.length &&
          effect.steps.every((step) => step && typeof step.action === "string")
          ? null : "sharedAction requires a non-empty steps array";
      },
      execute(effect, run) {
        const flashpoint = run.actor.id === "feya" && (run.actor.passiveFlags?.feyaEmber || 0) >= 3;
        if (flashpoint) {
          run.actor.passiveFlags.feyaEmber = 0;
          run.actor.passiveFlags.feyaHasEmber = false;
        }
        for (const step of effect.steps) executeStep(step, run);
        if (flashpoint) {
          executeStep({
            action: "damage", target: "allEnemies", power: .20, element: "Fire", scalingStat: "MPow",
            status: { id: "burn", data: { turns: 2, debuff: true } },
          }, run);
        }
        if (run.skill?.tags?.includes("damaging")) run.actor._sharedDamagedThisTurn = true;
      },
    },
  };
}

function createSharedPassiveHandlers(context) {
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

function createSharedSummonHandlers(context) {
  return {
    lotcTreantStrike(summon, rule) {
      const foes = context.alive(context.state, summon.side === "ally" ? "enemy" : "ally").filter((unit) => !unit.summon);
      const target = foes[0];
      if (!target) return;
      context.hitMastery(summon, target, "Nature", rule.power || 0.65, false, {
        scalingStat: "MPow", kind: "direct", actionType: "summon",
      });
    },
    lotcBloomGolem(summon) {
      const foes = context.alive(context.state, opposite(summon.side)).filter((unit) => !unit.summon);
      if (!foes.length) return;
      const target = foes[Math.floor(context.random() * foes.length)];
      context.hitMastery(summon, target, "Nature", .65, false, {
        scalingStat: "MPow", kind: "direct", actionType: "summon",
      });
    },
  };
}

module.exports = {
  createSharedEffectHandlers,
  createSharedPassiveHandlers,
  createSharedSummonHandlers,
};
