"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const stats = require("../domain/stats/statDefinitions.js");
const damage = require("../domain/stats/damageIdentities.js");

test("domain owns canonical baseline and enemy stat vocabularies", () => {
  assert.deepEqual(stats.CORE_STAT_KEYS, ["HP", "MP", "ATK", "MPow", "DEF", "RES", "SPD"]);
  assert.equal(stats.ENEMY_STAT_KEY_SET.has("CritRate"), true);
  assert.equal(stats.ENEMY_STAT_KEY_SET.has("masteryBonus"), false);
});

test("domain describes Physical separately from known mastery damage identities", () => {
  assert.equal(damage.PHYSICAL_DAMAGE_IDENTITY, "Physical");
  assert.equal(damage.isKnownDamageIdentity("Physical"), true);
  assert.equal(damage.isKnownDamageIdentity("Flame"), true);
  assert.equal(damage.isKnownDamageIdentity("CustomProfileType"), false);
});
