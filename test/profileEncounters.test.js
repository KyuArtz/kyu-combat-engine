"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { loadProfile } = require("../content/profiles/index.js");
const { createHeadlessUI } = require("../core/headlessUI");
const { createEventBus } = require("../core/eventBus");
const { createBasicAttackController } = require("../core/controllers");
const globalEnemies = require("../data/enemies/index.js");
const globalEncounters = require("../data/encounters/index.js");

const DEFAULT_ENCOUNTERS = [
  ["lotc", "lotc_ashen_border"],
  ["fod", "fod_salvage_intercept"],
];

for (const [profileId, encounterId] of DEFAULT_ENCOUNTERS) {
  test(`${profileId}: default enemies have defined roles, MP, one skill and a passive`, () => {
    const content = loadProfile(profileId).enemyContent;
    for (const [enemyId, enemy] of Object.entries(content.enemies)) {
      assert.ok(enemy.roles?.length, `${enemyId} should declare its role`);
      assert.ok(enemy.stats.MP > 0, `${enemyId} should have MP`);
      assert.ok(enemy.passive?.name && enemy.passive?.description, `${enemyId} should define a passive`);
      const skills = content.enemySkills[enemy.skillSet]?.skills || [];
      assert.equal(skills.filter((skill) => !skill.isUltimate).length, 1, `${enemyId} should retain one standard active skill`);
      assert.ok(skills.filter((skill) => skill.isUltimate).length <= 1, `${enemyId} should have at most one boss ultimate`);
    }

    const waves = content.encounters[encounterId].waves;
    assert.deepEqual(waves.map((wave) => wave.enemies.length), [5, 4, 3]);
    for (const wave of waves) {
      const roleSet = new Set(wave.enemies.flatMap((entry) => content.enemies[entry.enemy].roles));
      assert.ok(roleSet.has("vanguard"), `${wave.id} should include a frontline unit`);
      assert.ok(roleSet.has("mage") || roleSet.has("assassin"), `${wave.id} should include a damage or disruption role`);
      for (const entry of wave.enemies) {
        const enemy = content.enemies[entry.enemy];
        const skills = content.enemySkills[enemy.skillSet]?.skills || [];
        assert.ok(skills.length, `${entry.enemy} should have at least one usable skill`);
        const mp = entry.stats?.MP ?? enemy.stats.MP;
        for (const skill of skills) assert.ok(mp >= skill.cost, `${entry.enemy} should have enough MP for ${skill.name}`);
      }
    }
    const finalBoss = waves[2].enemies.find((entry) =>
      content.enemies[entry.enemy].roles.includes("duelist"));
    assert.ok(finalBoss, "the final wave should include the profile's elite duelist");
    assert.equal(finalBoss.boss, true, "the final duelist is explicitly marked as a boss");
    assert.ok(finalBoss.stats?.HP > content.enemies[finalBoss.enemy].stats.HP,
      "the final duelist should use encounter-specific boss durability");
    const healer = Object.values(content.enemies).find((enemy) => enemy.roles.includes("healer"));
    assert.ok(healer, "the enemy roster should include a healer");
    const healerSkill = content.enemySkills[healer.skillSet].skills[0];
    assert.ok(healerSkill.effects.some((effect) => effect.type === "healAllies"));
    assert.ok(healerSkill.effects.some((effect) => effect.type === "cleanseAllies"));
    const rival = Object.values(content.enemies).find((enemy) => enemy.roles.includes("duelist"));
    assert.ok(rival, "the enemy roster should include a rival-style duelist");
    const rivalSkill = content.enemySkills[rival.skillSet].skills[0];
    assert.ok(rivalSkill.effects.some((effect) =>
      effect.type === "masteryHit" && effect.critRateBonus > 0));
    assert.ok(rival.passive.critRateVsStatuses?.length);
  });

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

  test(`${profileId}: default encounter runs profile enemy skills across all three waves`, async () => {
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
      assert.equal(battle.state.enemyParty.maxActive, 5);
      const result = await battle.run();
      assert.ok(["VICTORY", "DEFEAT", "DRAW"].includes(result));
      const history = events.history;
      assert.equal(history.find((event) => event.type === "EncounterStarted")?.encounterId, encounterId);
      assert.equal(history.filter((event) => event.type === "EncounterWaveStarted").length, 3);
      for (const type of ["EncounterStarted", "EncounterWaveStarted", "EncounterWaveCleared"]) {
        for (const event of history.filter((item) => item.type === type)) assert.ok(Number.isInteger(event.round) && event.round >= 1, `${type} should include its event round`);
      }
      const enemyIds = new Set(Object.keys(profile.enemyContent.enemies));
      const enemySkillEvents = history.filter((event) => event.type === "SkillUsed" &&
        [...enemyIds].some((id) => event.actorId === id || event.actorId.startsWith(`${id}-`)));
      assert.ok(enemySkillEvents.length > 0, "profile enemy AI should use its declarative skills");
      const bossIds = new Set(profile.enemyContent.encounters[encounterId].waves[2].enemies
        .filter((entry) => typeof entry === "object" && entry.boss)
        .map((entry) => `${entry.enemy}-${entry.instanceId}`));
      const bossUltimateEvents = history.filter((event) =>
        event.type === "SkillUsed" && event.skillKey === "ultimate" && bossIds.has(event.actorId));
      assert.ok(bossUltimateEvents.length > 0, "the final-wave boss should use its ultimate in battle");
      if (profileId === "fod") {
        assert.ok(history.some((event) => event.type === "ActorSummoned" && event.actorId === "evalete-catalyst-wing"));
        const playerIds = new Set(ids);
        const pulseShields = history.filter((event) => event.type === "ShieldGained" && playerIds.has(event.targetId));
        assert.ok(pulseShields.length >= ids.length * 2, "Evalete's passive summon should pulse across the multi-wave encounter");
      }
    } finally {
      battle.close();
    }
  });
}

test("profile encounter remains overridable by an explicit opponentFactory", async () => {
  const profile = loadProfile("fod");
  const { createTrainingOpponents } = require("../data/trainingOpponents.js");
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
