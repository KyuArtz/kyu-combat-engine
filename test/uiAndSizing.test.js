const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createBattle } = require("../core/battle");
const { createBasicAttackController } = require("../core/controllers");
const { playHeadless } = require("../testkit/headless.js");
const { createTestParty } = require("../testkit/testActors.js");

test("core/ has no terminal or ui/ dependencies", () => {
  const dir = path.join(__dirname, "..", "core");
  const files = fs.readdirSync(dir, { recursive: true }).filter((file) => file.endsWith(".js"));
  assert.ok(files.length > 0);
  for (const file of files) {
    const source = fs.readFileSync(path.join(dir, file), "utf8");
    assert.ok(!/readline|process\.stdin|process\.stdout|require\("\.\.\/ui/.test(source), `${file} touches terminal/UI`);
  }
});

test("an injected ui receives the screens and prompts instead of the terminal", async () => {
  const calls = [];
  const ui = {
    ask: async () => "",
    close: () => calls.push("close"),
    showParty: (party, out, title) => calls.push(`showParty:${title || "party"}`),
    showStatus: () => calls.push("showStatus"),
    createBattleMenu: () => Object.assign(createBasicAttackController(), { showParty: () => calls.push("menuParty") }),
    createDeploymentSelector: () => ({ selectFormation: async (roster) => roster }),
  };
  const battle = createBattle({
    output: { log() {} },
    ui,
    seed: 9,
    maxActive: 3,
    partyFactory: ({ side }) => createTestParty({ side, count: 3 }),
    opponentFactory: ({ side }) => createTestParty({ side, count: 3 }),
  });
  const result = await battle.run(); // no partyOrder: uses the injected selector
  battle.close();
  assert.ok(["VICTORY", "DEFEAT"].includes(result));
  assert.ok(calls.includes("showParty:ENEMY FORMATION"));
  assert.ok(calls.includes("menuParty"));
  assert.ok(calls.includes("showStatus"));
  assert.ok(calls.includes("close"));
});

test("the default headless ui refuses to prompt", async () => {
  const battle = createBattle({
    output: { log() {} },
    partyFactory: ({ side }) => createTestParty({ side, count: 3 }),
    opponentFactory: ({ side }) => createTestParty({ side, count: 3 }),
  });
  await assert.rejects(() => battle.run(), /No interactive UI configured/);
});

test("parties smaller than maxActive fill fewer slots", async () => {
  const { result, state } = await playHeadless({
    partyFactory: ({ side }) => createTestParty({ side, count: 2 }),
    opponentFactory: ({ side }) => createTestParty({ side, count: 1 }),
    seed: 11,
  });
  assert.ok(["VICTORY", "DEFEAT"].includes(result));
  assert.equal(state.party.active.length, 2);
  assert.equal(state.enemyParty.active.length, 1);
});
