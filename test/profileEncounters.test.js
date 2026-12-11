"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { loadProfile } = require("../content/profiles");
const { createHeadlessUI } = require("../core/headlessUI");
const { createEventBus } = require("../core/eventBus");
const { createBasicAttackController } = require("../core/controllers");
const globalEnemies = require("../data/enemies");
const globalEncounters = require("../data/encounters");

for (const [profileId, encounterId] of [["lotc", "lotc_ashen_border"], ["fod", "fod_salvage_intercept"]]) {
  test(`${profileId}: profile owns isolated enemies, skills, policies and encounters`, () => {
    const profile = loadProfile(profileId);
    const content = profile.enemyContent;
    assert.ok(content.enemies && Object.keys(content.enemies).length >= 3);
    assert.ok(content.enemySkills && Object.keys(content.enemySkills).length >= 2);
    assert.ok(content.enemyPolicies && Object.keys(content.enemyPolicies).length >= 4);
    assert.ok(content.encounters[encounterId]);
    assert.equal(content.validateContent(), true);
    assert.equal(globalEnemies[Object.keys(content.enemies)[0]], undefined);
    assert.equal(globalEncounters[encounterId], undefined);
    assert.notEqual(loadProfile(profileId === "lotc" ? "fod" : "lotc").enemyContent, content);
  });

  test(`${profileId}: default encounter runs profile enemy skills, waves and reinforcements`, async () => {
    const profile = loadProfile(profileId);
    const events = createEventBus({ record: true });
    const ids = profile.characterIds.slice(0, 3);
    const battle = profile.createBattle({
      ui: createHeadlessUI(), output: { log() {} }, events,
      seed: 77, maxTurns: 300,
      partyFactory: () => ids.map((id) => profile.createActor(id, "ally")),
      partyOrder: ids, maxActive: 3,
      controllers: { player: createBasicAttackController() },
    });
    try {
      assert.equal(battle.state.encounter, undefined, "encounter runtime is initialized when the battle starts");
      const result = await battle.run();
      assert.ok(["VICTORY", "DEFEAT", "DRAW"].includes(result));
      const history = events.history;
      assert.equal(history.find((event) => event.type === "EncounterStarted")?.encounterId, encounterId);
      assert.ok(history.filter((event) => event.type === "EncounterWaveStarted").length >= 2);
      assert.ok(history.some((event) => event.type === "ReinforcementsQueued"));
      for (const type of ["EncounterStarted", "EncounterWaveStarted", "EncounterWaveCleared", "ReinforcementsQueued"]) {
        for (const event of history.filter((item) => item.type === type)) assert.ok(Number.isInteger(event.round) && event.round >= 1, `${type} should include its event round`);
      }
      const enemyIds = new Set(Object.keys(profile.enemyContent.enemies));
      const enemySkillEvents = history.filter((event) => event.type === "SkillUsed" && enemyIds.has(event.actorId));
      assert.ok(enemySkillEvents.length > 0, "profile enemy AI should use its declarative skills");
      if (profileId === "fod") {
        const wing = battle.state.actors.find((unit) => unit.id === "evalete-catalyst-wing");
        assert.ok(history.some((event) => event.type === "ActorSummoned" && event.actorId === "evalete-catalyst-wing"));
        assert.ok(wing?.alive && wing.passiveFlags.ownerTurns >= 2, "Evalete's passive summon should pulse across the multi-wave encounter");
      }
    } finally {
      battle.close();
    }
  });
}

test("profile encounter remains overridable by an explicit opponentFactory", async () => {
  const profile = loadProfile("fod");
  const { createTrainingOpponents } = require("../data/trainingOpponents");
  const battle = profile.createBattle({
    ui: createHeadlessUI(), output: { log() {} }, seed: 5,
    partyFactory: () => [profile.createActor(profile.characterIds[0], "ally")],
    partyOrder: [profile.characterIds[0]],
    opponentFactory: ({ side } = {}) => createTrainingOpponents({ side }).slice(0, 1),
    controllers: { player: createBasicAttackController(), enemy: createBasicAttackController() },
  });
  assert.equal(battle.state.encounter, undefined);
  await battle.run();
  assert.equal(battle.state.enemyParty.roster[0].id, "training-unit-alpha");
  battle.close();
});
