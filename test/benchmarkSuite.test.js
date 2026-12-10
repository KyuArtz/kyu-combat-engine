'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { runBenchmarkSuite, compareBenchmarkSuites, wilsonInterval } = require('../simulator/benchmarkSuite');
const { loadProfile } = require('../content/profiles');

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
