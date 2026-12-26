const test = require("node:test");
const assert = require("node:assert/strict");
const { createEnemy, createEnemyFromDefinition } = require("../characters/enemies.js");
const { createTestParty } = require("../testkit/testActors.js");
const { summarize } = require("../core/turnView");
const { makeActor } = require("../characters/actorFactory.js");

test("actors have no character-level mastery assignment", () => {
  const partyActor = createTestParty({ count: 1 })[0];
  const legacyInputActor = makeActor({
    id: "legacy-input", name: "Legacy Input", side: "ally", mastery: "LegacyMastery",
    stats: { HP: 10, MP: 0, ATK: 8, MPow: 4, DEF: 1, RES: 1, SPD: 1 },
  });
  const enemy = createEnemy("Training Drone", { HP: 100, MP: 10, ATK: 20, MPow: 5, DEF: 5, RES: 5, SPD: 5 });
  const definedEnemy = createEnemyFromDefinition({
    id: "plasma-drone", name: "Plasma Drone",
    mastery: "LegacyMastery", // Legacy content metadata is intentionally not copied to actors.
    stats: { HP: 100, MP: 10, ATK: 20, MPow: 5, DEF: 5, RES: 5, SPD: 5 },
  });

  for (const actor of [partyActor, legacyInputActor, enemy, definedEnemy]) {
    assert.equal(Object.hasOwn(actor, "mastery"), false);
    assert.equal(Object.hasOwn(summarize({ actors: [actor] }, actor), "mastery"), false);
  }
});
