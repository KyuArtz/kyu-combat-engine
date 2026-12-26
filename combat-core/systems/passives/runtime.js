// Passive event orchestration for declarative skill data. Summon lifecycle is delegated.
const { createSummonRegistry } = require("../summons/registry.js");
const { createSummonLifecycle } = require("../summons/lifecycle.js");
const { createPassiveRegistry } = require("./registry.js");
const { processTurnStartStatuses, processTurnStartStatusRefreshes, processUnitDefeatedStatusReactions, expireTurnStartStatuses } = require("../statusEffects.js");
const { processBattleTimerTurnStart, tickBattleTimers } = require("../battleTimers.js");

const pct = (value, percent) => Math.floor((value * percent) / 100);

function createRuntime(context) {
  const { alive, applyDamage, heal, hitPhysical, makeActor, say, state } = context;
  const passiveRegistry = createPassiveRegistry(context);
  const summonRegistry = createSummonRegistry(context);
  const summonLifecycle = createSummonLifecycle(context, { summonRegistry, passiveRegistry });

  function onBattleStart(actors) {
    for (const actor of actors) {
      passiveRegistry.dispatch(actor, "battleStart");
    }
  }

  function onTurnStart(actor) {
    expireTurnStartStatuses(actor);
    processTurnStartStatuses(actor, { applyDamage, say, state });
    if (!actor?.alive) return false;
    // DOT resolves before all healing-over-time and battle-timer recovery.
    for (const status of Object.values(actor.statuses || {})) {
      if (status.hotPercentMaxHP) {
        const stacks = status.stackable && Number.isInteger(status.stacks) && status.stacks > 0 ? status.stacks : 1;
        heal(actor, pct(actor.stats.HP, status.hotPercentMaxHP * stacks));
      }
    }
    processBattleTimerTurnStart(actor, state, { heal });
    passiveRegistry.dispatch(actor, "turnStart");
    processTurnStartStatusRefreshes(actor);
    return actor.alive;
  }


  function onTurnEnd(actor) {
    passiveRegistry.dispatch(actor, "turnEnd");
    summonLifecycle.advanceOwnedSummons(actor);
    tickBattleTimers(state, actor.id);
  }

  function onDamageTaken(target, amount, damageType, hpLoss = amount, metadata = {}) {
    target.damageTakenSinceLastTurn = true;
    passiveRegistry.dispatch(target, "damageTaken", { amount, damageType, hpLoss, ...metadata });
    for (const ally of state.actors) {
      if (ally !== target && ally.alive && ally.side === target.side) {
        passiveRegistry.dispatch(ally, "allyDamageTaken", { target, amount, damageType, hpLoss, ...metadata });
      }
    }
  }

  function onDamageDealt(actor, target, amount, damageType, metadata = {}) {
    if (!actor || !target) return;
    const payload = { sourceActor: actor, target, amount, damageType, ...metadata };
    passiveRegistry.dispatch(actor, "damageDealt", payload);
    for (const ally of state.actors) {
      if (ally !== actor && ally.alive && ally.side === actor.side) passiveRegistry.dispatch(ally, "allyDamageDealt", payload);
    }
  }

  function onEvade(actor, attacker) {
    if (!actor) return;
    passiveRegistry.dispatch(actor, "evade", { attacker });
  }

  function onControlSkip(unit) {
    if (!unit) return;
    for (const actor of state.actors) {
      if (actor.alive && actor.side !== unit.side) {
        passiveRegistry.dispatch(actor, "enemyLostTurn", { unit });
      }
    }
  }

  function onMissedAttack(attacker, target) {
    if (!attacker) return;
    for (const actor of state.actors) {
      if (actor.alive && actor.side !== attacker.side) {
        passiveRegistry.dispatch(actor, "attackMissed", { attacker, target });
      }
    }
  }

  function onEnemySkillTargeted(attacker, target) {
    if (!target || !attacker || target.side === attacker.side) return;
    target.targetedByEnemySinceLastTurn = true;
    target.enemySkillTargetedThisRound = true;
  }

  function onRoundStart() {
    for (const actor of state.actors) {
      actor.enemySkillTargetedThisRound = false;
      actor.targetedByAllyId = null;
      if (actor.alive) passiveRegistry.dispatch(actor, "roundStart", { round: state.round });
    }
  }

  function onUnitDefeated(unit, statuses = {}) {
    processUnitDefeatedStatusReactions(unit, statuses, { alive, state });
    for (const actor of state.actors) {
      if (actor.alive) passiveRegistry.dispatch(actor, "unitDefeated", { unit, statuses });
    }
    summonLifecycle.dismissOwnedSummons(unit);
  }


  return { onBattleStart, onTurnStart, onTurnEnd, onDamageTaken, onDamageDealt, onEvade, onControlSkip, onMissedAttack, onEnemySkillTargeted, onRoundStart, onUnitDefeated, summonTurn: summonLifecycle.summonTurn, summonDestroyed: summonLifecycle.summonDestroyed, passiveRegistry, summonRegistry };
}

module.exports = { createRuntime };
