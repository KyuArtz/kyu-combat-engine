"use strict";

const { formatMessage } = require("../../../runtime/skillMessages.js");
const { emitCombatEvent } = require("../../../runtime/combatEvents.js");

// Owns summon timing, expiry, owner dismissal and destruction reactions.
// Passive event dispatch remains an injected collaborator to avoid coupling
// summon lifecycle rules to the passive runtime implementation.
function createSummonLifecycle(context, { summonRegistry, passiveRegistry }) {
  const { addStatus, alive, hitMastery, say, state, events } = context;

  function advanceOwnedSummons(owner) {
    for (const summon of state.actors.filter((unit) =>
      unit.alive && unit.summon && unit.ownerId === owner.id && unit.ownerTurnLifecycle)) {
      const lifecycle = summon.ownerTurnLifecycle;
      if (summon.skipNextOwnerTurnEnd) {
        summon.skipNextOwnerTurnEnd = false;
        continue;
      }
      summonRegistry.dispatch(summon, lifecycle.activation || []);
      summon.summonTurns--;
      if (summon.summonTurns <= 0) {
        summon.alive = false;
        say(formatMessage(lifecycle.expireMessage || "{actor}'s deployment expires.", { actor: summon.name }));
        emitCombatEvent(events, "ActorSummonExpired", {
          actorId: summon.id, ownerId: owner.id, side: summon.side, round: state.round,
        });
        for (const subscription of lifecycle.onExpire || []) summonRegistry.dispatch(summon, [subscription]);
      }
    }
  }

  function dismissOwnedSummons(owner) {
    // Dismissal is deliberately distinct from destruction: no burst or owner
    // destroyed reaction is dispatched when the owner is incapacitated.
    for (const summon of state.actors.filter((candidate) =>
      candidate.alive && candidate.summon && candidate.ownerId === owner.id)) {
      summon.alive = false;
      summon.summonTurns = 0;
      say(`${summon.name} is dismissed because ${owner.name} is incapacitated.`);
      emitCombatEvent(events, "ActorSummonExpired", {
        actorId: summon.id, ownerId: owner.id, side: summon.side, round: state.round,
        reason: "owner-defeated",
      });
    }
  }

  function summonTurn(summon) {
    if (!summon.alive || summon.summonTurns <= 0) return;
    const lifecycle = summon.lifecycle || {};
    summonRegistry.dispatch(summon, lifecycle.activation || []);
    summon.summonTurns--;
    if (summon.summonTurns <= 0) {
      summon.alive = false;
      const expireMessage = lifecycle.expireMessage || "{actor}'s deployment expires.";
      say(formatMessage(expireMessage, { actor: summon.name }));
      summonRegistry.dispatch(summon, lifecycle.onExpire || []);
    }
  }

  function summonDestroyed(summon) {
    const owner = summon.ownerId
      ? state.actors.find((unit) => unit.id === summon.ownerId && unit.alive)
      : null;
    if (owner && summon.ownerEvents?.destroyed?.length) {
      for (const subscription of summon.ownerEvents.destroyed) {
        if (subscription.event) passiveRegistry.dispatch(owner, subscription.event, { summon });
      }
    }
    const burst = summon.onDestroyed;
    if (!burst) return;
    say(formatMessage(burst.message, { actor: summon.name }));
    const opposing = summon.side === "ally" ? "enemy" : "ally";
    for (const foe of alive(state, opposing)) {
      hitMastery(summon, foe, burst.element, burst.power, false);
      if (foe.alive) addStatus(foe, burst.status.id, { stat: burst.status.stat, amount: burst.status.amount, turns: burst.status.turns });
    }
  }

  return { advanceOwnedSummons, dismissOwnedSummons, summonTurn, summonDestroyed };
}

module.exports = { createSummonLifecycle };
