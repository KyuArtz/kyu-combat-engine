"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadProfile } = require("../content/profiles/index.js");

const BOSS_CASES = [
  { profileId: "lotc", encounter: "lotc_ashen_border", bossEnemy: "lotc_ashen_champion" },
  { profileId: "fod", encounter: "fod_salvage_intercept", bossEnemy: "fod_veteran_enforcer" },
];

for (const spec of BOSS_CASES) {
  test(`${spec.profileId}: final-wave boss has an AI-driven AOE ultimate`, () => {
    const profile = loadProfile(spec.profileId);
    const content = profile.enemyContent;
    const definition = content.enemies[spec.bossEnemy];
    const ultimate = content.enemySkills[definition.skillSet].skills.find((skill) => skill.isUltimate);
    assert.ok(ultimate, "boss skill set defines an ultimate");
    assert.equal(ultimate.key, "ultimate");
    assert.equal(ultimate.category, "Ultimate");
    assert.equal(ultimate.targeting, "none");
    assert.ok(ultimate.description.trim());
    const action = ultimate.effects.find((effect) => effect.type === "sharedAction");
    assert.ok(action?.steps.some((step) => step.action === "damage" && step.target === "allEnemies"),
      "ultimate damages all opposing combatants");
    const policy = content.enemyPolicies[definition.aiPolicy];
    assert.ok(policy.rules.some((rule) =>
      rule.when.some((condition) => condition.type === "boss") &&
      rule.when.some((condition) => condition.type === "skillReady" && condition.key === "ultimate") &&
      rule.action.type === "skill" && rule.action.key === "ultimate"),
    "the enemy AI only selects the ultimate when the actor is a boss and the skill is ready");

    const waves = content.encounters[spec.encounter].waves;
    const bossEntry = waves.at(-1).enemies.find((entry) => entry.enemy === spec.bossEnemy);
    assert.equal(bossEntry?.boss, true);
    const spawned = content.createEncounterWaveEnemies(spec.encounter, waves.length - 1);
    const bossActor = spawned.find((actor) => actor.skillSet === definition.skillSet && actor.boss);
    assert.ok(bossActor, "the encounter factory preserves the boss designation");
    const earlierCopies = content.createEncounterWaveEnemies(spec.encounter, 0)
      .filter((actor) => actor.skillSet === definition.skillSet);
    assert.ok(earlierCopies.every((actor) => !actor.boss),
      "ordinary copies of the boss archetype do not receive boss-only AI behavior");
  });
}
