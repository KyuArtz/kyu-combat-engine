const { recordIncomingDamage } = require("../../runtime/incomingPressureTelemetry.js");
const { viewIdOf } = require("./turnView.js");
const { emitCombatEvent } = require("./combatEvents.js");
const { addShield, tickShields } = require("../systems/shields.js");
const { applyDamage, heal } = require("../systems/damageApplication.js");
const { mitigateReflectedDamage } = require("../systems/damage.js");
const { addStatus, tickStatuses } = require("../systems/statusEffects.js");

function createBattleDamageRuntime({ state, events, say, effectiveStat, formation, queueTriggeredReinforcements, getPassiveHooks, getSummonDestroyed, getSkillSet }) {
  const applyTargetDamage = (target, amount, damageType, sourceActor = null, metadata = {}) => {
    const beforeHp = target.hp;
    const statusReduction = Math.max(0, ...Object.values(target.statuses || {})
      .filter((status) => !status.requiresSourceAlive ||
        state.actors.some((unit) => unit.id === status.sourceId && unit.alive))
      .map((status) => Math.max(
        Number(status.damageReductionPercent) || 0,
        metadata.kind === "direct" ? Number(status.directDamageReductionPercent) || 0 : 0,
      )));
    const conditionalReduction = target.passive?.conditionalDamageReduction;
    const stackReductions = (target.passive?.damageReductionPerStack || [])
      .filter((rule) => !rule.directOnly || metadata.kind === "direct")
      .map((rule) => {
        const stacks = Number(target.passiveFlags?.[rule.flag]);
        if (!Number.isFinite(stacks)) return 0;
        const reduction = Math.max(0, stacks * (Number(rule.percentPerStack) || 0));
        return Math.min(Number(rule.maxPercent) || 90, reduction);
      });
    const sourceMasteryImages = sourceActor?.masterImages || sourceActor?.characterData?.masterImages || [];
    const sourceHasPassiveMastery = sourceActor && (conditionalReduction?.sourceMasteries || []).some((mastery) => {
      const expected = mastery.toLowerCase();
      const imageNames = expected === "dark" ? ["dark.webp", "darkness.webp"] : [`${expected}.webp`];
      const declared = [sourceActor.mastery, ...(Array.isArray(sourceActor.masteries) ? sourceActor.masteries : [])]
        .some((value) => typeof value === "string" && value.toLowerCase() === expected);
      return declared || sourceMasteryImages.some((path) =>
        typeof path === "string" && imageNames.some((imageName) => path.toLowerCase().endsWith(`/${imageName}`)));
    });
    const qualifiesForPassiveReduction = sourceActor && conditionalReduction &&
      ((conditionalReduction.sourceStatuses || []).some((id) => sourceActor.statuses?.[id]) ||
        (conditionalReduction.damageTypes || []).includes(damageType) || sourceHasPassiveMastery);
    const reductionPercent = Math.max(statusReduction, ...stackReductions, qualifiesForPassiveReduction
      ? Number(conditionalReduction.percent) || 0 : 0);
    if (sourceActor && metadata.kind === "direct") target.lastDirectDamageSourceId = sourceActor.id;
    const adjustedAmount = Math.max(0, Math.floor(amount * (1 - Math.min(90, reductionPercent) / 100)));
    let absorbedAmount = 0;
    const shieldBefore = target.shields.reduce((sum, shield) => sum + shield.value, 0);
    const reflectionStatus = metadata.kind === "direct" && metadata.allowReflection !== false &&
      sourceActor && sourceActor.side !== target.side
      ? Object.values(target.statuses || {})
        .filter((status) => !status.reflectOnlyWhileShielded || target.shields.length > 0)
        .sort((a, b) => (b.damageReflectionPercent || 0) - (a.damageReflectionPercent || 0))[0]
      : null;
    const reflectionPercent = reflectionStatus?.damageReflectionPercent || 0;
    const hpLoss = applyDamage(
      target,
      adjustedAmount,
      say,
      (downedActor, defeatStatuses, damageMeta) => {
        absorbedAmount = damageMeta?.absorbedAmount || 0;
        emitCombatEvent(events, "ActorDied", { actorId: downedActor.id, side: downedActor.side, round: state.round });
        queueTriggeredReinforcements(downedActor);
        if (getPassiveHooks().onUnitDefeated) getPassiveHooks().onUnitDefeated(downedActor, defeatStatuses);
        const replacement = formation.deployFirstReserve(state, downedActor.side, downedActor);
        if (replacement) {
          // A reserve passive becomes active only when its owner is deployed.
          getSkillSet().onBattleStart([replacement.incoming]);
          say(`${replacement.incoming.name} deploys to ${downedActor.side} formation slot ${replacement.slot + 1}!`);
          emitCombatEvent(events, "ReserveDeployed", {
            incomingId: replacement.incoming.id, defeatedId: downedActor.id,
            side: downedActor.side, slot: replacement.slot, round: state.round,
          });
        }
        if (downedActor.summon) getSummonDestroyed()(downedActor);
      },
      damageType,
    );
    if (target.alive) {
      const afterShield = target.shields.reduce((sum, shield) => sum + shield.value, 0);
      absorbedAmount = Math.max(0, Math.min(adjustedAmount, shieldBefore - afterShield));
    }
    const afterShield = target.shields.reduce((sum, shield) => sum + shield.value, 0);
    const shieldWasBroken = shieldBefore > 0 && afterShield <= 0;
    if (sourceActor && sourceActor.side !== target.side) {
      for (const status of Object.values(target.statuses || {})) {
        if (status.slowAttackerPercent && shieldBefore > 0) {
          addStatus(sourceActor, "frostguard_slow", {
            stat: "SPD", amount: -Math.abs(status.slowAttackerPercent), turns: 1, debuff: true,
          });
        }
        if (status.meleeRetaliationMultiplier && metadata.actionType === "basic" && shieldBefore > 0) {
          const owner = state.actors.find((unit) => unit.id === status.sourceId && unit.alive);
          if (owner) {
            const base = Math.floor(effectiveStat(owner, status.meleeRetaliationStat || "MPow") * status.meleeRetaliationMultiplier);
            if (base > 0) {
              const retaliated = mitigateReflectedDamage(
                sourceActor, base, status.meleeRetaliationElement || "Nature", effectiveStat, owner,
              );
              applyTargetDamage(sourceActor, retaliated, status.meleeRetaliationElement || "Nature", owner, {
                kind: "reflected", allowReflection: false,
              });
            }
          }
        }
        if (shieldWasBroken && status.shieldBreakDamage > 0) {
          const owner = state.actors.find((unit) => unit.id === status.shieldBreakSourceId && unit.alive) || target;
          applyTargetDamage(
            sourceActor, status.shieldBreakDamage, status.shieldBreakDamageType || "Radiant", owner,
            { kind: "reflected", allowReflection: false },
          );
        }
        if (shieldWasBroken && status.freezeEnemiesOnShieldBreak) {
          for (const foe of state.actors.filter((unit) => unit.alive && unit.side === sourceActor.side)) {
            addStatus(foe, "frostguard_freeze", { turns: 1, skipTurn: true, debuff: true });
          }
        }
        if (shieldWasBroken && status.shieldBreakStatus?.id && sourceActor.alive) {
          const breakStatus = status.shieldBreakStatus;
          addStatus(sourceActor, breakStatus.id, {
            ...(breakStatus.data || {}),
            sourceId: target.id,
            sourceSide: target.side,
          });
        }
      }
    }
    const actualHpLoss = Math.max(0, beforeHp - target.hp);
    if (actualHpLoss > 0 && sourceActor && sourceActor.side !== target.side) {
      recordIncomingDamage(state.incomingPressureTelemetry, {
        round: state.round, targetId: viewIdOf(state, target), sourceId: viewIdOf(state, sourceActor), hpDamage: actualHpLoss,
      });
    }
    emitCombatEvent(events, "DamageApplied", {
      sourceId: sourceActor?.id || null,
      sourceSide: sourceActor?.side || null,
      kind: metadata.kind || "direct",
      targetId: target.id,
      requestedAmount: amount,
      hpLoss: actualHpLoss,
      absorbedAmount,
      damageType: damageType || "Unspecified",
      crit: Boolean(metadata.crit),
    });
    if (getPassiveHooks().onDamageTaken) {
      getPassiveHooks().onDamageTaken(target, adjustedAmount, damageType, hpLoss, {
        kind: metadata.kind || "direct", sourceId: sourceActor?.id || null,
        actionType: metadata.actionType || null, skillKey: metadata.skillKey || null, actionId: metadata.actionId || null,
        absorbedAmount, crit: Boolean(metadata.crit),
      });
    }
    if (getPassiveHooks().onDamageDealt && sourceActor && (metadata.kind || "direct") === "direct") {
      getPassiveHooks().onDamageDealt(sourceActor, target, amount, damageType, {
        kind: "direct", actionType: metadata.actionType || null, skillKey: metadata.skillKey || null, actionId: metadata.actionId || null,
      });
    }

    // Reflection is based on post-mitigation damage before the recipient's shields.
    // Reflected damage is mitigated by the original attacker's defenses, and cannot reflect again.
    for (const [statusId, status] of Object.entries(target.statuses || {})) {
      if (metadata.kind === "direct" && status.consumeOnDirectHit) delete target.statuses[statusId];
    }

    if (reflectionPercent > 0 && sourceActor?.alive && adjustedAmount > 0) {
      const reflectedBase = Math.floor(adjustedAmount * reflectionPercent / 100);
      if (reflectedBase <= 0) return hpLoss;
      const reflectionType = reflectionStatus.reflectionElement || damageType || "Physical";
      const reflectedDamage = mitigateReflectedDamage(sourceActor, reflectedBase, reflectionType, effectiveStat, target);
      say(`${target.name} reflects ${reflectedDamage} damage back to ${sourceActor.name}!`);
      applyTargetDamage(sourceActor, reflectedDamage, reflectionType, target, {
        kind: "reflected", allowReflection: false,
      });
    }
    return hpLoss;
  };
  const trackedHeal = (target, amount) => {
    const healed = heal(target, amount);
    emitCombatEvent(events, "Healed", { targetId: target.id, requestedAmount: amount, healed });
    const healingSharePercent = Math.max(0, Number(target.passive?.healingSharePercent) || 0);
    if (healed > 0 && healingSharePercent > 0) {
      for (const ally of state.actors.filter((unit) =>
        unit.alive && unit.side === target.side && unit.id !== target.id &&
        !Object.values(unit.statuses || {}).some((status) => status.noExternalHealing))) {
        const sharedAmount = Math.floor(healed * healingSharePercent / 100);
        const sharedHeal = heal(ally, sharedAmount);
        if (sharedHeal > 0) {
          emitCombatEvent(events, "Healed", { targetId: ally.id, requestedAmount: sharedAmount, healed: sharedHeal });
        }
      }
    }
    return healed;
  };
  const trackedAddShield = (target, amount, turns, adaptive) => {
    addShield(target, amount, turns, adaptive);
    emitCombatEvent(events, "ShieldGained", { targetId: target.id, amount, turns: turns ?? 2 });
  };
  const trackedAddStatus = (target, statusId, data) => {
    const applied = addStatus(target, statusId, data);
    if (applied) emitCombatEvent(events, "StatusApplied", { targetId: target.id, statusId, turns: Number.isFinite(data.turns) ? data.turns : null });
    return applied;
  };
  const trackedTickStatuses = (actor) => {
    const before = new Set(Object.keys(actor.statuses));
    tickStatuses(actor);
    const expired = [...before].filter((id) => !Object.hasOwn(actor.statuses, id));
    if (expired.length) emitCombatEvent(events, "StatusExpired", { actorId: actor.id, statusIds: expired });
  };
  const trackedTickShields = (actor) => {
    const before = actor.shields.length;
    tickShields(actor);
    const count = Math.max(0, before - actor.shields.length);
    if (count) emitCombatEvent(events, "ShieldExpired", { actorId: actor.id, count });
  };
  return { applyTargetDamage, trackedHeal, trackedAddShield, trackedAddStatus, trackedTickStatuses, trackedTickShields };
}

module.exports = { createBattleDamageRuntime };
