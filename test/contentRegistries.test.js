const test = require("node:test");
const assert = require("node:assert/strict");
const { createBattle } = require("../core/battle");
const { PLAYABLE_FACTIONS, createPlayableRoster } = require("../characters/roster.js");
const enemies = require("../data/enemies/index.js");
const encounters = require("../data/encounters/index.js");
const characterSkills = require("../characters/skillData/index.js");
const enemySkills = require("../data/enemySkills/index.js");

test("the project starts with no characters, enemies, encounters or skills", () => {
  assert.equal(PLAYABLE_FACTIONS.length, 0);
  assert.deepEqual(createPlayableRoster(), []);
  for (const registry of [enemies, encounters, characterSkills, enemySkills]) {
    assert.deepEqual(Object.keys(registry), []);
  }
});

test("a battle needs an encounter or an opponentFactory", () => {
  assert.throws(() => createBattle({ output: { log() {} } }), /No encounter given/);
  assert.throws(() => createBattle({ output: { log() {} }, encounter: "nope" }), /Unknown encounter "nope"/);
});

test("the placeholder passive has no stat effects and runs in a battle", async () => {
  const { createTestParty } = require("../testkit/testActors.js");
  const { playHeadless } = require("../testkit/headless.js");
  const passive = require("../data/placeholderPassive.js");
  const withPassive = ({ side }) => createTestParty({ side, count: 3 }).map((actor) => ({ ...actor, passive: structuredClone(passive) }));
  const { result } = await playHeadless({ partyFactory: withPassive, opponentFactory: withPassive, seed: 3, maxActive: 3 });
  assert.ok(["VICTORY", "DEFEAT"].includes(result));
  assert.deepEqual(passive.statMods, []);
});
