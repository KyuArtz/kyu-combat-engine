const test = require('node:test');
const assert = require('node:assert/strict');
const { combinations, analyzeCompositions } = require('../simulator/compositionAnalysis.js');
const { runProfileBatch } = require('../simulator/profileBatch.js');
const { loadProfile } = require('../content/profiles/index.js');

function samplingProfile(candidateCount) {
  const characterIds = Array.from({ length: candidateCount }, (_, index) => `candidate-${index}`);
  return {
    id: 'sampling-test',
    name: 'Sampling Test',
    characterIds,
    listCharacters: () => characterIds.map((id) => ({ id, name: id, roles: [], faction: 'test' })),
    createBattle: () => ({
      events: { history: [] },
      state: { actors: [], round: 1 },
      async run() { return 'VICTORY'; },
      close() {},
    }),
  };
}

test('combination generator returns deterministic unique teams', () => {
  assert.deepEqual(combinations(['a','b','c','d'], 2), [['a','b'],['a','c'],['a','d'],['b','c'],['b','d'],['c','d']]);
});

test('composition analysis compares team candidates with shared seeds and respects caps', async () => {
  const profile = loadProfile('fod');
  const report = await analyzeCompositions(profile, { characterIds: profile.characterIds.slice(0,4), teamSize: 3, battlesPerTeam: 1, startSeed: 99, policy: 'basic', maxCompositions: 2 });
  assert.equal(report.config.totalCombinations, 4);
  assert.equal(report.config.testedCompositions, 2);
  assert.equal(report.config.truncated, true);
  assert.equal(report.config.sampling, 'seeded-random');
  assert.equal(report.ranking.length, 2);
  assert.ok(report.ranking.every(team => team.completed === 1 && team.characterIds.length === 3));
  assert.ok(report.ranking.every(team => typeof team.averageDifficultyScore === "number"));
  assert.ok(report.ranking.every(team => team.difficultyDistribution?.samples === 1));
  assert.ok(report.ranking.every(team => typeof team.aiValidDecisionRate === "number"));
  assert.equal(report.ranking[0].rank, 1);
});

test('composition sampling is seeded, covers candidates and leaves exhaustive ordering unchanged', async () => {
  const profile = samplingProfile(10);
  const args = { characterIds: profile.characterIds, teamSize: 3, battlesPerTeam: 1, startSeed: 512, policy: 'basic', maxCompositions: 40 };
  const first = await analyzeCompositions(profile, args);
  const repeated = await analyzeCompositions(profile, args);
  const different = await analyzeCompositions(profile, { ...args, startSeed: 513 });
  const teams = (report) => report.ranking.map((row) => row.characterIds.join(','));

  assert.deepEqual(teams(first), teams(repeated));
  assert.notDeepEqual(teams(first), teams(different));
  assert.equal(first.config.totalCombinations, 120);
  assert.equal(first.config.testedCompositions, 40);
  assert.equal(first.config.truncated, true);
  assert.equal(first.config.sampling, 'seeded-random');
  for (const id of profile.characterIds) {
    assert.ok(first.ranking.some((row) => row.characterIds.includes(id)), `${id} should appear in the sampled teams`);
  }

  const exhaustiveProfile = samplingProfile(3);
  const exhaustive = await analyzeCompositions(exhaustiveProfile, {
    characterIds: exhaustiveProfile.characterIds, teamSize: 2, battlesPerTeam: 1, policy: 'basic', maxCompositions: 3,
  });
  assert.deepEqual(exhaustive.ranking.map((row) => row.characterIds), [
    ['candidate-0', 'candidate-1'],
    ['candidate-0', 'candidate-2'],
    ['candidate-1', 'candidate-2'],
  ]);
  assert.equal(exhaustive.config.sampling, 'exhaustive');
  assert.equal(exhaustive.config.truncated, false);
});

test('profile batch supports explicit composition sizes', async () => {
  const profile = loadProfile('fod');
  const team = profile.characterIds.slice(0,2);
  const report = await runProfileBatch(profile, { battles: 1, startSeed: 321, maxTurns: 300, policy: 'basic', partyIds: team });
  assert.deepEqual(report.config.partyIds, team);
  assert.equal(report.config.activeCount, 2);
  assert.equal(report.summary.completed, 1);
});

test('composition analysis validates candidates, team size and policy', async () => {
  const profile = loadProfile('fod');
  await assert.rejects(analyzeCompositions(profile, { characterIds: ['bad','also-bad','x'], teamSize: 3 }), /unique and belong/);
  await assert.rejects(analyzeCompositions(profile, { characterIds: profile.characterIds.slice(0,3), teamSize: 4 }), /Team size/);
  await assert.rejects(analyzeCompositions(profile, { characterIds: profile.characterIds.slice(0,3), policy: 'unknown' }), /policy/);
});


test("composition results retain role coverage and omit speculative pair signals", async () => {
  const profile = loadProfile("fod");
  const report = await analyzeCompositions(profile, { characterIds: profile.characterIds.slice(0, 3), teamSize: 2, battlesPerTeam: 1, startSeed: 805, policy: "basic", maxCompositions: 3 });
  const { analyzeRoleCoverage } = require("../simulator/roleCoverage.js");
  const roleCoverage = analyzeRoleCoverage(report.ranking, profile.listCharacters());
  assert.equal(roleCoverage.teamRoleCoverage.length, report.ranking.length);
  assert.ok(Array.isArray(roleCoverage.roleBuckets));
  assert.equal("pairSignals" in roleCoverage, false);
});
