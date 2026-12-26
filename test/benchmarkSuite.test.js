'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { runBenchmarkSuite, compareBenchmarkSuites, wilsonInterval } = require('../simulator/benchmarkSuite.js');
const { loadProfile } = require('../content/profiles/index.js');

test('benchmark suite runs a reproducible profile scenario and stores metrics/configuration', async () => {
  const profile = loadProfile('fod');
  const report = await runBenchmarkSuite(profile, { battles: 1, startSeed: 7200, policy: 'basic' });
  assert.equal(report.kind, 'combat-lab-benchmark');
  assert.equal(report.profile.id, 'fod');
  assert.equal(report.runConfig.battles, 1);
  assert.equal(report.scenarios[0].config.startSeed, 7200);
  assert.equal(report.scenarios[0].metrics.completed, 1);
  assert.ok(report.scenarios[0].metrics.winRate95CI);
  assert.equal(typeof report.scenarios[0].metrics.averageDifficultyScore, 'number');
  assert.ok(report.scenarios[0].metrics.difficultyDistribution);
  assert.ok(report.scenarios[0].metrics.ai);
  assert.ok(Array.isArray(report.scenarios[0].metrics.waves));
});

test('benchmark comparison flags shifts and low samples, compares character metrics', () => {
  const base = { kind: 'combat-lab-benchmark', generatedAt: 'old', scenarios: [{ scenario: { id: 'main', name: 'Main' }, metrics: { completed: 100, failures: 0, wins: 50, winRate: .5, winRate95CI: wilsonInterval(50,100), averageRounds: 20, allyDamagePerBattle: 1000, enemyDamagePerBattle: 900, allySurvivalRate: .6, allyRemainingHpRatio: .3, perCharacter: [{ actorId: 'a', name: 'A', damagePerAppearance: 300, survivalRate: .6, appearances: 100 }] } }] };
  const candidate = { kind: 'combat-lab-benchmark', generatedAt: 'new', scenarios: [{ scenario: { id: 'main', name: 'Main' }, metrics: { completed: 20, failures: 1, wins: 16, winRate: .8, winRate95CI: wilsonInterval(16,20), averageRounds: 15, allyDamagePerBattle: 1300, enemyDamagePerBattle: 1000, allySurvivalRate: .8, allyRemainingHpRatio: .4, perCharacter: [{ actorId: 'a', name: 'A', damagePerAppearance: 390, survivalRate: .8, appearances: 20 }] } }] };
  const result = compareBenchmarkSuites(base, candidate);
  const item = result.comparisons[0];
  assert.equal(item.status, 'CRITICAL');
  assert.ok(item.flags.some((flag) => flag.startsWith('LOW_SAMPLE_SIZE')));
  assert.ok(item.flags.some((flag) => flag.startsWith('WIN_RATE_SHIFT')));
  assert.equal(item.characterChanges[0].damageDelta, 90);
  assert.equal(result.summary.critical, 1);
});

test('benchmark suite validates scenario configuration and comparison inputs', async () => {
  await assert.rejects(runBenchmarkSuite(loadProfile('fod'), { scenarios: [] }), /non-empty array/);
  assert.throws(() => compareBenchmarkSuites({}, {}), /valid benchmark suite reports/);
});


test('benchmark comparison flags material encounter difficulty and AI diagnostic shifts', () => {
  const baseMetrics = { completed: 100, failures: 0, wins: 70, winRate: .7, averageRounds: 8, allyDamagePerBattle: 1000, enemyDamagePerBattle: 500, allySurvivalRate: .9, allyRemainingHpRatio: .8, averageDifficultyScore: 20, ai: { validDecisionRate: .98, noObservedEffectRate: .02 }, perCharacter: [] };
  const candidateMetrics = { ...baseMetrics, averageDifficultyScore: 35, ai: { validDecisionRate: .85, noObservedEffectRate: .2 } };
  const base = { kind: 'combat-lab-benchmark', scenarios: [{ scenario: { id: 'main' }, config: {}, metrics: baseMetrics }] };
  const candidate = { kind: 'combat-lab-benchmark', scenarios: [{ scenario: { id: 'main' }, config: {}, metrics: candidateMetrics }] };
  const item = compareBenchmarkSuites(base, candidate).comparisons[0];
  assert.equal(item.status, 'WARNING');
  assert.ok(item.flags.some((flag) => flag.startsWith('DIFFICULTY_SHIFT')));
  assert.ok(item.flags.some((flag) => flag.startsWith('AI_VALID_DECISION_SHIFT')));
  assert.ok(item.flags.some((flag) => flag.startsWith('AI_NO_OBSERVED_EFFECT_SHIFT')));
});

test('benchmark suite runs encounter-specific scenarios and records encounter IDs in the report', async () => {
  const profile = loadProfile('fod');
  const report = await runBenchmarkSuite(profile, {
    battles: 2, startSeed: 7300, maxTurns: 500, policy: 'ai-basic',
    scenarios: [
      { id: 'starter', name: 'Starter', encounterId: 'fod_salvage_intercept' },
      { id: 'veteran', name: 'Veteran', partyIds: profile.characterIds.slice(0, 3), encounterId: 'fod_relay_breach' },
      { id: 'default-encounter', name: 'Default encounter' },
    ],
  });
  const [starter, veteran, plain] = report.scenarios;
  assert.equal(starter.scenario.encounterId, 'fod_salvage_intercept');
  assert.equal(starter.config.encounterId, 'fod_salvage_intercept');
  assert.equal(veteran.scenario.encounterId, 'fod_relay_breach');
  assert.equal(veteran.config.encounterId, 'fod_relay_breach');
  assert.deepEqual(starter.metrics.waves.map((wave) => wave.waveId), ['relay-guard', 'salvage-sweep', 'phantom-overseer']);
  assert.deepEqual(veteran.metrics.waves.map((wave) => wave.waveId), ['breach-screen', 'breach-disruptors', 'breach-overseer'], 'the encounter was forwarded to the batch runner');
  assert.equal(veteran.metrics.completed, 2);
  assert.equal(veteran.metrics.failures, 0);
  assert.equal('encounterId' in plain.scenario, false, 'scenarios without an encounter keep the older report shape');
  assert.equal('encounterId' in plain.config, false);
});

test('benchmark suite validates encounter IDs against the active profile before running any battle', async () => {
  const lotc = loadProfile('lotc'), fod = loadProfile('fod');
  await assert.rejects(runBenchmarkSuite(lotc, { battles: 1, scenarios: [{ id: 'ok' }, { id: 'bad', encounterId: 'does_not_exist' }] }), /Scenario bad: Unknown encounter "does_not_exist"/);
  await assert.rejects(runBenchmarkSuite(lotc, { battles: 1, scenarios: [{ id: 'cross', encounterId: 'fod_relay_breach' }] }), /Scenario cross: Unknown encounter/);
  await assert.rejects(runBenchmarkSuite(fod, { battles: 1, scenarios: [{ id: 'cross', encounterId: 'lotc_ashen_siege' }] }), /Scenario cross: Unknown encounter/);
  await assert.rejects(runBenchmarkSuite(fod, { battles: 1, scenarios: [{ id: 'typed', encounterId: 42 }] }), /Scenario typed: encounterId must be a non-empty string/);
});

test('benchmark comparison detects encounter ID changes', () => {
  const metrics = { completed: 100, failures: 0, wins: 90, winRate: .9, averageRounds: 10, allyDamagePerBattle: 1000, enemyDamagePerBattle: 500, allySurvivalRate: .9, allyRemainingHpRatio: .8, perCharacter: [] };
  const report = (encounterId) => ({ kind: 'combat-lab-benchmark', scenarios: [{ scenario: { id: 'main', ...(encounterId ? { encounterId } : {}) }, config: { battles: 100, startSeed: 1, endSeed: 100, maxTurns: 500, policy: 'ai-basic', activeCount: 3, ...(encounterId ? { encounterId } : {}) }, metrics }] });
  const changed = compareBenchmarkSuites(report('encounter_a'), report('encounter_b')).comparisons[0];
  assert.equal(changed.status, 'WARNING');
  assert.deepEqual(changed.configDifferences, [{ key: 'encounterId', baseline: 'encounter_a', candidate: 'encounter_b' }]);
  assert.ok(changed.flags.some((flag) => flag.startsWith('CONFIGURATION_CHANGED') && flag.includes('encounterId')));
  const fromDefault = compareBenchmarkSuites(report(null), report('encounter_b')).comparisons[0];
  assert.deepEqual(fromDefault.configDifferences, [{ key: 'encounterId', baseline: null, candidate: 'encounter_b' }]);
  const unchanged = compareBenchmarkSuites(report('encounter_a'), report('encounter_a')).comparisons[0];
  assert.equal(unchanged.status, 'NORMAL');
  assert.deepEqual(unchanged.configDifferences, []);
  // The encounter is also picked up from the scenario record when a report's config block lacks it.
  const scenarioOnly = (encounterId) => { const base = report(encounterId); delete base.scenarios[0].config.encounterId; return base; };
  assert.deepEqual(compareBenchmarkSuites(scenarioOnly('encounter_a'), scenarioOnly('encounter_b')).comparisons[0].configDifferences, [{ key: 'encounterId', baseline: 'encounter_a', candidate: 'encounter_b' }]);
});

test('benchmark comparison stays compatible with older reports that have no encounterId', async () => {
  const fresh = await runBenchmarkSuite(loadProfile('lotc'), { battles: 1, startSeed: 7400, policy: 'basic' });
  const legacy = JSON.parse(JSON.stringify(fresh));
  for (const record of legacy.scenarios) { delete record.config.encounterId; delete record.scenario.encounterId; }
  const item = compareBenchmarkSuites(legacy, fresh).comparisons[0];
  assert.deepEqual(item.configDifferences, [], 'a missing encounterId and an unselected encounter compare as equal');
  assert.ok(!item.flags.some((flag) => flag.startsWith('CONFIGURATION_CHANGED')));
  const legacyVsLegacy = compareBenchmarkSuites(legacy, legacy).comparisons[0];
  assert.deepEqual(legacyVsLegacy.configDifferences, []);
  const explicit = await runBenchmarkSuite(loadProfile('lotc'), { battles: 1, startSeed: 7400, policy: 'basic', scenarios: [{ id: 'lotc-default', encounterId: 'lotc_ashen_border' }] });
  const flagged = compareBenchmarkSuites(legacy, explicit).comparisons[0];
  assert.deepEqual(flagged.configDifferences, [{ key: 'encounterId', baseline: null, candidate: 'lotc_ashen_border' }]);
});
