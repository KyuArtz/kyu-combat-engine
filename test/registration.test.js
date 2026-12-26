const test = require("node:test");
const assert = require("node:assert/strict");
const enemies = require("../data/enemies/index.js");
const encounters = require("../data/encounters/index.js");
const enemyAI = require("../data/enemyAI/index.js");
const { registerFaction, PLAYABLE_FACTIONS, getFactionLabel, createPlayableRoster } = require("../characters/roster.js");
const { FACTIONS, resolveAffinityProfile } = require("../systems/factionAffinities");
const { playHeadless } = require("../testkit/headless.js");
const { createTestParty, BASE_STATS } = require("../testkit/testActors.js");

test("registered enemies and a one-enemy encounter run end to end", async () => {
  enemies.register("test-dummy", {
    id: "test-dummy",
    name: "Test Dummy",
    stats: { ...BASE_STATS, masteryBonus: {}, masteryResistance: {} },
  });
  encounters.register("dummyFight", { id: "dummyFight", name: "Dummy Fight", enemies: ["test-dummy"] });
  assert.deepEqual(Object.keys(encounters), ["dummyFight"]); // register/unregister stay hidden

  const { result, state } = await playHeadless({
    partyFactory: ({ side }) => createTestParty({ side, count: 2 }),
    encounter: "dummyFight",
    seed: 5,
  });
  assert.ok(["VICTORY", "DEFEAT"].includes(result));
  assert.equal(state.enemyParty.roster.length, 1);
});

test("duplicate and malformed registrations are rejected", () => {
  assert.throws(() => enemies.register("test-dummy", { id: "x" }), /already registered/);
  assert.throws(() => enemies.register("", {}), /non-empty string/);
  assert.throws(() => enemies.register("register", {}), /reserved/);
  assert.throws(() => enemies.register("bad", null), /definition object/);
  assert.ok(enemyAI.basicOnly); // built-in fallback policy is pre-registered
});

test("registering a faction updates the roster, labels and affinity ids", () => {
  registerFaction({ id: "testers", label: "Test Guild", factory: ({ side }) => createTestParty({ side, count: 3 }) });
  assert.equal(PLAYABLE_FACTIONS.length, 1);
  assert.equal(getFactionLabel("testers"), "Test Guild");
  assert.ok(FACTIONS.includes("testers"));
  assert.equal(createPlayableRoster().length, 3);
  assert.deepEqual(resolveAffinityProfile("testers"), {});
  assert.throws(() => registerFaction({ id: "testers", label: "Dup", factory() {} }), /already registered/);
  assert.throws(() => registerFaction({ id: "nofactory", label: "X" }), /factory/);
});
