"use strict";

const { makeActor } = require("../../domain/actors/actorFactory.js");
const { createSkillInterpreter } = require("../../combat-core/core/skillInterpreter.js");
const { createBattle } = require("../../combat-core/core/battle.js");
const { createDefaultBattleContentPort } = require("../shared/defaultBattleContent.js");
const { createHeadlessUI } = require("../../combat-core/core/headlessUI.js");
const enemyContent = require("../fod/enemies/index.js");
const { createSharedEffectHandlers } = require("../shared/effectHandlers.js");
const { source, ROSTER_KEY, fodSkillSets } = require("../fod/skillSets.js");
const { createFodPassiveHandlers } = require("../fod/passives.js");
const { createCharacterPreview } = require("../shared/characterPreview.js");

function createMeo9Handler(context) {
  return function fodMeo9(summon) {
    const allies = context.alive(context.state, summon.side).filter((unit) => !unit.summon);
    const low = allies.filter((unit) => unit.hp / unit.stats.HP < 0.25)
      .sort((a, b) => a.hp / a.stats.HP - b.hp / b.stats.HP)[0];
    if (low) {
      context.heal(low, Math.floor(low.stats.HP * 0.1));
      return;
    }
    const target = context.alive(context.state, summon.side === "ally" ? "enemy" : "ally")
      .find((unit) => !unit.summon);
    if (target) {
      const owner = context.state.actors.find((unit) => unit.id === summon.ownerId);
      if (owner) summon.stats.ATK = context.effectiveStat ? context.effectiveStat(owner, "ATK") : owner.stats.ATK;
      const power = owner?.statuses?.nano_singularity_atk ? 1.0 : 0.75;
      context.hitPhysical(summon, target, power, false);
    }
  };
}

const roster = source.rosters[ROSTER_KEY];
const charactersInfo = source.charactersInfo;
const ids = roster.map((entry) => entry.id);
const profileById = new Map(roster.map((entry) => [entry.id, entry]));

function createFodSkills(context) {
  const effectHandlers = createSharedEffectHandlers(context);
  const summonHandlers = { fodMeo9: createMeo9Handler(context) };
  const interpreter = createSkillInterpreter({
    ...context,
    effectHandlers: { ...effectHandlers, ...(context.effectHandlers || {}) },
    summonHandlers: { ...summonHandlers, ...(context.summonHandlers || {}) },
  });
  const skills = Object.fromEntries(ids.map((id) => [id, interpreter.buildSkills(fodSkillSets[id])]));
  return { skills, enemySkills: enemyContent.buildEnemySkills(interpreter), ...interpreter };
}
function listCharacters() {
  return roster.map((entry) => {
    const character = charactersInfo[entry.id] || {};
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
      portrait: null,
      profile: null,
      subtitle: entry.subtitle || null,
      roles: entry.roles || [],
      accent: entry.accent || null,
    };
  });
}
function createFodActor(id, side = "ally") {
  const character = charactersInfo[id];
  const entry = profileById.get(id);
  if (!character || !entry) throw new Error(`Unknown FOD character "${id}".`);
  const s = character.stats || {};
  const isSynthetic = ["gdbv1", "pulse7"].includes(id);
  return makeActor({
    id, name: character.name || entry.displayName, displayName: entry.displayName, subtitle: entry.subtitle,
    side, faction: String(character.faction || entry.faction || "unknown").toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    loreFaction: character.faction || entry.faction, role: character.role || (entry.roles || []).join(" / "), roles: entry.roles || [], skillSet: id,
    stats: { HP: Number(s.HP) || 1, MP: Number(s.MP) || 0, ATK: Number(s.ATK) || 1, MPow: Number(s.Mpow ?? s.MPow) || 1, DEF: Number(s.DEF) || 0, RES: Number(s.RES) || 0, SPD: Number(s.SPD) || 1, Evasion: Number(s.EVA) || 0, CritRate: Number(s.CritRate) || 0, masteryBonus: {}, masteryResistance: {} },
    passive: fodSkillSets[id].passive, profile: null, portrait: null, gender: character.gender, race: character.race, occupation: character.occupation,
    weapons: [...(character.weapons || [])], masterImages: [...(character.masterImages || [])],
    backstory: character.backstory || "", characterData: structuredClone(character),
    capabilities: isSynthetic ? ["mechanical", "electronic-systems", "synthetic"] : ["organic", "biological-processes"],
  });
}
function createFodPlayableRoster({ side = "ally" } = {}) {
  if (!["ally", "enemy"].includes(side)) {
    throw new TypeError('Roster side must be "ally" or "enemy".');
  }
  return ids.map((id) => createFodActor(id, side));
}

function createFodPlayableFactions() {
  const groups = new Map();
  for (const entry of roster) {
    const character = charactersInfo[entry.id] || {};
    const label = character.faction || entry.faction || "Unknown";
    const id = String(label).trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "unknown";
    if (!groups.has(id)) groups.set(id, { id, label, ids: [] });
    groups.get(id).ids.push(entry.id);
  }
  return Object.freeze([...groups.values()].map(({ id, label, ids: factionIds }) => Object.freeze({
    id,
    label,
    factory: ({ side = "ally" } = {}) => {
      if (!["ally", "enemy"].includes(side)) {
        throw new TypeError('Roster side must be "ally" or "enemy".');
      }
      return factionIds.map((characterId) => createFodActor(characterId, side));
    },
  })));
}
const playableFactions = createFodPlayableFactions();

function getFodCharacterPreview(actor) {
  const data = fodSkillSets[actor?.skillSet || actor?.id];
  const factionLabel = playableFactions.find((entry) => entry.id === actor?.faction)?.label
    || actor?.loreFaction || actor?.faction || "Independent";
  return createCharacterPreview(actor, data, factionLabel);
}

function createFodBattle(options = {}) {
  return require("../../application/profiles/fod.js").createFodBattle(options);
}

module.exports = {
  createMeo9Handler,
  createFodSkills,
  id: "fod",
  name: "FOD",
  description: "Sci-fi character content profile",
  listCharacters,
  characterIds: ids,
  createActor: createFodActor,
  createBattle: createFodBattle,
  createPlayableRoster: createFodPlayableRoster,
  getCharacterPreview: getFodCharacterPreview,
  playableFactions,
  skillSets: Object.values(fodSkillSets),
  contractHandlers: {
    passive: ["fodPassive"],
    summon: ["fodMeo9"],
  },
  enemyContent,
  source,
};
