"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { loadProfile } = require("../content/profiles/index.js");
const { createHeadlessUI } = require("../core/headlessUI");
const { createEventBus } = require("../core/eventBus");
const { createBasicAttackController } = require("../core/controllers");
const globalEncounters = require("../data/encounters/index.js");

// Composition is the identity of each veteran encounter; stat values are calibration and are checked structurally.
const VETERANS = [
  {
    profileId: "lotc", otherProfileId: "fod", encounterId: "lotc_ashen_siege", starterId: "lotc_ashen_border", name: "Ashen Siege Line", prefix: "lotc_",
    waves: [
      ["siege-vanguard", ["lotc_ashguard", "lotc_hound"]],
      ["siege-casters", ["lotc_hexer", "lotc_hound", "lotc_hound"]],
      ["siege-commander", ["lotc_ashguard", "lotc_hexer"]],
    ],
    bossEnemy: "lotc_ashguard",
    reinforcement: { id: "siege-last-hound", atLeast: 5, enemy: "lotc_hound" },
  },
  {
    profileId: "fod", otherProfileId: "lotc", encounterId: "fod_relay_breach", starterId: "fod_salvage_intercept", name: "Relay Breach Protocol", prefix: "fod_",
    waves: [
      ["breach-screen", ["fod_security_drone", "fod_scrap_hunter"]],
      ["breach-disruptors", ["fod_rogue_synth", "fod_scrap_hunter", "fod_scrap_hunter"]],
      ["breach-overseer", ["fod_security_drone", "fod_rogue_synth"]],
    ],
    bossEnemy: "fod_security_drone",
    reinforcement: { id: "breach-last-hunter", atLeast: 5, enemy: "fod_scrap_hunter" },
  },
];

const enemyIdOf = (entry) => (typeof entry === "string" ? entry : entry.enemy);

async function runVeteranBattle(spec, seed = 62000) {
  const profile = loadProfile(spec.profileId);
  const ids = profile.characterIds.slice(0, 3);
  const events = createEventBus({ record: true });
  const battle = profile.createBattle({
    ui: createHeadlessUI(), output: { log() {} }, events, seed, maxTurns: 500, encounter: spec.encounterId,
    partyFactory: () => ids.map((id) => profile.createActor(id, "ally")), partyOrder: ids, maxActive: 3,
    controllers: { player: createBasicAttackController() },
  });
  try {
    const result = await battle.run();
    return {
      result, history: [...events.history], runtime: structuredClone(battle.state.encounter),
      enemyActorIds: battle.state.actors.filter((actor) => actor.side === "enemy" && !actor.summon).map((actor) => actor.id),
    };
  } finally {
    battle.close();
  }
}

for (const spec of VETERANS) {
  const { profileId, otherProfileId, encounterId } = spec;

  test(`${profileId}: veteran encounter ${encounterId} is registered only in its own profile and validates`, () => {
    const content = loadProfile(profileId).enemyContent;
    const otherContent = loadProfile(otherProfileId).enemyContent;
    const definition = content.encounters[encounterId];
    assert.ok(definition, "veteran encounter exists in its profile");
    assert.equal(definition.name, spec.name);
    assert.deepEqual(Object.keys(content.encounters).sort(), [spec.starterId, encounterId].sort(), "the starter encounter is preserved next to the veteran one");
    assert.equal(content.validateEncounterData(definition), true);
    assert.equal(content.validateContent(), true);
    assert.equal(otherContent.encounters[encounterId], undefined, "the other profile does not own this encounter");
    assert.equal(globalEncounters[encounterId], undefined, "the global encounter registry stays empty of profile content");
  });

  test(`${profileId}: ${encounterId} has three waves and one five-defeat reinforcement group`, () => {
    const definition = loadProfile(profileId).enemyContent.encounters[encounterId];
    assert.deepEqual(definition.waves.map((wave) => [wave.id, wave.enemies.map(enemyIdOf)]), spec.waves);
    const bossEntry = definition.waves[2].enemies.find((entry) => typeof entry === "object" && entry.boss);
    assert.equal(enemyIdOf(bossEntry), spec.bossEnemy, "the final commander is marked as the boss");
    assert.equal(definition.reinforcements.length, 1);
    const [group] = definition.reinforcements;
    assert.equal(group.id, spec.reinforcement.id);
    assert.deepEqual(group.trigger, { type: "enemyDefeatedCount", atLeast: spec.reinforcement.atLeast });
    assert.deepEqual(group.enemies.map(enemyIdOf), [spec.reinforcement.enemy]);
  });

  test(`${profileId}: ${encounterId} applies its stat overrides to unique enemy actors without touching base enemies`, () => {
    const content = loadProfile(profileId).enemyContent;
    const baseSnapshot = structuredClone(Object.fromEntries(Object.entries(content.enemies).map(([id, enemy]) => [id, enemy.stats])));
    const definition = content.encounters[encounterId];
    const spawned = [];
    definition.waves.forEach((wave, index) => {
      const actors = content.createEncounterWaveEnemies(encounterId, index);
      assert.equal(actors.length, wave.enemies.length);
      wave.enemies.forEach((entry, position) => {
        for (const [stat, value] of Object.entries(entry.stats || {})) assert.equal(actors[position].stats[stat], value, `${wave.id} ${actors[position].id} ${stat} override`);
        assert.equal(Boolean(actors[position].boss), Boolean(entry.boss), `${wave.id} ${actors[position].id} boss flag`);
      });
      spawned.push(...actors);
    });
    const reinforcements = content.createEncounterReinforcements(encounterId, spec.reinforcement.id);
    definition.reinforcements[0].enemies.forEach((entry, position) => {
      for (const [stat, value] of Object.entries(entry.stats || {})) assert.equal(reinforcements[position].stats[stat], value);
    });
    spawned.push(...reinforcements);
    assert.equal(new Set(spawned.map((actor) => actor.id)).size, spawned.length, "no actor id repeats across waves or reinforcements");
    assert.ok(spawned.every((actor) => actor.side === "enemy" && actor.id.startsWith(spec.prefix)));
    assert.deepEqual(Object.fromEntries(Object.entries(content.enemies).map(([id, enemy]) => [id, enemy.stats])), baseSnapshot, "base enemy definitions are not mutated by overrides");
  });

  test(`${profileId}: ${encounterId} cannot be resolved by the other profile`, () => {
    const other = loadProfile(otherProfileId);
    assert.throws(() => other.enemyContent.createEncounterWaveEnemies(encounterId, 0), /Unknown encounter/);
    assert.throws(() => other.enemyContent.createEncounterReinforcements(encounterId, spec.reinforcement.id), /Unknown encounter/);
    assert.throws(() => other.createBattle({
      ui: createHeadlessUI(), output: { log() {} }, seed: 1, encounter: encounterId,
      partyFactory: () => [other.createActor(other.characterIds[0], "ally")], partyOrder: [other.characterIds[0]],
    }), /Unknown encounter/);
  });

  test(`${profileId}: ${encounterId} completes all three waves and queues and resolves its reinforcement`, async () => {
    const { result, history, runtime, enemyActorIds } = await runVeteranBattle(spec);
    assert.equal(result, "VICTORY");
    assert.equal(history.find((event) => event.type === "EncounterStarted")?.encounterId, encounterId);
    const waveIds = spec.waves.map(([id]) => id);
    assert.deepEqual(history.filter((event) => event.type === "EncounterWaveStarted").map((event) => event.waveId), waveIds);
    assert.deepEqual(history.filter((event) => event.type === "EncounterWaveCleared").map((event) => event.waveId), waveIds);
    const completed = history.filter((event) => event.type === "EncounterCompleted");
    assert.equal(completed.length, 1);
    assert.equal(completed[0].result, "VICTORY");
    assert.equal(runtime.waveIndex, 2, "the encounter ended on its third wave");

    const queued = history.filter((event) => event.type === "ReinforcementsQueued");
    assert.equal(queued.length, 1, "the reinforcement group triggers exactly once");
    assert.equal(queued[0].reinforcementId, spec.reinforcement.id);
    assert.equal(queued[0].count, 1);
    assert.deepEqual(runtime.triggeredReinforcements, [spec.reinforcement.id]);
    const enemyDefeatsBeforeQueue = history.filter((event) => event.type === "ActorDied" && event.side === "enemy" && event.seq < queued[0].seq).length;
    assert.ok(enemyDefeatsBeforeQueue >= spec.reinforcement.atLeast, `queued after ${enemyDefeatsBeforeQueue} enemy defeats`);

    const reinforcementActorId = history.find((event) => event.type === "ReserveDeployed" && event.seq > queued[0].seq)?.incomingId;
    assert.ok(reinforcementActorId?.startsWith(spec.reinforcement.enemy), "the queued reinforcement is deployed from the enemy reserve");
    assert.ok(history.some((event) => event.type === "ActorDied" && event.actorId === reinforcementActorId), "the reinforcement is resolved by being defeated");

    assert.ok(enemyActorIds.length > 0 && enemyActorIds.every((id) => id.startsWith(spec.prefix)), "only this profile's enemies appear in the battle");
  });
}
