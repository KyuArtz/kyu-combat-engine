const { recordIncomingDamage } = require("./incomingPressureTelemetry");
const { viewIdOf } = require("./turnView");
const { emitCombatEvent } = require("./combatEvents");
const { addShield, tickShields } = require("../systems/shields");
const { applyDamage, heal } = require("../systems/damageApplication");
const { mitigateReflectedDamage } = require("../systems/damage");
const { addStatus, tickStatuses } = require("../systems/statusEffects");

function createBattleDamageRuntime({ state, events, say, effectiveStat, formation, queueTriggeredReinforcements, getPassiveHooks, getSummonDestroyed, getSkillSet }) {
  const applyTargetDamage = (target, amount, damageType, sourceActor = null, metadata = {}) => {
    const beforeHp = target.hp;
    const reductionPercent = Math.max(0, ...Object.values(target.statuses || {})
      .filter((status) => !status.requiresSourceAlive ||
        state.actors.some((unit) => unit.id === status.sourceId && unit.alive))
      .map((status) => Number(status.damageReductionPercent) || 0));
    const adjustedAmount = Math.max(0, Math.floor(amount * (1 - Math.min(90, reductionPercent) / 100)));
    let absorbedAmount = 0;
    const shieldBefore = target.shields.reduce((sum, shield) => sum + shield.value, 0);
    const reflectionPercent = metadata.kind === "direct" && metadata.allowReflection !== false &&
      sourceActor && sourceActor.side !== target.side
      ? Math.max(0, ...Object.values(target.statuses || {})
        .filter((status) => !status.reflectOnlyWhileShielded || target.shields.length > 0)
        .map((status) => status.damageReflectionPercent || 0))
      : 0;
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
        if (status.slowAttackerPercent && shieldBefore > 0 && afterShield > 0) {
          addStatus(sourceActor, "frostguard_slow", {
            stat: "SPD", amount: -Math.abs(status.slowAttackerPercent), turns: 1, debuff: true,
          });
        }
        if (status.meleeRetaliationMultiplier && metadata.actionType === "basic" &&
          shieldBefore > 0 && afterShield > 0) {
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
        absorbedAmount,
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
      const reflectedDamage = mitigateReflectedDamage(sourceActor, reflectedBase, damageType || "Physical", effectiveStat, target);
      say(`${target.name} reflects ${reflectedDamage} damage back to ${sourceActor.name}!`);
      applyTargetDamage(sourceActor, reflectedDamage, damageType || "Physical", target, {
        kind: "reflected", allowReflection: false,
      });
    }
    return hpLoss;
  };
  const trackedHeal = (target, amount) => {
    const healed = heal(target, amount);
    emitCombatEvent(events, "Healed", { targetId: target.id, requestedAmount: amount, healed });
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
