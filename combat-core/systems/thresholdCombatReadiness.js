const { MAX_CR, adjustCR, resetCR } = require("./combatReadiness.js");

const EPSILON = 1e-10;

function actorKey(actor) {
  if (actor.id) return `${actor.side || ""}:${actor.id}`;
  if (actor.name) return `${actor.side || ""}:${actor.name}`;
  return `${actor.side || ""}:${JSON.stringify(actor.stats || {})}`;
}

function compareActors(left, right) {
  // Actor identity, not seat, is the primary deterministic tie-break. Prefixing
  // keys with side (ally/enemy) silently gave ally-side actors priority in
  // simultaneous readiness ties, which made seat swaps non-neutral.
  const leftKey = left.id || left.name || JSON.stringify(left.stats || {});
  const rightKey = right.id || right.name || JSON.stringify(right.stats || {});
  if (leftKey !== rightKey) return leftKey < rightKey ? -1 : 1;
  const leftSide = left.side || '';
  const rightSide = right.side || '';
  return leftSide < rightSide ? -1 : leftSide > rightSide ? 1 : 0;
}

// Scheduler bookkeeping (elapsed time, tie rotation cursor, ready queue) lives on
// `state.scheduler`, not in a hidden side table. That keeps it with the battle
// state, so structuredClone(state) can be used for turn-order previews, saves and
// replays. Clone with structuredClone (it keeps actor references shared); a
// JSON round-trip would break the queue's actor references.
function createThresholdScheduler({ onDiagnostic } = {}) {
  function getSchedulerState(state) {
    if (!state.scheduler) {
      state.scheduler = { time: 0, tieCursor: 0, readyQueue: [] };
    }
    return state.scheduler;
  }

  function diagnose(event) {
    if (typeof onDiagnostic === "function") onDiagnostic(event);
  }

  function validSpeed(actor, effectiveStat) {
    const speed = effectiveStat(actor, "SPD");
    return Number.isFinite(speed) && speed > 0 ? speed : 0;
  }

  // Actors that became ready outside normal advancement (for example a CR pull
  // skill setting several units to 100) are ordered by CR, then SPD, and only
  // then by the stable actor key. Side and name never decide the order on their own.
  function enqueueUntrackedReady(schedulerState, deployed, effectiveStat) {
    const queued = new Set(schedulerState.readyQueue.map((entry) => entry.actor));
    const untracked = deployed.filter(
      (actor) => actor.cr >= MAX_CR && !queued.has(actor),
    );
    untracked.sort(
      (left, right) =>
        right.cr - left.cr ||
        validSpeed(right, effectiveStat) - validSpeed(left, effectiveStat) ||
        compareActors(left, right),
    );
    for (const actor of untracked) {
      schedulerState.readyQueue.push({
        actor,
        readyAt: schedulerState.time,
      });
    }
  }

  function advanceCR(state, effectiveStat) {
    const schedulerState = getSchedulerState(state);
    const deployed = state.actors.filter((actor) => actor.alive && !actor.passiveSummon);
    if (!deployed.length) return [];

    const speeds = new Map(
      deployed.map((actor) => {
        if (!Number.isFinite(actor.cr)) {
          throw new TypeError("Actor CR must be a finite number.");
        }
        return [actor, validSpeed(actor, effectiveStat)];
      }),
    );
    const timeToReady = new Map();
    for (const actor of deployed) {
      if (actor.cr < MAX_CR && speeds.get(actor) > 0) {
        timeToReady.set(
          actor,
          (MAX_CR - actor.cr) / speeds.get(actor),
        );
      }
    }
    const timesToReady = [...timeToReady.values()];
    if (!timesToReady.length) return [];

    const elapsedTime = Math.min(...timesToReady);
    const tolerance = EPSILON * Math.max(1, elapsedTime);
    for (const actor of deployed) {
      const speed = speeds.get(actor);
      if (speed <= 0) continue;
      actor.cr += speed * elapsedTime;
      if (actor.cr >= MAX_CR - EPSILON) actor.cr = Math.max(actor.cr, MAX_CR);
    }

    schedulerState.time += elapsedTime;
    state.schedulerTicks = (state.schedulerTicks || 0) + 1;
    const crossingTogether = deployed.filter(
      (actor) =>
        timeToReady.has(actor) &&
        Math.abs(timeToReady.get(actor) - elapsedTime) <= tolerance,
    );

    crossingTogether.sort(compareActors);
    if (crossingTogether.length > 1) {
      const offset = schedulerState.tieCursor % crossingTogether.length;
      crossingTogether.push(...crossingTogether.splice(0, offset));
      schedulerState.tieCursor =
        (schedulerState.tieCursor + 1) % crossingTogether.length;
    }

    const queued = new Set(schedulerState.readyQueue.map((entry) => entry.actor));
    for (const actor of crossingTogether) {
      if (!queued.has(actor)) {
        schedulerState.readyQueue.push({
          actor,
          readyAt: schedulerState.time,
        });
      }
    }

    diagnose({
      type: "advance",
      timeAdvanced: elapsedTime,
      actors: deployed.map((actor) => ({
        actor: actor.name || actor.id || actorKey(actor),
        cr: actor.cr,
        effectiveSPD: speeds.get(actor),
      })),
      simultaneous: crossingTogether.length > 1,
    });
    return crossingTogether;
  }

  function nextActor(state, effectiveStat) {
    while (true) {
      const deployed = state.actors.filter((actor) => actor.alive && !actor.passiveSummon);
      if (!deployed.length) return null;

      const deployedSet = new Set(deployed);
      const schedulerState = getSchedulerState(state);
      schedulerState.readyQueue = schedulerState.readyQueue.filter(
        ({ actor }) => deployedSet.has(actor) && actor.cr >= MAX_CR,
      );
      enqueueUntrackedReady(schedulerState, deployed, effectiveStat);

      if (schedulerState.readyQueue.length) {
        const selected = schedulerState.readyQueue.shift();
        diagnose({
          type: "selection",
          actor: selected.actor.name || selected.actor.id || actorKey(selected.actor),
          simultaneous:
            schedulerState.readyQueue.some(
              (entry) => entry.readyAt === selected.readyAt,
            ),
          readyAt: selected.readyAt,
        });
        return selected.actor;
      }

      if (
        !deployed.some((actor) => {
          const speed = effectiveStat(actor, "SPD");
          return Number.isFinite(speed) && speed > 0;
        })
      ) {
        throw new Error(
          "Cannot schedule a turn: all deployed units have zero or invalid SPD.",
        );
      }
      advanceCR(state, effectiveStat);
    }
  }

  return { advanceCR, nextActor, adjustCR, resetCR };
}

const defaultScheduler = createThresholdScheduler();

module.exports = {
  MAX_CR,
  ...defaultScheduler,
  createThresholdScheduler,
};