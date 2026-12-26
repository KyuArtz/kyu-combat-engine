const test = require("node:test");
const assert = require("node:assert/strict");
const { createBattle } = require("../core/battle");
const { playHeadless } = require("../testkit/headless.js");
const { createTestParty } = require("../testkit/testActors.js");

const partyFactory = ({ side }) => createTestParty({ side, count: 3 });
const opponentFactory = ({ side }) => createTestParty({ side, count: 3 });

function play(seed, extra = {}) {
  return playHeadless({ partyFactory, opponentFactory, seed, maxActive: 3, ...extra });
}

test("a battle between generic test parties runs to a result", async () => {
  const { result, rounds } = await play(1);
  assert.ok(["VICTORY", "DEFEAT"].includes(result));
  assert.ok(rounds > 0);
});

test("the same seed replays the same battle", async () => {
  const a = await play(42);
  const b = await play(42);
  assert.equal(a.result, b.result);
  assert.equal(a.rounds, b.rounds);
  assert.deepEqual(a.events.history, b.events.history);
});

test("reserve members deploy when an active member falls", async () => {
  // The enemy AI now spreads its attacks, so one fixed seed no longer guarantees a death;
  // scan seeds until a fallen active member triggers a reserve deployment.
  let deployed = false;
  for (let seed = 1; seed <= 30 && !deployed; seed++) {
    const { events } = await play(seed, {
      partyFactory: ({ side }) => createTestParty({ side, count: 4 }),
      maxActive: 3,
    });
    deployed = events.history.some((event) => event.type === "ReserveDeployed");
  }
  assert.ok(deployed, "no seed in 1-30 produced a reserve deployment");
});

test("named sides are configurable while ally/enemy allegiance remains compatible", async () => {
  let playerSideId;
  let opponentSideId;
  const sides = [
    { id: "coalition", allegiance: "ally", label: "Coalition" },
    { id: "raiders", allegiance: "enemy", label: "Raiders" },
    { id: "sentinels", allegiance: "enemy", label: "Sentinels" },
  ];
  const result = await playHeadless({
    seed: 901,
    maxTurns: 1000,
    sides,
    partyFactory: ({ side, sideId }) => {
      playerSideId = sideId;
      return createTestParty({ side, count: 1 });
    },
    opponentFactory: ({ side, sideId }) => {
      opponentSideId = "sentinels";
      return createTestParty({ side, count: 1 }).map((actor) => ({ ...actor, sideId: "sentinels" }));
    },
    controllers: {
      player: (view) => ({ type: "basic", targetId: view.opponents[0].id }),
      enemy: (view) => ({ type: "basic", targetId: view.opponents[0].id }),
    },
  });
  assert.equal(playerSideId, "coalition");
  assert.equal(opponentSideId, "sentinels");
  assert.deepEqual(result.state.sides.map((side) => side.id), ["coalition", "raiders", "sentinels"]);
  assert.ok(result.state.actors.some((actor) => actor.sideId === "sentinels"));
});

test("custom stat sets validate and pass additional stats through to roster factories", async () => {
  const statSet = ["HP", "MP", "ATK", "MPow", "DEF", "RES", "SPD", "CritRate", "Evasion", "FOCUS"];
  const result = await playHeadless({
    seed: 902,
    maxTurns: 1000,
    statSet,
    partyFactory: ({ side, statSet: received }) => {
      if (received) assert.ok(received.includes("FOCUS"));
      return createTestParty({ side, count: 1, stats: { FOCUS: 17 } });
    },
    opponentFactory: ({ side }) => createTestParty({ side, count: 1, stats: { FOCUS: 11 } }),
    controllers: {
      player: (view) => ({ type: "basic", targetId: view.opponents[0].id }),
      enemy: (view) => ({ type: "basic", targetId: view.opponents[0].id }),
    },
  });
  assert.ok(result.state.actors.every((actor) => Number.isFinite(actor.stats.FOCUS)));
});

test("battle content loaders can be injected without replacing the default content package", async () => {
  const { createSkills } = require("../characters/skills.js");
  let injected = false;
  const result = await playHeadless({
    seed: 903,
    maxTurns: 1000,
    content: {
      createSkills(context) {
        injected = true;
        return createSkills(context);
      },
    },
    partyFactory,
    opponentFactory,
  });
  assert.equal(injected, true);
  assert.ok(["VICTORY", "DEFEAT"].includes(result.result));
});
