"use strict";

const lotc = require("../lotc/index.js");
const source = lotc.source;
const { createLotcBattle } = require("../../application/profiles/lotc.js");
const roster = source.rosters[lotc.ROSTER_KEY];

function listCharacters() {
  return roster.map((entry) => {
    const character = source.charactersInfo[entry.id] || {};
    return {
      id: entry.id,
      name: character.name || entry.displayName,
      faction: character.faction || entry.faction,
      role: character.role || (entry.roles || []).join(" / "),
      roles: entry.roles || [],
      factions: String(entry.faction || character.faction || "").split(/[;,]/).map((value) => value.trim()).filter(Boolean),
      masteries: (character.masterImages || []).map((image) => String(image).replace(/\\/g, "/").split("/").pop().replace(/\.[^.]+$/, "")).filter(Boolean),
      codename: character.codename || entry.subtitle,
      stats: character.stats || {},
      passive: character.passiveSkill?.title || "",
      passiveDescription: character.passiveSkill?.description || "",
      signatureAbility: character.skill3?.title || character.ultimate?.title || "",
      portrait: source.backgrounds[entry.id]?.portrait || null,
      profile: entry.profile || null,
      subtitle: entry.subtitle || null,
    };
  });
}


module.exports = {
  id: "lotc",
  name: "LOTC",
  description: "Fantasy character content profile",
  listCharacters,
  characterIds: lotc.lotcCharacterIds,
  createActor: lotc.createLotcActor,
  createBattle: createLotcBattle,
  createPlayableRoster: lotc.createPlayableRoster,
  playableFactions: lotc.playableFactions,
  skillSets: lotc.skillSets,
  contractHandlers: {
    passive: ["sharedPassive"],
    summon: ["lotcBloomGolem", "lotcTreantStrike"],
    special: ["cycleElement"],
  },
  enemyContent: lotc.enemyContent,
  source,
};
