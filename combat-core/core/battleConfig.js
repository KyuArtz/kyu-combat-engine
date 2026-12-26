const CORE_STATS = Object.freeze(["HP", "MP", "ATK", "MPow", "DEF", "RES", "SPD"]);
const DEFAULT_STATS = Object.freeze([...CORE_STATS, "CritRate", "Evasion"]);

function normalizeStatSet(statSet = DEFAULT_STATS) {
  if (!Array.isArray(statSet) || !statSet.length || statSet.some((key) => typeof key !== "string" || !key.trim())) {
    throw new TypeError("statSet must be a non-empty array of stat names.");
  }
  const keys = [...new Set(statSet)];
  const missing = CORE_STATS.filter((key) => !keys.includes(key));
  if (missing.length) throw new TypeError(`statSet must include engine-required stats: ${missing.join(", ")}.`);
  return Object.freeze(keys);
}

function normalizeSides(sides = [
  { id: "ally", allegiance: "ally", label: "Allies" },
  { id: "enemy", allegiance: "enemy", label: "Enemies" },
]) {
  if (!Array.isArray(sides) || sides.length < 2) throw new TypeError("sides must define at least two side descriptors.");
  const ids = new Set();
  const normalized = sides.map((side) => {
    if (!side || typeof side.id !== "string" || !side.id.trim() || !["ally", "enemy"].includes(side.allegiance)) {
      throw new TypeError('Each side needs a non-empty id and an allegiance of "ally" or "enemy".');
    }
    if (ids.has(side.id)) throw new TypeError(`Duplicate side id "${side.id}".`);
    ids.add(side.id);
    return Object.freeze({ id: side.id, allegiance: side.allegiance, label: String(side.label || side.id) });
  });
  for (const allegiance of ["ally", "enemy"]) {
    if (!normalized.some((side) => side.allegiance === allegiance)) {
      throw new TypeError(`sides must include at least one ${allegiance} side.`);
    }
  }
  return Object.freeze(normalized);
}

function assignAndValidateSides(roster, allegiance, sides) {
  const defaults = sides.find((side) => side.allegiance === allegiance);
  for (const actor of roster) {
    if (!actor || !actor.stats) throw new TypeError("Every combatant must have a stats object.");
    const sideId = actor.sideId || defaults.id;
    const definition = sides.find((side) => side.id === sideId);
    if (!definition) throw new TypeError(`Actor "${actor.id}" uses unknown sideId "${sideId}".`);
    if (definition.allegiance !== allegiance) {
      throw new TypeError(`Actor "${actor.id}" sideId "${sideId}" conflicts with its ${allegiance} roster.`);
    }
    actor.side = allegiance;
    actor.sideId = sideId;
  }
  return roster;
}

function validateStatSet(roster, statSet) {
  for (const actor of roster) {
    for (const key of statSet) {
      if (!Number.isFinite(actor.stats[key]) || actor.stats[key] < 0) {
        throw new TypeError(`Actor "${actor.id}" needs a finite, non-negative ${key} stat.`);
      }
    }
  }
  return roster;
}

module.exports = { CORE_STATS, DEFAULT_STATS, normalizeStatSet, normalizeSides, assignAndValidateSides, validateStatSet };
