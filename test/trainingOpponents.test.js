'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createTrainingOpponents } = require('../data/trainingOpponents.js');
const { loadProfile, listProfiles } = require('../content/profiles/index.js');
const { runProfileBatch } = require('../simulator/profileBatch.js');
const { runBenchmarkSuite } = require('../simulator/benchmarkSuite.js');
const { analyzeCompositions } = require('../simulator/compositionAnalysis.js');

test('training opponents are fresh, side-aware actors on every call', () => {
  const first = createTrainingOpponents({ side: 'enemy' });
  const second = createTrainingOpponents({ side: 'enemy' });
  assert.equal(first.length, 2);
  assert.ok(first.every((actor) => actor.side === 'enemy'));
  first[0].hp = 1;
  assert.notEqual(second[0].hp, 1, 'actors must not be shared between battles');
});

// Regression: LOTC batches used to fail every battle with "No encounter given".
for (const { id } of listProfiles()) {
  test(`${id}: batch, benchmark and composition runs complete without an explicit opponentFactory`, async () => {
    const profile = loadProfile(id);
    const batch = await runProfileBatch(profile, { battles: 2, startSeed: 11, maxTurns: 300, policy: 'basic' });
    assert.equal(batch.summary.failed, 0, batch.failures[0]?.message);
    assert.equal(batch.summary.completed, 2);

    const bench = await runBenchmarkSuite(profile, { battles: 1, startSeed: 21, policy: 'basic' });
    assert.equal(bench.scenarios[0].metrics.failures, 0, bench.scenarios[0].failures[0]?.message);
    assert.equal(bench.scenarios[0].metrics.completed, 1);

    const comps = await analyzeCompositions(profile, { characterIds: profile.characterIds.slice(0, 4), teamSize: 3, battlesPerTeam: 1, startSeed: 31, policy: 'basic' });
    assert.ok(comps.ranking.length > 0);
    assert.ok(comps.ranking.every((team) => team.battles === undefined || team.battles > 0));
  });
}

test('lotc still honors an explicit opponentFactory and encounter options', async () => {
  const profile = loadProfile('lotc');
  const custom = ({ side = 'enemy' } = {}) => createTrainingOpponents({ side }).slice(0, 1);
  const battle = profile.createBattle({
    ui: require('../core/headlessUI').createHeadlessUI(), output: { log() {} }, seed: 5, maxTurns: 300,
    partyFactory: () => ['ren', 'rayza', 'molag'].map((id) => profile.createActor(id, 'ally')),
    partyOrder: ['ren', 'rayza', 'molag'], opponentFactory: custom,
    controllers: { player: require('../core/controllers').createBasicAttackController() },
  });
  const result = await battle.run();
  assert.ok(['VICTORY', 'DEFEAT', 'DRAW'].includes(result));
  assert.equal(battle.state.enemyParty.active.length + battle.state.enemyParty.reserve.length, 1);
  assert.throws(() => profile.createBattle({ encounter: 'does-not-exist' }), /Unknown encounter/);
});
