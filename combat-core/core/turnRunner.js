const { emitCombatEvent } = require("./combatEvents.js");
const { createEventBus } = require("./eventBus.js");
const { validateDecision } = require("./decisions.js");
const { buildTurnView, controllerKindOf, findByViewId } = require("./turnView.js");

// Runs one actor's turn: build a view, ask that actor's controller for a
// decision, validate it, then execute it. Controllers only decide; everything that
// changes the battle happens here, so a GUI, a simulator, a replay and the
// terminal menu are interchangeable.
//
// A controller is { chooseAction(view, { actor, rejection }) } (or just that
// function), returning a decision or a promise of one. Built-in controllers may use
// the engine-owned `actor`; UI controllers should rely on `view` alone.

const MAX_ATTEMPTS = 10;

function normalizeController(kind, controller) {
  if (typeof controller === "function") return { chooseAction: controller };
  if (controller && typeof controller.chooseAction === "function") return controller;
  throw new TypeError(`The ${kind} controller must be a function or have a chooseAction(view) method.`);
}

function createTurnRunner({
  state,
  events = createEventBus(),
  controllers,
  skills,
  enemyAI,
  summonTurn,
  basicAttack,
  alive,
  ready,
  say,
  formation,
  onEnemySkillTargeted = () => {},
  onControlSkip = () => {},
  onPassiveDeploy = () => {},
  onPassiveUndeploy = () => {},
}) {
  const resolved = {
    player: normalizeController("player", controllers.player),
    enemy: normalizeController("enemy", controllers.enemy),
    summon: normalizeController("summon", controllers.summon),
  };

  function execute(actor, decision) {
    switch (decision.type) {
      case "basic": {
        const target = findByViewId(state, decision.targetId);
        if (!target) return false;
        if (actor.side === "ally" && target.side === "enemy") {
          state.lastAllyTargetedEnemyId = target.id;
          if (actor.passive?.targeting?.trackTargeter !== false) target.targetedByAllyId = actor.id;
        }
        if (actor.side !== target.side) target.targetedByEnemySinceLastTurn = true;
        return basicAttack(actor, target);
      }

      case "skill": {
        if (actor.statuses?.silence) {
          say(`${actor.name} is silenced and cannot use active skills.`);
          return false;
        }
        const skill = (skills[actor.skillSet || actor.id] || []).find((candidate) => candidate.key === decision.skillKey);
        if (!skill) return false;
        const target = decision.targetId === undefined ? undefined : findByViewId(state, decision.targetId);
        if (actor.side === "ally" && target?.side === "enemy") {
          state.lastAllyTargetedEnemyId = target.id;
          if (actor.passive?.targeting?.trackTargeter !== false) target.targetedByAllyId = actor.id;
        }
        return skill.run(actor, { mode: decision.mode, target }) !== false;
      }

      case "enemySkill": {
        const target = decision.targetId === undefined ? undefined : findByViewId(state, decision.targetId);
        if (target && target.side !== actor.side) onEnemySkillTargeted(actor, target);
        return enemyAI.useSkill(actor, decision.skillKey, target, decision.mode) !== false;
      }

      case "switch": {
        const sideParty = actor.side === "enemy" ? state.enemyParty : state.party;
        formation.removeIncapacitatedReserves(sideParty);
        const reserveIndex = sideParty.reserve.findIndex((member) => member.id === decision.reserveId);
        const activeIndex = sideParty.active.findIndex((member) => member.id === decision.activeId);
        const switched = formation.switchPartyMember(state, reserveIndex, activeIndex, actor.side);
        if (!switched.changed) return false;
        onPassiveUndeploy(switched.outgoing);
        onPassiveDeploy(switched.incoming);
        say(`${switched.incoming.name} joins the active formation!`);
        say(`${switched.outgoing.name} moves to reserve.`);
        emitCombatEvent(events, "PartySwitched", { incomingId: switched.incoming.id, outgoingId: switched.outgoing.id, side: actor.side, round: state.round });
        return true;
      }

      case "summonAuto":
        summonTurn(actor);
        return true;

      case "pass":
        return true;

      default:
        return false;
    }
  }

  async function runTurn(actor) {
    const kind = controllerKindOf(actor);
    if (!kind) return;
    const controller = resolved[kind];
    const hardControl = Object.values(actor.statuses || {}).find((status) => status.skipTurn === true);
    if (hardControl) {
      say(`${actor.name} is unable to act this turn.`);
      onControlSkip(actor, hardControl);
      return;
    }
    // Reserves are never attacked, so this is normally a no-op; it keeps the party
    // lists tidy before the player sees or chooses from them.
    if (kind === "player") formation.removeIncapacitatedReserves(state.party);

    let rejection = null;
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const view = buildTurnView({
        state,
        actor,
        skills,
        describeEnemySkills: enemyAI.describeSkills,
        ready,
        alive,
      });
      const decision = await controller.chooseAction(view, { actor, rejection });

      const check = validateDecision(view, decision);
      if (!check.ok) {
        rejection = { reason: check.reason };
        emitCombatEvent(events, "DecisionRejected", { actorId: view.actor.id, kind, reason: check.reason, decision });
        continue;
      }

      emitCombatEvent(events, "ActionChosen", { actorId: view.actor.id, kind, round: state.round, decision });
      const mpBefore = actor.mp;
      const actorIdsBefore = new Set(state.actors.map((unit) => unit));
      if ((await execute(actor, decision)) === false) {
        rejection = { reason: "action-failed" };
        emitCombatEvent(events, "DecisionRejected", { actorId: view.actor.id, kind, reason: "action-failed", decision });
        continue;
      }
      if (decision.type === "skill" || decision.type === "enemySkill") {
        emitCombatEvent(events, "SkillUsed", {
          actorId: actor.id, skillKey: decision.skillKey, round: state.round,
          mpBefore, mpAfter: actor.mp,
        });
      } else if (decision.type === "basic") {
        emitCombatEvent(events, "BasicAttackUsed", { actorId: actor.id, targetId: decision.targetId, round: state.round });
      }
      if (decision.type === "summonAuto" && actor.summon && actor.summonTurns <= 0) {
        emitCombatEvent(events, "ActorSummonExpired", { actorId: actor.id, ownerId: actor.ownerId || "unknown", round: state.round });
      }
      for (const unit of state.actors) {
        if (!actorIdsBefore.has(unit) && unit.summon) {
          emitCombatEvent(events, "ActorSummoned", { actorId: unit.id, ownerId: unit.ownerId || actor.id, side: unit.side, round: state.round });
        }
      }
      return;
    }
    throw new Error(
      `The ${kind} controller for ${actor.name} did not produce a valid action after ${MAX_ATTEMPTS} attempts (last problem: ${rejection && rejection.reason}).`,
    );
  }

  return { runTurn, execute };
}

module.exports = { createTurnRunner, normalizeController };
