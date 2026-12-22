"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { playHeadless } = require("../../testkit/headless.js");
const { createTestParty } = require("../../testkit/testActors.js");
const { createReplayRecord, verifyReplayRecord } = require("./replay.js");

const partyFactory = ({ side }) => createTestParty({ side, count: 3 });
const opponentFactory = ({ side }) => createTestParty({ side, count: 3 });

async function runReplayCli() {
  const seed = Number(process.argv[2] ?? 1);
  const recordPath = path.resolve(process.argv[3] ?? `battle-replay-${seed}.json`);
  if (!Number.isInteger(seed)) throw new TypeError("Seed must be an integer.");
  const config = { seed, maxActive: 3, policy: "basic", policySeed: 1, maxTurns: 180 };
  const battle = await playHeadless({ partyFactory, opponentFactory, ...config });
  const record = createReplayRecord(battle, config);
  fs.writeFileSync(recordPath, `${JSON.stringify(record, null, 2)}\n`);
  const verification = await verifyReplayRecord(record, (savedConfig) => playHeadless({ partyFactory, opponentFactory, ...savedConfig }));
  process.stdout.write(`${JSON.stringify({ recordPath, verification }, null, 2)}\n`);
  if (!verification.verified) process.exitCode = 1;
}
if (require.main === module) runReplayCli().catch((error) => { process.stderr.write(`${error.stack || error.message}\n`); process.exitCode = 1; });
module.exports = { runReplayCli };
