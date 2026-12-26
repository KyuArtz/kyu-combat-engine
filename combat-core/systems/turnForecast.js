// Read-only preview of the next turns under the combat-readiness rules. It works
// on copies, so it never advances the battle. Speed changes, CR effects and ties
// can still reorder the real turns.
const { MAX_CR } = require("./combatReadiness.js");

function forecastTurns(state, effectiveStat, currentActor = null, count = 7) {
  const units = state.actors
    .filter((actor) => actor.alive && !actor.passiveSummon)
    .map((actor) => ({ actor, cr: actor.cr || 0, speed: effectiveStat(actor, "SPD") }))
    .filter((unit) => unit.speed > 0);
  const order = [];
  const take = (unit) => { order.push(unit.actor); unit.cr = 0; };
  const current = units.find((unit) => unit.actor === currentActor);
  if (current) take(current);
  for (const { actor } of state.scheduler?.readyQueue || []) {
    const unit = units.find((entry) => entry.actor === actor);
    if (unit && actor !== currentActor) take(unit);
  }
  while (units.length && order.length < count) {
    const wait = (unit) => Math.max(0, MAX_CR - unit.cr) / unit.speed;
    const next = units.reduce((best, unit) => (wait(unit) < wait(best) ? unit : best));
    const elapsed = wait(next);
    for (const unit of units) unit.cr += unit.speed * elapsed;
    take(next);
  }
  return order.slice(0, count);
}

module.exports = { forecastTurns };
