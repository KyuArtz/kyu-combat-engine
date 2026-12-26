
"use strict";

const { makeActor } = require("../../domain/actors/actorFactory.js");
const enemyContent = require("./enemies/index.js");
const { buildLotcSkillSets, source, ROSTER_KEY } = require("./skillSets.js");
const { createCharacterPreview } = require("../shared/characterPreview.js");

const skillSets = buildLotcSkillSets();
const skillSetById = new Map(skillSets.map((entry) => [entry.id, entry]));
const roster = source.rosters[ROSTER_KEY];

// Canonical LOTC skill definitions remain profile-owned. The legacy global
// character-skill registry is intentionally not mutated during profile import.
const skillData = Object.freeze(Object.fromEntries(
  skillSets.map((entry) => [entry.id, entry.definition]),
));

function splitRoles(id) {
  const entry = roster.find((character) => character.id === id);
  return (entry?.roles || []).flatMap((role) => String(role).split(",").map((part) => part.trim()).filter(Boolean));
}

function factionId(label) {
  const normalized = String(label || "unknown").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return normalized === "unkown" ? "unknown" : (normalized || "unknown");
}

function createLotcActor(id, side = "ally") {
  const entry = skillSetById.get(id);
  if (!entry) throw new Error(`Unknown LOTC character "${id}".`);
  const rosterEntry = roster.find((character) => character.id === id);
  const character = entry.character;
  const stats = {
    HP: character.stats.HP,
    MP: character.stats.MP,
    ATK: character.stats.ATK,
    MPow: character.stats.Mpow,
    DEF: character.stats.DEF,
    RES: character.stats.RES,
    SPD: character.stats.SPD,
    Evasion: character.stats.EVA || 0,
    CritRate: character.stats.CritRate || 0,
    masteryBonus: {},
    masteryResistance: {},
  };
  return makeActor({
    id,
    name: character.name,
    displayName: rosterEntry?.displayName || character.name,
    subtitle: rosterEntry?.subtitle || character.codename,
    side,
    faction: factionId(character.faction),
    loreFaction: character.faction,
    role: character.role,
    roles: splitRoles(id),
    skillSet: id,
    stats,
    passive: entry.definition.passive,
    profile: rosterEntry?.profile || null,
    homelandSplash: rosterEntry?.homelandSplash || null,
    accent: rosterEntry?.accent || null,
    gender: character.gender,
    homeland: character.homeland,
    occupation: character.occupation,
    race: character.race,
    weapons: [...(character.weapons || [])],
    masterImages: [...(character.masterImages || [])],
    landscape: source.backgrounds[id]?.landscape || null,
    portrait: source.backgrounds[id]?.portrait || null,
    homelandBackground: source.backgrounds[id]?.homeland || null,
    roleIcons: [...(rosterEntry?.roleIcons || [])],
    voiceover: character.voiceover || null,
    relationshipData: structuredClone(character.relationshipData || []),
    likes: [...(character.likes || [])],
    dislikes: [...(character.dislikes || [])],
    backstory: character.backstory || "",
    characterData: structuredClone(character),
    capabilities: ["organic", "biological-processes"],
  });
}

function createLotcPlayableRoster({ side = "ally" } = {}) {
  if (!["ally", "enemy"].includes(side)) {
    throw new TypeError('Roster side must be "ally" or "enemy".');
  }
  return skillSets.map(({ id }) => createLotcActor(id, side));
}

function createLotcPlayableFactions() {
  const groups = new Map();
  for (const { id, character } of skillSets) {
    const faction = factionId(character.faction);
    if (!groups.has(faction)) {
      groups.set(faction, {
        id: faction,
        label: character.faction === "Unkown" ? "Unknown" : character.faction,
        ids: [],
      });
    }
    groups.get(faction).ids.push(id);
  }
  return [...groups.values()].map(({ id, label, ids }) => Object.freeze({
    id,
    label,
    factory: ({ side = "ally" } = {}) => {
      if (!["ally", "enemy"].includes(side)) {
        throw new TypeError('Roster side must be "ally" or "enemy".');
      }
      return ids.map((characterId) => createLotcActor(characterId, side));
    },
  }));
}

const playableFactions = Object.freeze(createLotcPlayableFactions());

function getLotcCharacterPreview(actor) {
  const data = skillData[actor?.skillSet || actor?.id];
  const factionLabel = playableFactions.find((entry) => entry.id === actor?.faction)?.label
    || actor?.loreFaction || actor?.faction || "Independent";
  return createCharacterPreview(actor, data, factionLabel);
}

// Explicit legacy bridge for integrations still using characters/roster.js.
// Profile composition no longer calls this or relies on its global state.
function registerLotcRoster() {
  const { registerFaction, PLAYABLE_FACTIONS } = require("../../characters/roster.js");
  for (const faction of playableFactions) {
    if (PLAYABLE_FACTIONS.some((entry) => entry.id === faction.id)) continue;
    registerFaction(faction);
  }
  return skillSets.map(({ id }) => id);
}

function createLotcBattle(options = {}) {
  return require("../../application/profiles/lotc.js").createLotcBattle(options);
}

module.exports = {
  registerLotcRoster,
  createLotcActor,
  createLotcBattle,
  lotcCharacterIds: skillSets.map(({ id }) => id),
  ROSTER_KEY,
  skillSets,
  skillData,
  createPlayableRoster: createLotcPlayableRoster,
  getCharacterPreview: getLotcCharacterPreview,
  playableFactions,
  enemyContent,
  source,
};
