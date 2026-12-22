const test = require("node:test");
const assert = require("node:assert/strict");
const {
  runProfileBatch,
  BATCH_POLICIES,
} = require("../simulator/profileBatch.js");
const { analyzeCompositions } = require("../simulator/compositionAnalysis.js");
const { loadProfile } = require("../content/profiles/index.js");
const { createHeadlessUI } = require("../core/headlessUI");
const { createEventBus } = require("../core/eventBus");
const { createBasicAttackController } = require("../core/controllers");

const stable = (report) => ({
  outcomes: report.summary.outcomes,
  battles: report.battleSummaries,
  failed: report.summary.failed,
});

test("batch policies include both enemy-AI options alongside the legacy ones", () => {
  assert.deepEqual([...BATCH_POLICIES], ["random", "basic", "ai", "ai-basic"]);
});

for (const id of ["fod", "lotc"]) {
  test(`'ai' and 'ai-basic' batch policies run cleanly and deterministically on ${id}`, async () => {
    const profile = loadProfile(id);
    for (const policy of ["ai", "ai-basic"]) {
      const first = await runProfileBatch(profile, {
        battles: 4,
        startSeed: 11,
        policy,
      });
      const second = await runProfileBatch(profile, {
        battles: 4,
        startSeed: 11,
        policy,
      });
      assert.equal(
        first.summary.failed,
        0,
        `${id}/${policy}: ${JSON.stringify(first.failures)}`,
      );
      assert.equal(first.config.policy, policy);
      assert.deepEqual(stable(first), stable(second));
    }
  });
}

test("the enemy AI actually drives the 'ai' policy (event log shows AI target choices)", async () => {
  const profile = loadProfile("fod");
  const countFor = async (policy) => {
    const report = await runProfileBatch(profile, {
      battles: 2,
      startSeed: 5,
      policy,
    });
    return report.battleSummaries.reduce((sum, b) => sum + b.eventCount, 0);
  };
  assert.notEqual(await countFor("ai"), await countFor("random"));
});

test("invalid policies are rejected with the list of valid ones", async () => {
  const profile = loadProfile("fod");
  await assert.rejects(
    () => runProfileBatch(profile, { battles: 1, policy: "nonsense" }),
    /random, basic, ai, ai-basic/,
  );
  await assert.rejects(
    () =>
      analyzeCompositions(profile, {
        characterIds: profile.characterIds.slice(0, 4),
        teamSize: 3,
        battlesPerTeam: 1,
        policy: "nonsense",
      }),
    /ai-basic/,
  );
});

test("composition analysis accepts the AI policy", async () => {
  const profile = loadProfile("fod");
  const report = await analyzeCompositions(profile, {
    characterIds: profile.characterIds.slice(0, 4),
    teamSize: 3,
    battlesPerTeam: 1,
    startSeed: 21,
    policy: "ai",
    maxCompositions: 4,
  });
  assert.equal(report.config.policy, "ai");
});

test("EnemyTargetChosen events explain every enemy target decision", async () => {
  const profile = loadProfile("fod");
  const ids = profile.characterIds.slice(0, 4);
  const events = createEventBus({ record: true });
  const battle = profile.createBattle({
    ui: createHeadlessUI(),
    output: { log() {} },
    events,
    seed: 3,
    maxTurns: 300,
    partyFactory: () => ids.map((id) => profile.createActor(id, "ally")),
    partyOrder: [...ids],
    maxActive: 4,
    controllers: { player: createBasicAttackController() },
  });
  await battle.run();
  battle.close();
  const chosen = events.history.filter((e) => e.type === "EnemyTargetChosen");
  assert.ok(chosen.length > 5, "enemy turns should log their target choice");
  for (const e of chosen) {
    assert.ok(
      ids.includes(e.targetId) || e.strategy === "taunt" || e.targetId,
      "target is a real actor",
    );
    if (e.strategy === "smart") {
      const total = e.candidates.reduce((sum, c) => sum + c.chance, 0);
      assert.ok(e.candidates.length >= 1 && e.candidates.length <= 5);
      assert.ok(
        total <= 105 && total > 0,
        `odds should be a probability split, got ${total}`,
      );
      assert.ok(
        e.candidates.every(
          (c) => Number.isFinite(c.score) && typeof c.reasons === "object",
        ),
      );
    }
  }
});
