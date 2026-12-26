"use strict";

const REQUIRED_STATS = ["HP", "MP", "ATK", "MPow", "DEF", "RES", "SPD"];
const { validateSkillData: validateDeclarativeSkillData } = require("../../combat-core/core/skillDataValidation.js");
const { validateProfileContracts } = require("./index.js");
const TARGETING = new Set(["enemy", "ally", "none", "mode"]);
const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);


function validateSkillSet(skillSet, characterId, issues) {
  const label = `character ${characterId} skillData`;
  if (!isRecord(skillSet)) { issues.push({ severity: "error", code: "SKILLSET_MISSING", path: label, message: "Skill set is missing or not an object." }); return; }
  const definition = skillSet.definition || skillSet;
  const setId = skillSet.characterId || skillSet.id || definition.characterId;
  if (setId !== characterId) issues.push({ severity: "error", code: "SKILLSET_ID_MISMATCH", path: label, message: `Expected characterId ${characterId}, received ${String(setId)}.` });
  if (!Array.isArray(definition.skills) || !definition.skills.length) { issues.push({ severity: "error", code: "SKILLS_EMPTY", path: label, message: "Skills must be a non-empty array." }); return; }
  const keys = new Set();
  definition.skills.forEach((skill, index) => {
    const path = `${label}.skills[${index}]`;
    if (!isRecord(skill)) { issues.push({ severity: "error", code: "SKILL_INVALID", path, message: "Skill entry must be an object." }); return; }
    if (typeof skill.key !== "string" || !skill.key.trim()) issues.push({ severity: "error", code: "SKILL_KEY_MISSING", path, message: "Skill key must be a non-empty string." });
    else if (keys.has(skill.key)) issues.push({ severity: "error", code: "SKILL_KEY_DUPLICATE", path, message: `Duplicate skill key ${skill.key}.` });
    else keys.add(skill.key);
    if (typeof skill.name !== "string" || !skill.name.trim()) issues.push({ severity: "error", code: "SKILL_NAME_MISSING", path, message: "Skill name is missing." });
    if (!Number.isFinite(skill.cost) || skill.cost < 0) issues.push({ severity: "error", code: "SKILL_COST_INVALID", path, message: "Skill cost must be finite and non-negative." });
    if (!Number.isInteger(skill.cooldown) || skill.cooldown < 0) issues.push({ severity: "error", code: "SKILL_COOLDOWN_INVALID", path, message: "Skill cooldown must be a non-negative integer." });
    if (!TARGETING.has(skill.targeting)) issues.push({ severity: "error", code: "SKILL_TARGETING_INVALID", path, message: `Unsupported targeting value ${String(skill.targeting)}.` });
    if (skill.targeting === "mode") {
      if (!Array.isArray(skill.modes) || skill.modes.length < 2) issues.push({ severity: "error", code: "SKILL_MODES_INVALID", path, message: "Mode-targeted skills need at least two modes." });
      else skill.modes.forEach((mode, modeIndex) => {
        const modePath = `${path}.modes[${modeIndex}]`;
        if (!isRecord(mode) || !TARGETING.has(mode.targeting) || mode.targeting === "mode" || !Array.isArray(mode.effects) || !mode.effects.length) issues.push({ severity: "error", code: "SKILL_MODE_INVALID", path: modePath, message: "Each mode needs valid targeting and a non-empty effects array." });
      });
    } else if (!Array.isArray(skill.effects) || !skill.effects.length) issues.push({ severity: "error", code: "SKILL_EFFECTS_EMPTY", path, message: "Skill must have a non-empty effects array." });
  });
}


function validateContentProfile(profile, { checkIsolation = true } = {}) {
  const issues = [];
  const error = (code, path, message) => issues.push({ severity: "error", code, path, message });
  if (!isRecord(profile)) return { valid: false, profileId: null, characterCount: 0, issues: [{ severity: "error", code: "PROFILE_INVALID", path: "profile", message: "Profile must be an object." }] };
  if (typeof profile.id !== "string" || !profile.id.trim()) error("PROFILE_ID_MISSING", "profile.id", "Profile ID is required.");
  if (!Array.isArray(profile.characterIds) || !profile.characterIds.length) error("PROFILE_ROSTER_EMPTY", "profile.characterIds", "Profile needs at least one character ID.");
  let roster = [];
  try { roster = profile.listCharacters(); } catch (err) { error("ROSTER_READ_FAILED", "profile.listCharacters", err.message); }
  if (!Array.isArray(roster)) { error("ROSTER_INVALID", "profile.listCharacters", "listCharacters() must return an array."); roster = []; }
  const rosterIds = new Set();
  roster.forEach((entry, index) => {
    const path = `roster[${index}]`;
    if (!isRecord(entry)) { error("ROSTER_ENTRY_INVALID", path, "Roster entry must be an object."); return; }
    if (typeof entry.id !== "string" || !entry.id.trim()) error("CHARACTER_ID_MISSING", `${path}.id`, "Character ID is required.");
    else if (rosterIds.has(entry.id)) error("CHARACTER_ID_DUPLICATE", `${path}.id`, `Duplicate character ID ${entry.id}.`);
    else rosterIds.add(entry.id);
    if (typeof entry.name !== "string" || !entry.name.trim()) error("CHARACTER_NAME_MISSING", `${path}.name`, "Character name is required.");
    if (!isRecord(entry.stats)) error("CHARACTER_STATS_MISSING", `${path}.stats`, "Character stats must be an object.");
    else {
      for (const stat of REQUIRED_STATS) {
        const value = stat === "MPow" ? (entry.stats.MPow ?? entry.stats.Mpow) : entry.stats[stat];
        if (!Number.isFinite(value) || value < 0 || (stat === "HP" && value <= 0)) error("CHARACTER_STAT_INVALID", `${path}.stats.${stat}`, `${stat} must be finite and ${stat === "HP" ? "greater than" : "at least"} 0.`);
      }
      for (const stat of ["EVA", "Evasion", "CritRate"]) if (entry.stats[stat] !== undefined && (!Number.isFinite(entry.stats[stat]) || entry.stats[stat] < 0 || entry.stats[stat] > 100)) error("CHARACTER_STAT_RANGE", `${path}.stats.${stat}`, `${stat} must be between 0 and 100.`);
    }
  });
  const declaredIds = Array.isArray(profile.characterIds) ? profile.characterIds : [];
  declaredIds.forEach((id, index) => { if (!rosterIds.has(id)) error("PROFILE_ID_NOT_IN_ROSTER", `profile.characterIds[${index}]`, `Character ID ${id} is not present in listCharacters().`); });
  rosterIds.forEach((id) => { if (!declaredIds.includes(id)) error("ROSTER_ID_NOT_DECLARED", `roster.${id}`, `Character ${id} is missing from profile.characterIds.`); });
  if (typeof profile.createActor === "function") {
    for (const id of declaredIds) {
      try {
        const actor = profile.createActor(id, "ally");
        if (!isRecord(actor) || actor.id !== id || !isRecord(actor.stats)) error("ACTOR_FACTORY_INVALID", `createActor(${id})`, "Actor factory returned an invalid actor shape.");
        else for (const stat of REQUIRED_STATS) if (!Number.isFinite(actor.stats[stat]) || actor.stats[stat] < 0 || (stat === "HP" && actor.stats[stat] <= 0)) error("ACTOR_STAT_INVALID", `actor.${id}.stats.${stat}`, `Actor stat ${stat} is invalid.`);
      } catch (err) { error("ACTOR_FACTORY_THROW", `createActor(${id})`, err.message); }
    }
  }
  if (Array.isArray(profile.skillSets)) for (const entry of profile.skillSets) {
    const skillId = entry?.characterId || entry?.id || entry?.definition?.characterId;
    validateSkillSet(entry, skillId, issues);
    if (profile.id === "fod" && entry?.skills) {
      try { validateDeclarativeSkillData(entry); }
      catch (err) { error("SKILL_DATA_SCHEMA_INVALID", `skillData.${skillId}`, err.message); }
    }
  }
  const contractResult = validateProfileContracts(profile);
  issues.push(...contractResult.issues);
  if (checkIsolation && typeof profile.createActor === "function" && declaredIds.length) {
    try {
      const first = profile.createActor(declaredIds[0], "ally");
      const second = profile.createActor(declaredIds[0], "ally");
      const original = profile.listCharacters().find((entry) => entry.id === declaredIds[0]);
      const originalHp = original?.stats?.HP;
      first.stats.HP = -123;
      first.statuses.__validationProbe = { turns: 999 };
      first.capabilities.push("__validationProbe");
      first.passiveFlags ||= {}; first.cooldowns ||= {};
      first.passiveFlags.__validationProbe = true;
      first.cooldowns.__validationProbe = 99;
      if (first.characterData && typeof first.characterData === "object") first.characterData.__validationProbe = true;
      if (second.stats.HP === -123 || second.statuses.__validationProbe || second.capabilities.includes("__validationProbe") || second.passiveFlags.__validationProbe || second.cooldowns.__validationProbe || second.characterData?.__validationProbe || original?.stats?.HP !== originalHp) error("PROFILE_ISOLATION_FAILED", `profile.${profile.id}`, "Actor instances share mutable data with each other or source profile data.");
    } catch (err) { error("PROFILE_ISOLATION_CHECK_FAILED", `profile.${profile.id}`, err.message); }
  }
  return { valid: !issues.some((entry) => entry.severity === "error"), profileId: profile.id || null, characterCount: rosterIds.size, skillSetCount: Array.isArray(profile.skillSets) ? profile.skillSets.length : null, contractSummary: contractResult.skipped ? null : { enemyCount: contractResult.enemyCount, policyCount: contractResult.policyCount }, issues };
}


function validateAllProfiles(profiles) {
  return profiles.map((profile) => validateContentProfile(profile));
}

module.exports = { validateContentProfile, validateAllProfiles, validateSkillSet, REQUIRED_STATS };
