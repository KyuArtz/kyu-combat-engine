'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { loadProfile } = require('../../application/profiles/index.js');
const { runBenchmarkSuite } = require('./benchmarkSuite.js');

const SCHEMA_VERSION = 'combat-lab-encounter-benchmark-1';
const { version: LAB_VERSION } = require('../../package.json');
const DEFAULTS = Object.freeze({ battles: 100, startSeed: 62000, maxTurns: 500, policy: 'ai-basic', output: 'benchmark-encounters.json' });

// Each profile is benchmarked on its starter (default) encounter and its optional veteran encounter.
// Encounter IDs are always explicit so a saved report records exactly which encounter produced its numbers.
const ENCOUNTERS = Object.freeze([
  Object.freeze({ scenarioId: 'lotc-starter', profileId: 'lotc', tier: 'starter', name: 'LOTC starter: Ashen Border Skirmish', encounterId: 'lotc_ashen_border' }),
  Object.freeze({ scenarioId: 'lotc-veteran', profileId: 'lotc', tier: 'veteran', name: 'LOTC veteran: Ashen Siege Line', encounterId: 'lotc_ashen_siege' }),
  Object.freeze({ scenarioId: 'fod-starter', profileId: 'fod', tier: 'starter', name: 'FOD starter: Salvage Yard Intercept', encounterId: 'fod_salvage_intercept' }),
  Object.freeze({ scenarioId: 'fod-veteran', profileId: 'fod', tier: 'veteran', name: 'FOD veteran: Relay Breach Protocol', encounterId: 'fod_relay_breach' }),
]);

function validateEncounterList(encounters) {
  if (!Array.isArray(encounters) || encounters.length === 0) throw new TypeError('encounters must be a non-empty array.');
  const seen = new Set();
  for (const entry of encounters) {
    for (const key of ['scenarioId', 'profileId', 'encounterId', 'tier']) {
      if (!entry || typeof entry[key] !== 'string' || !entry[key].trim()) throw new TypeError(`Every encounter benchmark entry needs a non-empty ${key}.`);
    }
    if (seen.has(entry.scenarioId)) throw new TypeError(`Duplicate encounter benchmark scenarioId: ${entry.scenarioId}.`);
    seen.add(entry.scenarioId);
  }
}

function buildVeteranComparisons(records) {
  const byProfile = new Map();
  for (const record of records) {
    const entry = byProfile.get(record.profile.id) || {};
    entry[record.tier] = record;
    byProfile.set(record.profile.id, entry);
  }
  return [...byProfile].filter(([, tiers]) => tiers.starter && tiers.veteran).map(([profileId, { starter, veteran }]) => {
    const s = starter.metrics, v = veteran.metrics;
    return {
      profileId, starterScenarioId: starter.scenario.id, veteranScenarioId: veteran.scenario.id,
      deltas: {
        winRatePercentagePoints: (v.winRate - s.winRate) * 100,
        averageRounds: v.averageRounds - s.averageRounds,
        averageDifficultyScore: v.averageDifficultyScore - s.averageDifficultyScore,
        allySurvivalRate: v.allySurvivalRate - s.allySurvivalRate,
        allyRemainingHpRatio: v.allyRemainingHpRatio - s.allyRemainingHpRatio,
        enemyDamagePerBattle: v.enemyDamagePerBattle - s.enemyDamagePerBattle,
      },
    };
  });
}

async function runEncounterBenchmarks({ battles = DEFAULTS.battles, startSeed = DEFAULTS.startSeed, maxTurns = DEFAULTS.maxTurns, policy = DEFAULTS.policy, encounters = ENCOUNTERS } = {}) {
  validateEncounterList(encounters);
  const generatedAt = new Date().toISOString();
  const profileOrder = [...new Set(encounters.map((entry) => entry.profileId))];
  const records = [], profiles = [];
  for (const profileId of profileOrder) {
    const profile = loadProfile(profileId);
    profiles.push({ id: profile.id, name: profile.name });
    const entries = encounters.filter((entry) => entry.profileId === profileId);
    // First three playable characters, the same seed range for every scenario, so scenarios are paired.
    const partyIds = profile.characterIds.slice(0, 3);
    const suite = await runBenchmarkSuite(profile, {
      suiteId: SCHEMA_VERSION, suiteName: 'Encounter difficulty benchmark', battles, startSeed, maxTurns, policy,
      scenarios: entries.map((entry) => ({ id: entry.scenarioId, name: entry.name || entry.scenarioId, partyIds, encounterId: entry.encounterId })),
    });
    for (const record of suite.scenarios) {
      const entry = entries.find((item) => item.scenarioId === record.scenario.id);
      records.push({ profile: { id: profile.id, name: profile.name }, tier: entry.tier, ...record });
    }
  }
  const completed = records.reduce((sum, record) => sum + record.metrics.completed, 0);
  const failures = records.reduce((sum, record) => sum + record.metrics.failures, 0);
  return {
    schemaVersion: SCHEMA_VERSION, labVersion: LAB_VERSION,
    // Same kind as the standard suite so `npm run benchmark -- compare` accepts encounter reports.
    kind: 'combat-lab-benchmark', generatedAt,
    suite: { id: SCHEMA_VERSION, name: 'Encounter difficulty benchmark' }, profiles,
    runConfig: { battles, startSeed, endSeed: startSeed + battles - 1, maxTurns, policy, party: 'first three playable characters of each profile' },
    summary: { scenarios: records.length, battlesRequested: battles * records.length, battlesCompleted: completed, failures },
    scenarios: records,
    veteranVsStarter: buildVeteranComparisons(records),
  };
}

function formatSummary(report) {
  const pct = (value) => `${(value * 100).toFixed(1)}%`;
  const rows = report.scenarios.map((record) => {
    const m = record.metrics;
    return [record.scenario.id, record.scenario.encounterId, pct(m.winRate), String(m.failures), m.averageRounds.toFixed(2), m.averageDifficultyScore.toFixed(1), pct(m.allySurvivalRate), m.allyRemainingHpRatio.toFixed(3)];
  });
  const header = ['scenario', 'encounter', 'win', 'fail', 'rounds', 'difficulty', 'survival', 'hp left'];
  const widths = header.map((title, index) => Math.max(title.length, ...rows.map((row) => row[index].length)));
  const line = (cells) => cells.map((cell, index) => cell.padEnd(widths[index])).join('  ').trimEnd();
  return [line(header), ...rows.map(line)].join('\n');
}

async function main(args = process.argv.slice(2)) {
  if (args.length > 3) throw new Error('Usage: npm run benchmark:encounters -- [battles] [seed] [output.json]');
  const [battlesText = String(DEFAULTS.battles), seedText = String(DEFAULTS.startSeed), output = DEFAULTS.output] = args;
  const battles = Number(battlesText), startSeed = Number(seedText);
  const report = await runEncounterBenchmarks({ battles, startSeed });
  const outputPath = path.resolve(process.cwd(), output);
  fs.writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(`Encounter benchmark completed: ${report.summary.scenarios} scenario(s), ${battles} battles each, seeds ${startSeed}-${report.runConfig.endSeed}.\n${formatSummary(report)}\nSaved: ${outputPath}\n`);
  const failing = report.scenarios.filter((record) => record.metrics.failures > 0);
  for (const record of failing) {
    const sample = record.failures?.[0]?.message ? ` First error: ${record.failures[0].message}` : '';
    process.stderr.write(`WARNING: scenario "${record.scenario.id}" had ${record.metrics.failures} failed and ${record.metrics.completed} completed battle(s).${sample}\n`);
  }
  if (failing.length > 0) process.exitCode = 1;
  return report;
}

if (require.main === module) main().catch((error) => { process.stderr.write(`${error.message}\n`); process.exitCode = 1; });
module.exports = { ENCOUNTERS, runEncounterBenchmarks, main, formatSummary, DEFAULTS };
