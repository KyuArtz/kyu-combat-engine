// Preview the same threshold scheduler used by the battle on isolated actor copies.
// Future effects can still change the order after the current action resolves.
const { MAX_CR, resetCR } = require("./combatReadiness.js");
const { nextActor } = require("./thresholdCombatReadiness.js");

function forecastTurns(state, effectiveStat, currentActor = null, count = 7) {
  if (count <= 0) return [];
  const originals = state.actors.filter((actor) => actor.alive && !actor.passiveSummon);
  const copies = new Map(originals.map((actor) => [actor, {
    id: actor.id, name: actor.name, side: actor.side, alive: true,
    cr: actor.cr ?? 0,
  }]));
  const originalFor = new Map([...copies].map(([original, copy]) => [copy, original]));
  const speeds = new Map([...copies].map(([original, copy]) => {
    const speed = effectiveStat(original, "SPD");
    return [copy, Number.isFinite(speed) && speed > 0 ? speed : 0];
  }));
  const scheduler = state.scheduler;
  const preview = {
    actors: [...copies.values()],
    schedulerTicks: state.schedulerTicks || 0,
    scheduler: scheduler ? {
      time: scheduler.time,
      tieCursor: scheduler.tieCursor,
      readyQueue: (scheduler.readyQueue || []).filter((entry) => copies.has(entry.actor))
        .map((entry) => ({ ...entry, actor: copies.get(entry.actor) })),
    } : null,
  };
  const order = [];
  const current = copies.get(currentActor);
  if (current) {
    order.push(currentActor);
    resetCR(current);
    if (preview.scheduler) {
      preview.scheduler.readyQueue = preview.scheduler.readyQueue.filter((entry) => entry.actor !== current);
    }
  }
  while (order.length < count) {
    if (!preview.actors.some((actor) => actor.cr >= MAX_CR || speeds.get(actor) > 0)) break;
    const next = nextActor(preview, (actor) => speeds.get(actor));
    if (!next) break;
    order.push(originalFor.get(next));
    resetCR(next);
  }
  return order;
}

module.exports = { forecastTurns };
