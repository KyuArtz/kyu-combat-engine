const test = require('node:test');
const assert = require('node:assert/strict');
const { runProfileBatch } = require('../simulator/profileBatch');
const { loadProfile } = require('../content/profiles');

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
