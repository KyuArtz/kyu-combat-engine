"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const profiles = require("../content/profiles/index.js");
const { validateContentProfile, validateSkillSet, validateAllProfiles } = require("../core/profileValidation");

const validStats = { HP: 100, MP: 20, ATK: 10, MPow: 9, DEF: 5, RES: 4, SPD: 6 };
function makeProfile(overrides = {}) {
  const roster = [{ id: "unit-a", name: "Unit A", stats: { ...validStats } }];
  const skillSets = [{ characterId: "unit-a", skills: [{ key: "skill1", name: "Strike", cost: 1, cooldown: 0, targeting: "enemy", effects: [{ type: "damage" }] }] }];
  return { id: "test", characterIds: ["unit-a"], listCharacters: () => roster, createActor: (id) => ({ id, stats: { ...validStats }, statuses: {}, capabilities: [] }), createBattle: () => ({}), skillSets, ...overrides };
}

test("all registered content profiles pass character, actor, skill and isolation checks", () => {
  const results = validateAllProfiles(profiles.listProfiles().map(({ id }) => profiles.loadProfile(id)));
  assert.equal(results.length, 2);
  assert.ok(results.every((result) => result.valid), JSON.stringify(results, null, 2));
  assert.equal(results.find((result) => result.profileId === "fod").characterCount, 20);
  assert.equal(results.find((result) => result.profileId === "lotc").characterCount, 14);
});

test("profile validation reports missing and invalid stats without throwing", () => {
  const profile = makeProfile();
  profile.listCharacters()[0].stats.HP = 0;
  profile.listCharacters()[0].stats.ATK = NaN;
  const result = validateContentProfile(profile);
  assert.equal(result.valid, false);
  assert.ok(result.issues.some((issue) => issue.path.endsWith("stats.HP")));
  assert.ok(result.issues.some((issue) => issue.path.endsWith("stats.ATK")));
});

test("profile validation catches declared-roster mismatches and duplicate character IDs", () => {
  const profile = makeProfile({ characterIds: ["unit-a", "ghost"], listCharacters: () => [
    { id: "unit-a", name: "Unit A", stats: { ...validStats } },
    { id: "unit-a", name: "Duplicate", stats: { ...validStats } },
  ] });
  const result = validateContentProfile(profile);
  assert.equal(result.valid, false);
  assert.ok(result.issues.some((issue) => issue.code === "CHARACTER_ID_DUPLICATE"));
  assert.ok(result.issues.some((issue) => issue.code === "PROFILE_ID_NOT_IN_ROSTER"));
});

test("skill-set validation rejects duplicate keys, invalid cooldowns and malformed effects", () => {
  const issues = [];
  validateSkillSet({ characterId: "unit-a", skills: [
    { key: "same", name: "A", cost: 1, cooldown: -1, targeting: "enemy", effects: [{ type: "hit" }] },
    { key: "same", name: "B", cost: 0, cooldown: 0, targeting: "bad-target", effects: [] },
  ] }, "unit-a", issues);
  assert.ok(issues.some((issue) => issue.code === "SKILL_KEY_DUPLICATE"));
  assert.ok(issues.some((issue) => issue.code === "SKILL_COOLDOWN_INVALID"));
  assert.ok(issues.some((issue) => issue.code === "SKILL_TARGETING_INVALID"));
  assert.ok(issues.some((issue) => issue.code === "SKILL_EFFECTS_EMPTY"));
});

test("profile isolation test detects factories returning shared mutable actor objects", () => {
  const shared = { id: "unit-a", stats: { ...validStats }, statuses: {}, capabilities: [] };
  const profile = makeProfile({ createActor: () => shared });
  const result = validateContentProfile(profile);
  assert.equal(result.valid, false);
  assert.ok(result.issues.some((issue) => issue.code === "PROFILE_ISOLATION_FAILED"));
});

test("profile validation safely handles invalid profile and broken actor factory", () => {
  assert.equal(validateContentProfile(null).valid, false);
  const profile = makeProfile({ createActor: () => { throw new Error("factory broken"); } });
  const result = validateContentProfile(profile);
  assert.ok(result.issues.some((issue) => issue.code === "ACTOR_FACTORY_THROW"));
});
