'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ENCOUNTERS, runEncounterBenchmarks, main, DEFAULTS } = require('../simulator/encounterBenchmark.js');
const { compareBenchmarkSuites } = require('../simulator/benchmarkSuite.js');
const { loadProfile } = require('../content/profiles/index.js');

const withoutTimestamp = (report) => ({ ...report, generatedAt: null });

test('encounter benchmark covers the starter and veteran encounter of each profile', () => {
  assert.deepEqual(ENCOUNTERS.map(({ profileId, tier, encounterId }) => [profileId, tier, encounterId]), [
    ['lotc', 'starter', 'lotc_ashen_border'], ['lotc', 'veteran', 'lotc_ashen_siege'],
    ['fod', 'starter', 'fod_salvage_intercept'], ['fod', 'veteran', 'fod_relay_breach'],
  ]);
  assert.equal(new Set(ENCOUNTERS.map((entry) => entry.scenarioId)).size, ENCOUNTERS.length);
  for (const entry of ENCOUNTERS) assert.ok(Object.hasOwn(loadProfile(entry.profileId).enemyContent.encounters, entry.encounterId), `${entry.encounterId} belongs to ${entry.profileId}`);
  assert.ok(Object.isFrozen(ENCOUNTERS));
  assert.deepEqual({ battles: DEFAULTS.battles, startSeed: DEFAULTS.startSeed, maxTurns: DEFAULTS.maxTurns, policy: DEFAULTS.policy, output: DEFAULTS.output }, { battles: 100, startSeed: 62000, maxTurns: 500, policy: 'ai-basic', output: 'benchmark-encounters.json' });
});

test('encounter benchmark report holds every scenario, its configuration and its metrics at the current engine version', async () => {
  const report = await runEncounterBenchmarks({ battles: 2 });
  assert.equal(report.labVersion, require('../package.json').version);
  assert.equal(report.kind, 'combat-lab-benchmark');
  assert.deepEqual(report.runConfig, { battles: 2, startSeed: 62000, endSeed: 62001, maxTurns: 500, policy: 'ai-basic', party: 'first three playable characters of each profile' });
  assert.deepEqual(report.profiles.map((profile) => profile.id), ['lotc', 'fod']);
  assert.deepEqual(report.scenarios.map((record) => record.scenario.id), ENCOUNTERS.map((entry) => entry.scenarioId));
  report.scenarios.forEach((record, index) => {
    const entry = ENCOUNTERS[index], profile = loadProfile(entry.profileId);
    assert.equal(record.profile.id, entry.profileId);
    assert.equal(record.tier, entry.tier);
    assert.equal(record.scenario.encounterId, entry.encounterId);
    assert.deepEqual(record.config, { battles: 2, startSeed: 62000, endSeed: 62001, maxTurns: 500, policy: 'ai-basic', activeCount: 3, partyIds: profile.characterIds.slice(0, 3), encounterId: entry.encounterId });
    assert.equal(record.metrics.completed, 2);
    assert.equal(record.metrics.failures, 0);
    assert.equal(typeof record.metrics.averageDifficultyScore, 'number');
    assert.ok(record.metrics.ai && record.metrics.reinforcements && record.metrics.waves.length >= 2);
  });
  assert.deepEqual(report.scenarios.find((record) => record.scenario.id === 'lotc-veteran').metrics.waves.map((wave) => wave.waveId), ['siege-vanguard', 'siege-casters', 'siege-commander']);
  assert.deepEqual(report.scenarios.find((record) => record.scenario.id === 'fod-veteran').metrics.waves.map((wave) => wave.waveId), ['breach-screen', 'breach-disruptors', 'breach-overseer']);
  assert.deepEqual(report.summary, { scenarios: 4, battlesRequested: 8, battlesCompleted: 8, failures: 0 });
  assert.deepEqual(report.veteranVsStarter.map((item) => item.profileId), ['lotc', 'fod']);
  assert.ok(report.veteranVsStarter.every((item) => Number.isFinite(item.deltas.averageDifficultyScore)), 'tier comparisons should report valid metrics without assuming the default multi-wave test is easier than the veteran encounter');
  assert.equal(compareBenchmarkSuites(report, report).summary.scenariosCompared, 4, 'reports stay usable with the existing benchmark comparison');
});

test('encounter benchmark is deterministic for a seed range', async () => {
  const first = await runEncounterBenchmarks({ battles: 2, startSeed: 62100 });
  const second = await runEncounterBenchmarks({ battles: 2, startSeed: 62100 });
  assert.deepEqual(withoutTimestamp(second), withoutTimestamp(first));
  assert.equal(first.runConfig.endSeed, 62101);
});

test('encounter benchmark validates its encounter list and rejects cross-profile encounters', async () => {
  await assert.rejects(runEncounterBenchmarks({ battles: 1, encounters: [] }), /non-empty array/);
  await assert.rejects(runEncounterBenchmarks({ battles: 1, encounters: [ENCOUNTERS[0], ENCOUNTERS[0]] }), /Duplicate encounter benchmark scenarioId/);
  await assert.rejects(runEncounterBenchmarks({ battles: 1, encounters: [{ scenarioId: 'x', profileId: 'lotc', tier: 'veteran', encounterId: 'fod_relay_breach' }] }), /Unknown encounter/);
  await assert.rejects(runEncounterBenchmarks({ battles: 0 }), /battles/);
});

test('encounter benchmark command writes a JSON report and rejects bad arguments', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kyu-encounter-benchmark-'));
  const output = path.join(dir, 'report.json');
  const writes = [];
  const originalWrite = process.stdout.write;
  process.stdout.write = (chunk) => { writes.push(String(chunk)); return true; };
  try {
    await main(['2', '62000', output]);
  } finally {
    process.stdout.write = originalWrite;
  }
  try {
    const saved = JSON.parse(fs.readFileSync(output, 'utf8'));
    assert.equal(saved.labVersion, require('../package.json').version);
    assert.equal(saved.scenarios.length, 4);
    assert.equal(saved.runConfig.battles, 2);
    assert.match(writes.join(''), /lotc-veteran\s+lotc_ashen_siege/);
    await assert.rejects(main(['1', '2', 'a.json', 'extra']), /Usage: npm run benchmark:encounters/);
    await assert.rejects(main(['abc', '62000', path.join(dir, 'never.json')]), /battles/);
    assert.equal(fs.existsSync(path.join(dir, 'never.json')), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('package scripts expose the encounter benchmark and track the current release version', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  assert.equal(pkg.version, '0.1.13');
  assert.equal(pkg.scripts['benchmark:encounters'], 'node tooling/simulator/encounterBenchmark.js');
});
