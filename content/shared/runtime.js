
"use strict";

const pct = (value, percent) => Math.floor(value * percent / 100);
const { consumeNextSkillDamageModifier, consumeNextSkillPowerModifier, effectiveStat } = require("../../systems/statusEffects");
const opposite = (side) => side === "ally" ? "enemy" : "ally";

function createSharedEffectHandlers(context) {
  function targets(actor, run, selector = "target") {
    const foes = context.alive(context.state, opposite(actor.side)).filter((unit) => !unit.summon);
    const allies = context.alive(context.state, actor.side).filter((unit) => !unit.summon);
    if (selector === "self") return [actor];
    if (selector === "allEnemies") return foes;
    if (selector === "allAllies") return allies;
    if (selector === "target") return run.target ? [run.target] : [];
    if (selector === "targetAndTwo") {
      if (!run.target) return [];
      return [run.target, ...foes.filter((unit) => unit.id !== run.target.id).slice(0, 2)];
    }
    if (selector === "targetAndOne") {
      if (!run.target) return [];
      return [run.target, ...foes.filter((unit) => unit.id !== run.target.id).slice(0, 1)];
    }
    if (selector === "oneAlly") return run.target ? [run.target] : [];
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
      const stat = status.scalingStat || "MPow";
      const base = context.effectiveStat(actor, stat);
      data.dotDamage = Math.max(1, Math.floor(base * status.dot.power));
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
      for (const target of chosen) {
        if (!target.alive) continue;
        let power = step.power || 1;
        power += skillPowerAdd;
        if (skillDamageBonus > 0) power *= 1 + skillDamageBonus / 100;
        if (run.mischiefBonus === undefined) {
          run.mischiefBonus = actor.passiveFlags?.mischiefStacks >= 3 && run.skill?.tags?.includes("damaging") ? 20 : 0;
          if (run.mischiefBonus) actor.passiveFlags.mischiefStacks = 0;
        }
        if (run.mischiefBonus) power *= 1 + run.mischiefBonus / 100;
        const zaineCalibrated = actor.passiveFlags?.zaineCalibratedTargetId === target.id;
        if (zaineCalibrated) { power *= 1.2; actor.passiveFlags.zaineCalibratingTargetId = target.id; }
        const targetHpPercent = target.stats.HP > 0 ? target.hp / target.stats.HP * 100 : 0;
        const bonusConditionMet = (!step.bonusWhenTargetStatus || target.statuses?.[step.bonusWhenTargetStatus]) &&
          (step.bonusWhenTargetHpPercentBelow === undefined || targetHpPercent < step.bonusWhenTargetHpPercentBelow);
        if (step.bonusPercent && bonusConditionMet) {
          power *= 1 + step.bonusPercent / 100;
        }
        if (step.bonusFlag && actor.passiveFlags?.[step.bonusFlag]) power *= 1 + (step.bonusFlagPercent || 0) / 100;
        if (step.consumeFlag && actor.passiveFlags?.[step.consumeFlag]) {
          power *= 1 + (step.consumeFlagPercent || 0) / 100;
          actor.passiveFlags[step.consumeFlag] = false;
        }
        if (step.consumeStacksFlag && actor.passiveFlags?.[step.consumeStacksFlag]) {
          const stacks = actor.passiveFlags[step.consumeStacksFlag];
          power *= 1 + Math.min(step.maxBonusPercent || 100, stacks * (step.perStackPercent || 0)) / 100;
          actor.passiveFlags[step.consumeStacksFlag] = 0;
        }
        const hits = (step.hits || 1) + (step.bonusHitFlag && actor.passiveFlags?.[step.bonusHitFlag] ? 1 : 0);
        if (step.consumeBonusHitFlag && actor.passiveFlags?.[step.consumeBonusHitFlag]) actor.passiveFlags[step.consumeBonusHitFlag] = false;
        for (let i = 0; i < hits && target.alive; i++) {
          const element = step.dynamicElementFlag
            ? (actor.passiveFlags?.[step.dynamicElementFlag] || step.element)
            : step.element;
          let outcome;
          const critBonus = (step.critRateBonus || 0) +
            (step.focusCritFlag && actor.passiveFlags?.[step.focusCritFlag] ? (step.focusCritBonus || 0) : 0) +
            (actor.passiveFlags?.rayzaCritStacks ? actor.passiveFlags.rayzaCritStacks * 10 : 0);
          if (element === "Physical") {
            outcome = context.hitPhysical(actor, target, power, step.canCrit !== false, {
              actionType: "skill", skillKey: run.skill?.key, targeting: ["allEnemies", "allAllies", "allUnits"].includes(step.target) ? "none" : run.targeting, actionId: run.actionId, critRateBonus: critBonus,
            });
          } else {
            outcome = context.hitMastery(actor, target, element, power, step.canCrit !== false, {
              scalingStat: step.scalingStat || "MPow",
              critRateBonus: critBonus,
              actionType: "skill", skillKey: run.skill?.key, targeting: ["allEnemies", "allAllies", "allUnits"].includes(step.target) ? "none" : run.targeting, actionId: run.actionId,
            });
          }
          if (actor.passiveFlags?.nextElementPenetration && element !== "Physical") {
            actor.passiveFlags.nextElementPenetration = false;
          }
          results.totalDamage = (results.totalDamage || 0) + (outcome.damage || 0);
          allHits.push({ targetId: target.id, damage: outcome.damage || 0, crit: Boolean(outcome.crit), miss: Boolean(outcome.miss) });
          if (!outcome.miss) {
            results.hitTargetIds ||= [];
            if (!results.hitTargetIds.includes(target.id)) results.hitTargetIds.push(target.id);
            if (step.status) {
              const chance = step.status.chance ?? 100;
              if (chance >= 100 || context.random() * 100 < chance) {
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
        if (zaineCalibrated) { actor.passiveFlags.zaineCalibratingTargetId = null; actor.passiveFlags.zaineCalibratedTargetId = null; }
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

    if (step.action === "status" || step.action === "buff" || step.action === "debuff") {
      for (const target of chosen) {
        const statusData = { ...(step.data || {}) };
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
        const amount = step.stat
          ? Math.floor(context.effectiveStat(actor, step.stat) * step.multiplier)
          : pct(step.basedOnActor ? actor.stats.HP : target.stats.HP, step.percentHP || 0);
        context.addShield(target, amount, step.turns || 1, step.adaptive);
        if (step.breakDamageMultiplier && step.breakDamageStat) {
          applyStatus(actor, target, {
            id: step.breakStatusId || "eldoria_shield_break",
            data: {
              turns: step.turns || 1,
              shieldBreakDamage: Math.floor(context.effectiveStat(actor, step.breakDamageStat) * step.breakDamageMultiplier),
              shieldBreakDamageType: step.breakDamageType || "Radiant",
              shieldBreakSourceId: actor.id,
              freezeEnemiesOnShieldBreak: Boolean(step.freezeEnemiesOnShieldBreak),
            },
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
        const baseAmount = step.stat
          ? Math.floor(context.effectiveStat(actor, step.stat) * step.multiplier)
          : pct(target.stats.HP, step.percentHP || 0);
        const elaineBonus = actor.id === "elaine" && target.hp / target.stats.HP < 0.5 ? 30 : 0;
        const amount = Math.floor(baseAmount * (1 + (healingBonus + liezliBonus + elaineBonus) / 100));
        const healed = context.heal(target, amount);
        results.healed = (results.healed || 0) + healed;
        if (healed > 0) { results.healedTargets ||= []; if (!results.healedTargets.includes(target.id)) results.healedTargets.push(target.id); }
      }
      if (liezliBonus) actor.passiveFlags.liezliHealReady = false;
      return;
    }

    if (step.action === "cleanse") {
      for (const target of chosen) {
        const entries = Object.entries(target.statuses || {})
          .filter(([, status]) => status.debuff)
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
      const elements = ["Fire", "Water", "Air", "Earth"];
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
      actor.mp = Math.min(actor.stats.MP, actor.mp + pct(actor.stats.MP, step.percent || 0));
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
      const summon = context.makeActor({
        id, name: step.name || step.handler, side: actor.side, sideId: actor.sideId,
        summon: true, summonTurns: step.turns || 1, ownerId: actor.id,
        targetableByEnemy: true,
        stats: step.stats || { HP: 1, MP: 0, ATK: 1, MPow: 1, DEF: 1, RES: 1, SPD: 1, CritRate: 0, Evasion: 0 },
      });
      summon.ownerTurnLifecycle = {
        activation: [{ handler: step.handler, ...(step.rule || {}) }],
      };
      if (step.skipDeploymentTurn) summon.skipNextOwnerTurnEnd = true;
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
        for (const step of effect.steps) executeStep(step, run);
        if (run.skill?.tags?.includes("damaging")) run.actor._sharedDamagedThisTurn = true;
      },
    },
  };
}

function createSharedPassiveHandlers(context) {
  function sharedPassive(actor, event, subscription, ctx) {
    if (!actor?.alive) return;
    const action = subscription.action;
    if (action === "belowHpShield") {
      if (actor.passiveFlags?.[subscription.flag]) return;
      if (actor.hp / actor.stats.HP * 100 >= subscription.threshold) return;
      actor.passiveFlags[subscription.flag] = true;
      if (subscription.flag === "renResilience") {
        // Initial tuning value: 20% MPow Fire damage on Ren's next basic attack.
        actor.passiveFlags.renFireReady = true;
      }
      if (subscription.shieldPercent > 0) ctx.addShield(actor, pct(actor.stats.HP, subscription.shieldPercent), subscription.turns || 1);
      if (subscription.flag === "molagFortitude") ctx.addStatus(actor, "molag_displacement_immunity", { turns: 1, immunities: ["displacement"] });
      if (subscription.buffStat) ctx.addStatus(actor, `${subscription.flag}_buff`, {
        stat: subscription.buffStat, amount: subscription.buffPercent || 0, turns: subscription.turns || 1,
      });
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
    } else if (action === "markAttackerOnShield") {
      if (event.sourceId && event.absorbedAmount > 0) {
        const attacker = ctx.state.actors.find((unit) => unit.id === event.sourceId);
        if (attacker?.alive) ctx.addStatus(attacker, "zion_shadow_mark", {
          turns: subscription.turns || 2, stat: "DEF", amount: -(subscription.defPercent || 10), debuff: true,
        });
      }
    } else if (action === "mischiefOnDebuff") {
      if (event.run?.results?.appliedDebuffCount > 0) {
        actor.passiveFlags.mischiefStacks = Math.min(3, (actor.passiveFlags.mischiefStacks || 0) + event.run.results.appliedDebuffCount);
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
    } else if (action === "reduceDamageOnDebuff") {
      if (event.run?.results?.appliedDebuffCount > 0) {
        ctx.addStatus(actor, "umbrakith_legacy_guard", { turns: 1, damageReductionPercent: 5 });
      }
    } else if (action === "zenyxiaAttune") {
      actor.passiveFlags.elementalAttunement ||= "Fire";
      actor.passiveFlags.zenyxiaBaseMasteryBonus ||= { ...(actor.stats.masteryBonus || {}) };
      actor.passiveFlags.zenyxiaBaseMasteryResistance ||= { ...(actor.stats.masteryResistance || {}) };
      actor.passiveFlags.zenyxiaAttuned = true;
      actor.stats.masteryBonus = { ...actor.passiveFlags.zenyxiaBaseMasteryBonus, [actor.passiveFlags.elementalAttunement]: (actor.passiveFlags.zenyxiaBaseMasteryBonus[actor.passiveFlags.elementalAttunement] || 0) + 10 };
      actor.stats.masteryResistance = { ...actor.passiveFlags.zenyxiaBaseMasteryResistance, [actor.passiveFlags.elementalAttunement]: (actor.passiveFlags.zenyxiaBaseMasteryResistance[actor.passiveFlags.elementalAttunement] || 0) + 10 };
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
  };
}

module.exports = {
  createSharedEffectHandlers,
  createSharedPassiveHandlers,
  createSharedSummonHandlers,
};
