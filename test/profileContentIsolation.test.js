"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const legacySkillData = require("../characters/skillData/index.js");
const legacyRoster = require("../characters/roster.js");
const { loadProfile } = require("../content/profiles/index.js");

test("loading built-in profiles does not mutate process-wide legacy skill or faction registries", () => {
  assert.deepEqual(Object.keys(legacySkillData), []);
  assert.deepEqual(legacyRoster.PLAYABLE_FACTIONS, []);

  const lotc = loadProfile("lotc");
  const fod = loadProfile("fod");
  assert.equal(lotc.skillSets.length, 14);
  assert.equal(fod.skillSets.length, 20);
  assert.equal(Object.keys(lotc.source.charactersInfo).length > 0, true);

  // Profile imports and validation must not register content as a side effect.
  assert.deepEqual(Object.keys(legacySkillData), []);
  assert.deepEqual(legacyRoster.PLAYABLE_FACTIONS, []);
});

test("LOTC and FOD application compositions inject their own playable rosters and skills", () => {
  const lotc = loadProfile("lotc").createBattle();
  const fod = loadProfile("fod").createBattle();

  const lotcContent = lotc.ports.content;
  const fodContent = fod.ports.content;
  assert.equal(lotcContent.createPlayableRoster({ side: "ally" }).length, 14);
  assert.equal(fodContent.createPlayableRoster({ side: "ally" }).length, 20);
  assert.ok(lotcContent.playableFactions.length > 0);
  assert.ok(fodContent.playableFactions.length > 0);
  assert.equal(typeof lotcContent.createSkills, "function");
  assert.equal(typeof fodContent.createSkills, "function");

  assert.deepEqual(Object.keys(legacySkillData), []);
  assert.deepEqual(legacyRoster.PLAYABLE_FACTIONS, []);
});
