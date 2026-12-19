
"use strict";

const { makeActor } = require("../../domain/actors/actorFactory");
const skillData = require("../../characters/skillData");
const { createSkills: createDefaultSkills } = require("../../characters/skills");
const enemyContent = require("./enemies");
const { registerFaction } = require("../../characters/roster");
const { buildLotcSkillSets, source, ROSTER_KEY } = require("./skillSets");
const {
  createSharedEffectHandlers,
  createSharedPassiveHandlers,
  createSharedSummonHandlers,
} = require("../shared/runtime");

const skillSets = buildLotcSkillSets();
const skillSetById = new Map(skillSets.map((entry) => [entry.id, entry]));
const roster = source.rosters[ROSTER_KEY];

for (const entry of skillSets) {
  if (!skillData[entry.id]) skillData.register(entry.id, entry.definition);
}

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

function registerLotcRoster() {
  const { PLAYABLE_FACTIONS } = require("../../characters/roster");
  const groups = new Map();
  for (const { id, character } of skillSets) {
    const faction = factionId(character.faction);
    if (!groups.has(faction)) groups.set(faction, { label: character.faction === "Unkown" ? "Unknown" : character.faction, ids: [] });
    groups.get(faction).ids.push(id);
  }
  for (const [id, group] of groups) {
    if (PLAYABLE_FACTIONS.some((entry) => entry.id === id)) continue;
    registerFaction({
      id,
      label: group.label,
      factory: ({ side = "ally" } = {}) => group.ids.map((characterId) => createLotcActor(characterId, side)),
    });
  }
  return skillSets.map(({ id }) => id);
}

function mergeFactory(baseFactory, extra) {
  if (!extra) return baseFactory;
  return (context) => ({
    ...baseFactory(context),
    ...(typeof extra === "function" ? extra(context) : extra),
  });
}

function createLotcBattle(options = {}) {
  registerLotcRoster();
  const { createBattle } = require("../../core/battle");
  const hasExplicitOpponentFactory = options.opponentFactory != null;
  const selectedEncounter = options.encounter ?? (hasExplicitOpponentFactory ? null : "lotc_ashen_border");
  return createBattle({
    ...options,
    maxActive: options.maxActive ?? 3,
    enemyMaxActive: options.enemyMaxActive ?? 5,
    encounter: selectedEncounter,
    content: {
      encounters: enemyContent.encounters,
      validateEncounterData: enemyContent.validateEncounterData,
      createEncounterWaveEnemies: enemyContent.createEncounterWaveEnemies,
      createEncounterReinforcements: enemyContent.createEncounterReinforcements,
      enemyPolicies: enemyContent.enemyPolicies,
      createSkills: (context) => ({
        ...createDefaultSkills(context, { enemySkillData: enemyContent.enemySkills }),
      }),
      ...(options.content || {}),
    },
    effectHandlers: mergeFactory(createSharedEffectHandlers, options.effectHandlers),
    passiveHandlers: mergeFactory(createSharedPassiveHandlers, options.passiveHandlers),
    summonHandlers: mergeFactory(createSharedSummonHandlers, options.summonHandlers),
  });
}

module.exports = {
  registerLotcRoster,
  createLotcActor,
  createLotcBattle,
  lotcCharacterIds: skillSets.map(({ id }) => id),
  ROSTER_KEY,
  skillSets,
  enemyContent,
  source,
};
