"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const profileRegistry = require("../content/profiles/index.js");
const { loadProfile } = profileRegistry;
const { validateProfileContracts, assertProfileContentContracts } = require("../content/contracts/index.js");
const { createProfileBattle } = require("../application/compositionRoot.js");

function skillSetWithStep(step, passive = {}) {
  return {
    characterId: "contract-test",
    passive,
    skills: [{
      key: "skill1",
      name: "Contract Test",
      cost: 0,
      cooldown: 0,
      targeting: "none",
      tags: [],
      message: "Contract test resolved.",
      effects: [{ type: "sharedAction", steps: [step] }],
    }],
  };
}

function profileWithSkillSet(skillSet, overrides = {}) {
  return {
    id: "contract-test",
    skillSets: [skillSet],
    contractHandlers: { passive: [], summon: [] },
    ...overrides,
  };
}

test("LOTC and FOD satisfy their declarative content contracts", () => {
  for (const id of ["lotc", "fod"]) {
    const result = validateProfileContracts(loadProfile(id));
    assert.equal(result.valid, true, JSON.stringify(result.issues, null, 2));
    assert.ok(result.skillSetCount > 0);
    assert.equal(result.enemyCount, 5);
    assert.equal(result.policyCount, 6);
  }
});

test("shared-action contracts reject unknown operations", () => {
  const result = validateProfileContracts(profileWithSkillSet(skillSetWithStep({ action: "teleportEverything" })));
  assert.equal(result.valid, false);
  assert.ok(result.issues.some((issue) => issue.code === "SHARED_ACTION_UNSUPPORTED"));
  assert.throws(() => assertProfileContentContracts(profileWithSkillSet(skillSetWithStep({ action: "teleportEverything" }))), /Unsupported shared-action operation/);
});

test("declarative skill contracts reject unsupported effect types", () => {
  const skillSet = skillSetWithStep({ action: "flag", id: "ready", value: true });
  skillSet.skills[0].effects = [{ type: "unregisteredEffect", value: 1 }];
  const result = validateProfileContracts(profileWithSkillSet(skillSet));
  assert.equal(result.valid, false);
  assert.ok(result.issues.some((issue) => issue.code === "CONTENT_SKILLSET_INVALID" && /unknown effect type/.test(issue.message)));
});

test("profile registration and application composition enforce content contracts", () => {
  const invalid = {
    id: "rejected-contract-profile",
    name: "Rejected",
    characterIds: [],
    listCharacters: () => [],
    createActor: () => ({}),
    createBattle: () => ({ created: true }),
    skillSets: [skillSetWithStep({ action: "teleportEverything" })],
    contractHandlers: { passive: [], summon: [] },
  };
  assert.throws(() => profileRegistry.registerProfile(invalid), /Invalid content contracts/);
  assert.equal(profileRegistry.getProfile(invalid.id), null);

  const lotc = loadProfile("lotc");
  const skillSets = structuredClone(lotc.skillSets);
  skillSets[0].definition.skills[0].effects[0].steps[0].action = "teleportEverything";
  assert.throws(() => createProfileBattle({ ...lotc, skillSets }, {}), /Invalid content contracts/);
});

test("legacy profiles using only built-in handlers can omit handler declarations", () => {
  const skillSet = skillSetWithStep({ action: "flag", id: "ready", value: true });
  const legacyProfile = { id: "legacy-contract-test", skillSets: [skillSet] };
  const result = validateProfileContracts(legacyProfile);
  assert.equal(result.valid, true, JSON.stringify(result.issues, null, 2));
});

test("shared-action summon contracts require a profile-declared handler", () => {
  const result = validateProfileContracts(profileWithSkillSet(skillSetWithStep({ action: "summon", handler: "missingSummon", turns: 2 })));
  assert.equal(result.valid, false);
  assert.ok(result.issues.some((issue) => issue.code === "SHARED_ACTION_SUMMON_HANDLER_UNKNOWN"));
});

test("profile-specific special steps require a declared rule hook", () => {
  const result = validateProfileContracts(profileWithSkillSet(skillSetWithStep({ action: "special", id: "unregisteredRule" })));
  assert.equal(result.valid, false);
  assert.ok(result.issues.some((issue) => issue.code === "SHARED_ACTION_SPECIAL_HANDLER_UNKNOWN"));
});

test("passive contracts reject handler names not declared by the profile", () => {
  const skillSet = skillSetWithStep({ action: "flag", id: "ready", value: true }, {
    events: { turnStart: [{ handler: "missingPassive" }] },
  });
  const result = validateProfileContracts(profileWithSkillSet(skillSet));
  assert.equal(result.valid, false);
  assert.ok(result.issues.some((issue) => issue.code === "CONTENT_SKILLSET_INVALID" && /unknown passive handler/i.test(issue.message)));
});

test("enemy policy contracts reject a mismatched policy ID and invalid fallback", () => {
  const lotc = loadProfile("lotc");
  const enemyContent = {
    ...lotc.enemyContent,
    enemyPolicies: {
      ...lotc.enemyContent.enemyPolicies,
      brokenPolicy: { id: "wrong-id", rules: [], fallback: { type: "teleport" } },
    },
  };
  const result = validateProfileContracts({ ...lotc, enemyContent });
  assert.equal(result.valid, false);
  assert.ok(result.issues.some((issue) => issue.code === "ENEMY_POLICY_ID_MISMATCH"));
  assert.ok(result.issues.some((issue) => issue.code === "ENEMY_POLICY_INVALID"));
});
