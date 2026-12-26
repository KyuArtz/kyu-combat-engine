const test = require("node:test");
const assert = require("node:assert/strict");
const { playHeadless } = require("../testkit/headless.js");
const { createTestParty } = require("../testkit/testActors.js");
const { createReplayRecord, verifyReplayRecord, snapshotHash } = require("../simulator/replay.js");

const partyFactory = ({ side }) => createTestParty({ side, count: 2 });
const opponentFactory = ({ side }) => createTestParty({ side, count: 2 });
const config = { seed: 517, maxActive: 2, policy: "basic", policySeed: 1, maxTurns: 180 };
const playback = (saved) => playHeadless({ partyFactory, opponentFactory, ...saved });

test("replay record verifies against same seeded playback", async () => {
  const battle = await playback(config);
  const record = createReplayRecord(battle, config);
  const result = await verifyReplayRecord(record, playback);
  assert.equal(result.verified, true);
  assert.equal(result.mismatches.length, 0);
  assert.equal(record.format, "combat-lab-replay");
  assert.equal(record.formatVersion, 1);
  assert.match(record.snapshotSha256, /^[a-f0-9]{64}$/);
});

test("replay record detects altered trace payload", async () => {
  const battle = await playback(config);
  const record = createReplayRecord(battle, config);
  record.eventTrace[0].type = "TamperedEvent";
  const result = await verifyReplayRecord(record, playback);
  assert.equal(result.verified, false);
  assert.ok(result.mismatches.some((message) => message.includes("integrity")));
});

test("replay hash is stable across object key order", () => {
  assert.equal(snapshotHash({ b: 2, a: 1 }), snapshotHash({ a: 1, b: 2 }));
});
