const test = require('node:test');
const assert = require('node:assert/strict');
const { runProfileBatch, validateEncounterId } = require('../simulator/profileBatch.js');
const { loadProfile } = require('../content/profiles/index.js');
const { DEFAULT_MAX_TURNS } = require('../application/profiles/battleLimits.js');

test('default batch limit accommodates longer FOD encounters', async () => {
  const profile = loadProfile('fod');
  const options = { battles: 1, startSeed: 20261201, policy: 'ai' };
  const report = await runProfileBatch(profile, options);
  assert.equal(report.config.maxTurns, DEFAULT_MAX_TURNS);
  assert.equal(report.summary.completed, 1);
  const limited = await runProfileBatch(profile, { ...options, maxTurns: 180 });
  assert.equal(limited.failures[0].code, 'BATTLE_TURN_LIMIT');
});

test('profile batch runner completes seeded profile battles and aggregates analytics', async () => {
  const report = await runProfileBatch(loadProfile('fod'), { battles: 1, startSeed: 31415, maxTurns: 300, policy: 'basic' });
  assert.equal(report.config.startSeed, 31415);
  assert.equal(report.summary.requested, 1);
  assert.equal(report.summary.completed, 1);
  assert.equal(report.summary.failed, 0);
  assert.equal(report.battleSummaries[0].seed, 31415);
  assert.ok(report.battleSummaries[0].rounds > 0);
  assert.ok(report.battleSummaries[0].turns > 0);
  assert.ok(report.battleSummaries[0].eventCount > 0);
  assert.ok(report.summary.averageRounds > 0);
  assert.ok(Array.isArray(report.analytics.perCharacter));
});

test('profile batch runner validates configuration limits', async () => {
  const profile = loadProfile('fod');
  await assert.rejects(runProfileBatch(profile, { battles: 251 }), /1 and 250/);
  await assert.rejects(runProfileBatch(profile, { policy: 'unsupported' }), /policy/);
  await assert.rejects(runProfileBatch(profile, { partyIds: profile.characterIds.slice(0, 6) }), /between 1 and 5/);
  await assert.rejects(runProfileBatch(profile, { partyIds: 'not-an-array' }), /partyIds must be an array/);
});

const ENCOUNTER_CASES = [
  { profileId: 'lotc', starter: 'lotc_ashen_border', starterWaves: ['outer-pass', 'cinder-surge', 'ashen-champion'], veteran: 'lotc_ashen_siege', veteranWaves: ['siege-vanguard', 'siege-casters', 'siege-commander'], foreign: 'fod_relay_breach' },
  { profileId: 'fod', starter: 'fod_salvage_intercept', starterWaves: ['relay-guard', 'salvage-sweep', 'phantom-overseer'], veteran: 'fod_relay_breach', veteranWaves: ['breach-screen', 'breach-disruptors', 'breach-overseer'], foreign: 'lotc_ashen_siege' },
];

for (const item of ENCOUNTER_CASES) {
  test(`profile batch runs the selected ${item.profileId} encounter and records it in the report configuration`, async () => {
    const profile = loadProfile(item.profileId);
    const report = await runProfileBatch(profile, { battles: 2, startSeed: 62000, maxTurns: 500, policy: 'ai-basic', partyIds: profile.characterIds.slice(0, 3), encounterId: item.veteran });
    assert.equal(report.config.encounterId, item.veteran);
    assert.equal(report.summary.failed, 0);
    assert.deepEqual(report.analytics.waves.map((wave) => wave.waveId), item.veteranWaves, 'the battle actually used the selected encounter, not just the label');
  });

  test(`profile batch without an encounterId keeps the default ${item.profileId} encounter and report shape`, async () => {
    const profile = loadProfile(item.profileId);
    const options = { battles: 2, startSeed: 62000, maxTurns: 500, policy: 'ai-basic', partyIds: profile.characterIds.slice(0, 3) };
    const implicit = await runProfileBatch(profile, options);
    assert.equal('encounterId' in implicit.config, false, 'older report configuration shape is unchanged');
    assert.deepEqual(implicit.analytics.waves.map((wave) => wave.waveId), item.starterWaves);
    const explicit = await runProfileBatch(profile, { ...options, encounterId: item.starter });
    assert.deepEqual(explicit.battleSummaries, implicit.battleSummaries, 'selecting the default encounter explicitly replays the same battles');
    assert.equal(explicit.config.encounterId, item.starter);
  });

  test(`profile batch rejects unknown and cross-profile encounter IDs for ${item.profileId}`, async () => {
    const profile = loadProfile(item.profileId);
    await assert.rejects(runProfileBatch(profile, { battles: 1, encounterId: 'does_not_exist' }), new RegExp(`Unknown encounter "does_not_exist" for profile "${item.profileId}"`));
    await assert.rejects(runProfileBatch(profile, { battles: 1, encounterId: item.foreign }), /Unknown encounter/);
    for (const inherited of ['constructor', 'toString', '__proto__']) {
      await assert.rejects(runProfileBatch(profile, { battles: 1, encounterId: inherited }), /Unknown encounter/);
    }
    for (const invalid of ['', '   ', 7, {}]) {
      await assert.rejects(runProfileBatch(profile, { battles: 1, encounterId: invalid }), /encounterId must be a non-empty string/);
    }
  });
}

test('validateEncounterId treats a missing encounter as the profile default and returns valid IDs unchanged', () => {
  const profile = loadProfile('lotc');
  assert.equal(validateEncounterId(profile, undefined), null);
  assert.equal(validateEncounterId(profile, null), null);
  assert.equal(validateEncounterId(profile, 'lotc_ashen_siege'), 'lotc_ashen_siege');
  assert.throws(() => validateEncounterId({ id: 'bare', enemyContent: null }, 'x'), /Unknown encounter "x" for profile "bare"/);
});
