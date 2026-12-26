"use strict";

const finite = (value) => typeof value === "number" && Number.isFinite(value);

/** Non-mutating integrity checks for the public battle snapshot. */
function diagnoseCombatSnapshot(snapshot = {}) {
  const issues = [];
  const report = (severity, code, message, actorId = null) => issues.push({ severity, code, message, actorId });
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) {
    report("error", "INVALID_SNAPSHOT", "Combat snapshot must be an object.");
    return { status: "error", counts: { errors: 1, warnings: 0, total: 1 }, issues };
  }
  const player = snapshot.player && typeof snapshot.player === "object" && !Array.isArray(snapshot.player) ? snapshot.player : {};
  const active = Array.isArray(player.active) ? player.active : [];
  const reserve = Array.isArray(player.reserve) ? player.reserve : [];
  const enemies = Array.isArray(snapshot.enemies) ? snapshot.enemies : [];
  const summons = Array.isArray(snapshot.summons) ? snapshot.summons : [];
  const groups = [
    { name: "player-active", units: active, expectedSide: "ally" },
    { name: "player-reserve", units: reserve, expectedSide: "ally" },
    { name: "enemies", units: enemies, expectedSide: "enemy" },
    { name: "summons", units: summons, expectedSide: null },
  ];
  const seenIds = new Map();
  const all = groups.flatMap(({ name, units }) => units.map((unit) => ({ unit, group: name })));
  for (const { unit, group } of all) {
    if (!unit || typeof unit !== "object") { report("error", "INVALID_UNIT", `Non-object combatant found in ${group}.`); continue; }
    const id = unit.id;
    if (typeof id !== "string" || !id.trim()) report("error", "MISSING_ACTOR_ID", `Combatant in ${group} has no valid id.`);
    else if (seenIds.has(id)) report("error", "DUPLICATE_ACTOR_ID", `Actor id appears in both ${seenIds.get(id)} and ${group}.`, id);
    else seenIds.set(id, group);
    for (const key of ["hp", "maxHp", "mp", "maxMp", "shields"]) {
      if (!finite(unit[key])) report("error", "NON_FINITE_VALUE", `${key} is not a finite number.`, id || null);
    }
    if (finite(unit.maxHp) && unit.maxHp <= 0) report("error", "INVALID_MAX_HP", "maxHp must be greater than zero.", id || null);
    if (finite(unit.maxMp) && unit.maxMp < 0) report("error", "INVALID_MAX_MP", "maxMp cannot be negative.", id || null);
    if (finite(unit.hp) && finite(unit.maxHp) && (unit.hp < 0 || unit.hp > unit.maxHp)) report("error", "HP_OUT_OF_RANGE", `HP (${unit.hp}) is outside 0–maxHp (${unit.maxHp}).`, id || null);
    if (finite(unit.mp) && finite(unit.maxMp) && (unit.mp < 0 || unit.mp > unit.maxMp)) report("error", "MP_OUT_OF_RANGE", `MP (${unit.mp}) is outside 0–maxMp (${unit.maxMp}).`, id || null);
    if (finite(unit.shields) && unit.shields < 0) report("error", "NEGATIVE_SHIELDS", "Shield total cannot be negative.", id || null);
    if (typeof unit.alive === "boolean" && finite(unit.hp) && ((unit.alive && unit.hp <= 0) || (!unit.alive && unit.hp > 0))) report("warning", "ALIVE_HP_MISMATCH", `alive=${unit.alive} conflicts with HP=${unit.hp}.`, id || null);
    if (unit.side && group !== "summons" && unit.side !== (group === "enemies" ? "enemy" : "ally")) report("warning", "SIDE_MISMATCH", `Side "${unit.side}" does not match ${group}.`, id || null);
    if (Array.isArray(unit.statuses)) for (const status of unit.statuses) {
      if (!status || typeof status.key !== "string" || !status.key.trim()) report("warning", "INVALID_STATUS", "Status entry has no valid key.", id || null);
      if (status.turns !== undefined && (!Number.isInteger(status.turns) || status.turns < 0)) report("warning", "INVALID_STATUS_DURATION", "Status duration should be a non-negative integer.", id || null);
    }
  }
  if (active.length === 0 && !["lobby", "starting"].includes(snapshot.phase)) report("warning", "NO_ACTIVE_ALLIES", "No active player-side combatants are present.");
  if (snapshot.phase === "player-turn" && !snapshot.pending) report("warning", "MISSING_PENDING_ACTION", "Battle phase is player-turn but no pending decision is available.");
  if (snapshot.pending && snapshot.phase !== "player-turn") report("warning", "PENDING_PHASE_MISMATCH", `Pending decision exists while phase is "${snapshot.phase}".`);
  const counts = { errors: issues.filter((x) => x.severity === "error").length, warnings: issues.filter((x) => x.severity === "warning").length, total: issues.length };
  return { status: counts.errors ? "error" : counts.warnings ? "warning" : "healthy", counts, issues };
}
module.exports = { diagnoseCombatSnapshot };
