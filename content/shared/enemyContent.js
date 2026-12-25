"use strict";

const { makeActor } = require("../../domain/actors/actorFactory.js");
const { ENEMY_STAT_KEY_SET: ENEMY_STAT_KEYS } = require("../../domain/stats/statDefinitions.js");
const { validateSkillData } = require("../../combat-core/core/skillDataValidation.js");
const { validatePolicy } = require("../../combat-core/ai/enemyAI.js");

const REQUIRED_ENEMY_STATS = ["HP", "MP", "ATK", "MPow", "DEF", "RES", "SPD"];

function createProfileEnemyContent({ enemies, encounters, enemySkills, enemyPolicies }) {
  const enemyDefinitions = Object.freeze({ ...enemies });
  const encounterDefinitions = Object.freeze({ ...encounters });
  const skillDefinitions = Object.freeze({ ...enemySkills });
  const policies = Object.freeze({ basicOnly: require("./enemyPolicies/basicOnly.js"), ...enemyPolicies });

  function createEnemyFromDefinition(definition, { stats: statOverrides = {}, actorId, boss = false } = {}) {
    if (!definition || !definition.id || !definition.name || !definition.stats) {
      throw new TypeError("Invalid enemy definition: id, name and stats are required.");
    }
    return makeActor({
      id: actorId || definition.id,
      name: definition.name,
      side: "enemy",
      faction: definition.faction || "unknown",
      role: definition.role || (definition.roles || []).join(" / "),
      roles: [...(definition.roles || [])],
      ...(definition.capabilities ? { capabilities: [...definition.capabilities] } : {}),
      ...(definition.skillSet ? { skillSet: definition.skillSet } : {}),
      ...(definition.passive ? { passive: structuredClone(definition.passive) } : {}),
      ...(definition.targetSelection ? { targetSelection: definition.targetSelection } : {}),
      aiPolicy: definition.aiPolicy || "basicOnly",
      ...(boss || definition.boss ? { boss: true } : {}),
      stats: {
        CritRate: 5, Evasion: 0, masteryBonus: {}, masteryResistance: {},
        ...structuredClone(definition.stats), ...structuredClone(statOverrides),
      },
    });
  }

  function normalizeEntry(entry) {
    if (typeof entry === "string") return { enemyId: entry, stats: {}, instanceId: null, boss: false };
    if (!entry || typeof entry !== "object" || typeof entry.enemy !== "string") {
      throw new TypeError("Enemy entry must be an enemy id or an object with an enemy field.");
    }
    const stats = entry.stats || {};
    for (const [key, value] of Object.entries(stats)) {
      if (!ENEMY_STAT_KEYS.has(key) || !Number.isFinite(value) || value < 0) {
        throw new TypeError(`Invalid enemy stat override ${key}.`);
      }
    }
    if (entry.instanceId !== undefined && (typeof entry.instanceId !== "string" || !entry.instanceId.trim())) {
      throw new TypeError("Enemy instanceId must be a non-empty string.");
    }
    if (entry.boss !== undefined && typeof entry.boss !== "boolean") {
      throw new TypeError("Enemy boss flag must be a boolean when provided.");
    }
    return { enemyId: entry.enemy, stats, instanceId: entry.instanceId || null, boss: entry.boss === true };
  }

  function createEnemyEntries(entries, encounterId) {
    if (!Array.isArray(entries)) throw new TypeError(`Encounter "${encounterId}" enemies must be an array.`);
    const actorIds = new Set();
    return entries.map((raw) => {
      const entry = normalizeEntry(raw);
      const definition = enemyDefinitions[entry.enemyId];
      if (!definition) throw new Error(`Encounter "${encounterId}" references unknown enemy "${entry.enemyId}".`);
      const actorId = entry.instanceId ? `${definition.id}-${entry.instanceId}` : definition.id;
      if (actorIds.has(actorId)) throw new Error(`Encounter "${encounterId}" creates duplicate enemy actor id "${actorId}".`);
      actorIds.add(actorId);
      return createEnemyFromDefinition(definition, { stats: entry.stats, actorId, boss: entry.boss });
    });
  }

  function getWaves(encounter) {
    return Array.isArray(encounter.waves)
      ? encounter.waves
      : [{ id: "main", name: encounter.name || "Main Wave", enemies: encounter.enemies || [] }];
  }

  function createEncounterWaveEnemies(id, index = 0) {
    const encounter = encounterDefinitions[id];
    if (!encounter) throw new Error(`Unknown encounter "${id}".`);
    const wave = getWaves(encounter)[index];
    if (!wave) throw new Error(`Encounter "${id}" has no wave at index ${index}.`);
    return createEnemyEntries(wave.enemies, id);
  }

  function createEncounterReinforcements(id, reinforcementId) {
    const encounter = encounterDefinitions[id];
    if (!encounter) throw new Error(`Unknown encounter "${id}".`);
    const reinforcement = (encounter.reinforcements || []).find((entry) => entry.id === reinforcementId);
    if (!reinforcement) throw new Error(`Unknown reinforcement "${reinforcementId}" in encounter "${id}".`);
    return createEnemyEntries(reinforcement.enemies, id);
  }

  function validateEncounterData(encounter) {
    if (!encounter || typeof encounter.id !== "string" || !encounter.id.trim()) {
      throw new TypeError("Encounter needs an id.");
    }
    const waves = getWaves(encounter);
    if (!waves.length) throw new TypeError(`Encounter "${encounter.id}" needs at least one wave.`);
    for (const [index, wave] of waves.entries()) {
      if (!wave || !Array.isArray(wave.enemies) || !wave.enemies.length) {
        throw new TypeError(`Encounter "${encounter.id}" wave ${index + 1} needs at least one enemy entry.`);
      }
      for (const raw of wave.enemies) {
        const entry = normalizeEntry(raw);
        if (!enemyDefinitions[entry.enemyId]) throw new Error(`Encounter "${encounter.id}" references unknown enemy "${entry.enemyId}".`);
      }
    }
    const reinforcementIds = new Set();
    for (const reinforcement of encounter.reinforcements || []) {
      if (!reinforcement || typeof reinforcement.id !== "string" || !reinforcement.id.trim() || reinforcementIds.has(reinforcement.id)) {
        throw new TypeError(`Encounter "${encounter.id}" has an invalid or duplicate reinforcement id.`);
      }
      reinforcementIds.add(reinforcement.id);
      if (reinforcement.trigger?.type !== "enemyDefeatedCount" || !Number.isInteger(reinforcement.trigger.atLeast) || reinforcement.trigger.atLeast < 1) {
        throw new TypeError(`Reinforcement "${reinforcement.id}" has an unsupported trigger.`);
      }
      if (!Array.isArray(reinforcement.enemies) || !reinforcement.enemies.length) {
        throw new TypeError(`Reinforcement "${reinforcement.id}" needs at least one enemy.`);
      }
      for (const raw of reinforcement.enemies) {
        const entry = normalizeEntry(raw);
        if (!enemyDefinitions[entry.enemyId]) throw new Error(`Reinforcement "${reinforcement.id}" references unknown enemy "${entry.enemyId}".`);
      }
    }
    if (encounter.rewards !== undefined && (!encounter.rewards || typeof encounter.rewards !== "object" || Array.isArray(encounter.rewards))) {
      throw new TypeError(`Encounter "${encounter.id}" rewards must be an object.`);
    }
    return true;
  }

  function buildEnemySkills(interpreter) {
    return Object.fromEntries(Object.entries(skillDefinitions).map(([id, data]) => {
      validateSkillData(data, interpreter.effectRegistry);
      return [id, interpreter.buildSkills(data)];
    }));
  }

  function validateContent() {
    for (const [id, definition] of Object.entries(enemyDefinitions)) {
      if (definition.id !== id || !definition.name || !definition.stats) {
        throw new TypeError(`Invalid ${id} enemy definition: id, name and stats are required.`);
      }
      for (const stat of REQUIRED_ENEMY_STATS) {
        const value = definition.stats[stat];
        if (!Number.isFinite(value) || value < 0 || (stat === "HP" && value <= 0)) {
          throw new TypeError(`Enemy "${id}" needs a valid ${stat} stat.`);
        }
      }
      if (definition.skillSet && !skillDefinitions[definition.skillSet]) {
        throw new Error(`Enemy "${id}" references unknown skill set "${definition.skillSet}".`);
      }
      if (definition.aiPolicy && !policies[definition.aiPolicy]) {
        throw new Error(`Enemy "${id}" references unknown AI policy "${definition.aiPolicy}".`);
      }
      for (const [key, value] of Object.entries(definition.stats)) {
        if (!ENEMY_STAT_KEYS.has(key) || !Number.isFinite(value) || value < 0) {
          throw new TypeError(`Enemy "${id}" has invalid stat ${key}.`);
        }
      }
    }
    for (const [id, data] of Object.entries(skillDefinitions)) {
      if (data.characterId !== id) throw new Error(`Enemy skill set "${id}" must use a matching characterId.`);
      validateSkillData(data);
    }
    for (const [id, policy] of Object.entries(policies)) {
      if (policy.id !== id) throw new Error(`Enemy AI policy key mismatch: ${id}.`);
      validatePolicy(policy);
    }
    for (const [id, encounter] of Object.entries(encounterDefinitions)) {
      if (encounter.id !== id) throw new Error(`Encounter key mismatch: ${id}.`);
      validateEncounterData(encounter);
    }
    return true;
  }

  validateContent();
  return {
    enemies: enemyDefinitions,
    encounters: encounterDefinitions,
    enemySkills: skillDefinitions,
    enemyPolicies: policies,
    createEnemyFromDefinition,
    createEncounterWaveEnemies,
    createEncounterReinforcements,
    validateEncounterData,
    buildEnemySkills,
    validateContent,
  };
}

module.exports = { createProfileEnemyContent };
