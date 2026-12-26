"use strict";

// Profile-owned content is validated at the content/application boundary.
// These contracts reuse the combat core's declarative skill validators while
// keeping profile-specific handlers registered as names, not core dependencies.
const { validateSkillData } = require("../../combat-core/core/skillDataValidation.js");
const { createDefaultEffectRegistry } = require("../../combat-core/systems/effects/index.js");
const { createPassiveRegistry } = require("../../combat-core/systems/passives/registry.js");
const { createSummonRegistry } = require("../../combat-core/systems/summons/registry.js");
const { validatePolicy } = require("../../combat-core/ai/enemyAI.js");
const { createSharedEffectHandlers } = require("../shared/effectHandlers.js");

const SHARED_ACTIONS = new Set([
  "buff", "buffByStatusCount", "cleanse", "cooldown", "damage", "damageReduction", "debuff",
  "dot", "flag", "heal", "healFromDamage", "hot", "restoreMP", "shield",
  "special", "stacks", "status", "summon", "summonTreant",
]);
const RECORD = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const STRING = (value) => typeof value === "string" && value.trim().length > 0;
const NUMBER = (value) => typeof value === "number" && Number.isFinite(value);

function namesFrom(value, label, issues) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.some((entry) => !STRING(entry))) {
    issues.push({ severity: "error", code: "CONTENT_HANDLER_LIST_INVALID", path: label, message: "Handler declarations must be an array of non-empty names." });
    return [];
  }
  return [...new Set(value)];
}

function createValidationRegistries(handlerDeclarations = {}, issues = []) {
  const effects = createDefaultEffectRegistry({});
  effects.register("sharedAction", createSharedEffectHandlers({}).sharedAction);

  const passives = createPassiveRegistry({});
  const passiveNames = namesFrom(handlerDeclarations.passive, "contractHandlers.passive", issues);
  for (const name of passiveNames) {
    if (!passives.has(name)) passives.register(name, () => {});
  }

  const summons = createSummonRegistry({});
  const summonNames = namesFrom(handlerDeclarations.summon, "contractHandlers.summon", issues);
  for (const name of summonNames) {
    if (!summons.has(name)) summons.register(name, () => {});
  }

  const specialNames = namesFrom(handlerDeclarations.special, "contractHandlers.special", issues);
  return { effects, passives, summons, passiveNames, summonNames, specialNames };
}

function validateSharedActionStep(step, path, summonNames, specialNames, issues) {
  const fail = (code, message) => issues.push({ severity: "error", code, path, message });
  if (!RECORD(step) || !STRING(step.action)) {
    fail("SHARED_ACTION_STEP_INVALID", "Shared-action steps must be objects with a non-empty action name.");
    return;
  }
  if (!SHARED_ACTIONS.has(step.action)) {
    fail("SHARED_ACTION_UNSUPPORTED", `Unsupported shared-action operation \"${step.action}\".`);
    return;
  }
  if (step.target !== undefined && !STRING(step.target)) {
    fail("SHARED_ACTION_TARGET_INVALID", "A shared-action target selector must be a non-empty string.");
  }

  const needsTarget = new Set([
    "damage", "status", "buff", "debuff", "hot", "dot", "shield", "heal",
    "cleanse", "damageReduction", "buffByStatusCount",
  ]);
  if (needsTarget.has(step.action) && !STRING(step.target)) {
    fail("SHARED_ACTION_TARGET_MISSING", `${step.action} requires a target selector.`);
  }

  if (["status", "buff", "debuff", "hot", "dot", "damageReduction", "buffByStatusCount"].includes(step.action) && !STRING(step.id)) {
    fail("SHARED_ACTION_ID_MISSING", `${step.action} requires a non-empty id.`);
  }
  if (step.action === "damage" && (!(NUMBER(step.power) && step.power > 0) || !STRING(step.element))) {
    fail("SHARED_ACTION_DAMAGE_INVALID", "damage requires an element and positive finite power.");
  }
  if (step.action === "dot" && (!(NUMBER(step.power) && step.power > 0) || !STRING(step.element) || !Number.isInteger(step.turns) || step.turns < 1)) {
    fail("SHARED_ACTION_DOT_INVALID", "dot requires an element, positive power, and positive integer turns.");
  }
  if (step.action === "summon") {
    if (!STRING(step.handler)) fail("SHARED_ACTION_SUMMON_HANDLER_MISSING", "summon requires a handler name.");
    else if (!summonNames.includes(step.handler)) fail("SHARED_ACTION_SUMMON_HANDLER_UNKNOWN", `summon references undeclared handler \"${step.handler}\".`);
    if (step.name !== undefined && !STRING(step.name)) fail("SHARED_ACTION_SUMMON_NAME_INVALID", "Summon name must be a non-empty string when supplied.");
    if (step.turns !== undefined && (!Number.isInteger(step.turns) || step.turns < 1)) fail("SHARED_ACTION_SUMMON_TURNS_INVALID", "Summon turns must be a positive integer.");
    if (step.stats !== undefined && !RECORD(step.stats)) fail("SHARED_ACTION_SUMMON_STATS_INVALID", "Summon stats must be an object when supplied.");
  }
  if (step.action === "summonTreant" && !summonNames.includes("lotcTreantStrike")) {
    fail("SHARED_ACTION_SUMMON_HANDLER_UNKNOWN", "summonTreant requires the profile to declare the lotcTreantStrike lifecycle handler.");
  }
  if (step.action === "cooldown" && !STRING(step.skillKey)) fail("SHARED_ACTION_SKILL_KEY_MISSING", "cooldown requires a skillKey.");
  if (step.action === "flag" && (!STRING(step.id) || step.value === undefined || (typeof step.value === "object" && step.value !== null))) {
    fail("SHARED_ACTION_FLAG_INVALID", "flag requires an id and a primitive value.");
  }
  if (step.action === "special") {
    if (!STRING(step.id)) fail("SHARED_ACTION_SPECIAL_ID_MISSING", "special requires a non-empty id.");
    else if (!specialNames.includes(step.id)) fail("SHARED_ACTION_SPECIAL_HANDLER_UNKNOWN", `special references undeclared profile rule \"${step.id}\".`);
  }
  if (step.action === "stacks" && !STRING(step.id)) fail("SHARED_ACTION_STACK_ID_MISSING", "stacks requires a non-empty id.");
}

function validateSharedActionEffects(data, summonNames, specialNames, issues, basePath) {
  const checkEffects = (effects, path) => {
    if (!Array.isArray(effects)) return;
    effects.forEach((effect, effectIndex) => {
      if (effect?.type !== "sharedAction") return;
      if (!Array.isArray(effect.steps) || !effect.steps.length) {
        issues.push({ severity: "error", code: "SHARED_ACTION_STEPS_EMPTY", path: `${path}[${effectIndex}].steps`, message: "sharedAction requires a non-empty steps array." });
        return;
      }
      effect.steps.forEach((step, stepIndex) => validateSharedActionStep(step, `${path}[${effectIndex}].steps[${stepIndex}]`, summonNames, specialNames, issues));
    });
  };

  (data.skills || []).forEach((skill, skillIndex) => {
    const skillPath = `${basePath}.skills[${skillIndex}]`;
    checkEffects(skill?.effects, `${skillPath}.effects`);
    (skill?.modes || []).forEach((mode, modeIndex) => checkEffects(mode?.effects, `${skillPath}.modes[${modeIndex}].effects`));
  });
}

function validateEnemyContent(enemyContent, issues, profileId) {
  if (!enemyContent || typeof enemyContent !== "object") return { enemyCount: 0, policyCount: 0 };
  const path = `profile.${profileId}.enemyContent`;
  try {
    if (typeof enemyContent.validateContent === "function") enemyContent.validateContent();
  } catch (error) {
    issues.push({ severity: "error", code: "ENEMY_CONTENT_INVALID", path, message: error.message });
  }

  const policies = enemyContent.enemyPolicies || {};
  for (const [id, policy] of Object.entries(policies)) {
    if (policy?.id !== id) {
      issues.push({ severity: "error", code: "ENEMY_POLICY_ID_MISMATCH", path: `${path}.enemyPolicies.${id}`, message: `Policy id must match registry key \"${id}\".` });
    }
    try { validatePolicy(policy); }
    catch (error) {
      issues.push({ severity: "error", code: "ENEMY_POLICY_INVALID", path: `${path}.enemyPolicies.${id}`, message: error.message });
    }
  }

  const enemies = enemyContent.enemies || {};
  const enemySkills = enemyContent.enemySkills || {};
  for (const [id, enemy] of Object.entries(enemies)) {
    if (enemy.aiPolicy && !policies[enemy.aiPolicy]) {
      issues.push({ severity: "error", code: "ENEMY_POLICY_REFERENCE_MISSING", path: `${path}.enemies.${id}.aiPolicy`, message: `Unknown enemy policy \"${enemy.aiPolicy}\".` });
    }
    if (enemy.skillSet && !enemySkills[enemy.skillSet]) {
      issues.push({ severity: "error", code: "ENEMY_SKILLSET_REFERENCE_MISSING", path: `${path}.enemies.${id}.skillSet`, message: `Unknown enemy skill set \"${enemy.skillSet}\".` });
    }
    const skillSet = enemySkills[enemy.skillSet];
    if (skillSet && enemy.aiPolicy && policies[enemy.aiPolicy]) {
      const keys = new Set((skillSet.skills || []).map((skill) => skill.key));
      const referenced = [
        ...policies[enemy.aiPolicy].rules.map((rule) => rule?.action?.key),
        policies[enemy.aiPolicy].fallback?.key,
        ...policies[enemy.aiPolicy].rules.flatMap((rule) => (rule?.when || []).filter((condition) => condition?.type === "skillReady").map((condition) => condition.key)),
      ].filter(Boolean);
      for (const key of referenced) {
        if (!keys.has(key)) issues.push({ severity: "error", code: "ENEMY_POLICY_SKILL_REFERENCE_MISSING", path: `${path}.enemies.${id}.aiPolicy`, message: `Policy \"${enemy.aiPolicy}\" references skill \"${key}\" not present in \"${enemy.skillSet}\".` });
      }
    }
  }
  return { enemyCount: Object.keys(enemies).length, policyCount: Object.keys(policies).length };
}

function validateProfileContracts(profile) {
  const issues = [];
  if (!RECORD(profile) || (profile.skillSets === undefined && profile.enemyContent === undefined)) {
    return { valid: true, skipped: true, profileId: profile?.id || null, skillSetCount: 0, enemyCount: 0, policyCount: 0, issues };
  }

  // Empty declarations remain valid for older/custom profiles that use only
  // built-in handlers. Any custom reference still fails unless it is declared.
  const declarations = RECORD(profile.contractHandlers) ? profile.contractHandlers : {};
  const registries = createValidationRegistries(declarations, issues);
  const skillSets = Array.isArray(profile.skillSets) ? profile.skillSets : [];
  if (!skillSets.length) {
    issues.push({ severity: "error", code: "CONTENT_SKILLSETS_MISSING", path: `profile.${profile.id}.skillSets`, message: "A content profile must provide at least one skill set." });
  }
  const seenCharacterIds = new Set();
  skillSets.forEach((entry, index) => {
    const data = entry?.definition || entry;
    const characterId = data?.characterId || entry?.id;
    const path = `profile.${profile.id}.skillSets[${index}]`;
    if (!STRING(characterId)) {
      issues.push({ severity: "error", code: "CONTENT_SKILLSET_ID_MISSING", path, message: "Skill set needs a characterId (or a matching wrapper id)." });
      return;
    }
    if (seenCharacterIds.has(characterId)) {
      issues.push({ severity: "error", code: "CONTENT_SKILLSET_ID_DUPLICATE", path, message: `Duplicate skill set for character \"${characterId}\".` });
    }
    seenCharacterIds.add(characterId);
    try { validateSkillData(data, registries.effects, registries.passives, registries.summons); }
    catch (error) {
      issues.push({ severity: "error", code: "CONTENT_SKILLSET_INVALID", path, message: error.message });
    }
    validateSharedActionEffects(data, registries.summonNames, registries.specialNames, issues, path);
  });

  const enemySummary = validateEnemyContent(profile.enemyContent, issues, profile.id || "unknown");
  return {
    valid: !issues.some((issue) => issue.severity === "error"),
    skipped: false,
    profileId: profile.id || null,
    skillSetCount: skillSets.length,
    enemyCount: enemySummary.enemyCount,
    policyCount: enemySummary.policyCount,
    issues,
  };
}

function assertProfileContentContracts(profile) {
  const result = validateProfileContracts(profile);
  if (!result.valid) {
    const details = result.issues.map((issue) => `${issue.path}: ${issue.message}`).join("\n");
    throw new TypeError(`Invalid content contracts for profile \"${profile?.id || "unknown"}\":\n${details}`);
  }
  return result;
}

module.exports = {
  validateProfileContracts,
  assertProfileContentContracts,
  SHARED_ACTIONS,
};
