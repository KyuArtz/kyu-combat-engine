const { getCharacterSkillData } = require("./skills.js");
const { createCharacterPreview, formatRoleLabel } = require("../content/shared/characterPreview.js");

const { registerFactionId } = require("../domain/affinities/factionAffinities.js");

// Playable factions. Each entry is { id, label, factory({ side }) => actor[] }.
// Add one with registerFaction() before createBattle; the deployment selector and
// battle setup read this list at runtime.
const PLAYABLE_FACTIONS = [];

function registerFaction({ id, label, factory } = {}) {
  if (typeof id !== "string" || !id.trim()) throw new TypeError("Faction id must be a non-empty string.");
  if (typeof label !== "string" || !label.trim()) throw new TypeError(`Faction "${id}" needs a label.`);
  if (typeof factory !== "function") throw new TypeError(`Faction "${id}" needs a factory function.`);
  if (PLAYABLE_FACTIONS.some((entry) => entry.id === id)) throw new Error(`Faction "${id}" is already registered.`);
  registerFactionId(id);
  PLAYABLE_FACTIONS.push(Object.freeze({ id, label, factory }));
}

function createPlayableRoster({ side = "ally" } = {}) {
  if (!["ally", "enemy"].includes(side)) {
    throw new TypeError('Roster side must be "ally" or "enemy".');
  }

  const roster = PLAYABLE_FACTIONS.flatMap(({ factory }) => factory({ side }));
  const ids = roster.map((actor) => actor.id);
  if (new Set(ids).size !== ids.length) {
    throw new Error("Playable roster contains duplicate character IDs.");
  }
  return roster;
}

function getFactionLabel(faction) {
  return PLAYABLE_FACTIONS.find((entry) => entry.id === faction)?.label || String(faction || "Independent");
}

function getCharacterPreview(actor) {
  const data = getCharacterSkillData(actor.skillSet || actor.id);
  return createCharacterPreview(actor, data, getFactionLabel(actor.faction));
}

module.exports = {
  PLAYABLE_FACTIONS,
  registerFaction,
  createPlayableRoster,
  getFactionLabel,
  formatRoleLabel,
  getCharacterPreview,
};
