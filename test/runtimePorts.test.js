"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createBattleState } = require("../core/battleState");
const fodProfile = require("../content/profiles/fod.js");
const { createEventBus } = require("../core/eventBus");
const { createDefaultEventPort, defaultRngPort, validateEventPort, validateRngPort } = require("../core/ports/runtimePorts");
const { validateBattleContentPort } = require("../core/battleContent");

function makeCountingRngPort() {
  let calls = 0;
  return {
    get calls() { return calls; },
    createState(seed = 7) { return { seed, state: seed }; },
    nextFloat(state) {
      calls++;
      state.state = (state.state + 1) >>> 0;
      return 0.25;
    },
  };
}

test("default RNG port preserves serializable seeded state and sequence", () => {
  const first = createBattleState({ seed: 123, rngPort: defaultRngPort });
  const second = createBattleState({ seed: 123, rngPort: defaultRngPort });
  assert.deepEqual(first.rng, { seed: 123, state: 123 });
  assert.equal(defaultRngPort.nextFloat(first.rng), defaultRngPort.nextFloat(second.rng));
  assert.deepEqual(structuredClone(first.rng), first.rng);
});

test("battle state accepts an injected RNG port", () => {
  const port = makeCountingRngPort();
  const state = createBattleState({ seed: 19, rngPort: port });
  assert.deepEqual(state.rng, { seed: 19, state: 19 });
  assert.equal(port.nextFloat(state.rng), 0.25);
  assert.equal(port.calls, 1);
});

test("RNG port validation rejects incomplete adapters", () => {
  assert.throws(() => validateRngPort({ createState() {} }), /nextFloat/);
  assert.throws(() => validateRngPort(null), /rngPort/);
});

test("default event port implements the event contract", () => {
  const port = createDefaultEventPort();
  assert.strictEqual(validateEventPort(port), port);
  assert.strictEqual(createEventBus().emit("Ping", { value: 1 }).value, 1);
});

test("event port validation rejects incomplete adapters", () => {
  assert.throws(() => validateEventPort({ emit() {}, on() {} }), /onAny/);
});


test("battle composition injects RNG and event ports and preserves the legacy events alias", () => {
  const rngPort = makeCountingRngPort();
  const eventPort = createEventBus({ record: true });
  const battle = fodProfile.createBattle({ seed: 31, rngPort, eventPort });
  assert.deepEqual(battle.state.rng, { seed: 31, state: 31 });
  assert.strictEqual(battle.events, eventPort);
  assert.strictEqual(battle.ports.rng, rngPort);
  assert.strictEqual(battle.ports.events, eventPort);
  assert.equal(battle.ports.rng.nextFloat(battle.state.rng), 0.25);
  assert.equal(rngPort.calls, 1);
  battle.close();

  const legacyEvents = createEventBus();
  const legacyBattle = fodProfile.createBattle({ seed: 32, events: legacyEvents });
  assert.strictEqual(legacyBattle.events, legacyEvents);
  legacyBattle.close();
});

test("battle rejects conflicting event port aliases", () => {
  assert.throws(() => fodProfile.createBattle({
    eventPort: createEventBus(),
    events: createEventBus(),
  }), /either eventPort or the legacy events option/);
});


test("battle content port contract rejects missing and malformed capabilities", () => {
  assert.throws(() => validateBattleContentPort(null), /contentPort must be an object/);
  assert.throws(() => validateBattleContentPort({ encounters: {} }), /playableFactions/);
  assert.throws(() => validateBattleContentPort({
    encounters: {}, playableFactions: [], enemyPolicies: {},
    validateEncounterData() {}, createEncounterWaveEnemies() {},
    createEncounterReinforcements() {}, createPlayableRoster() {},
    createSkills: null,
  }), /createSkills.*function/);
});

test("battle exposes injected content port and preserves the legacy content alias", () => {
  const base = fodProfile.createBattle({ seed: 41 });
  const contentPort = base.ports.content;
  base.close();
  const injected = fodProfile.createBattle({ seed: 42, contentPort });
  assert.strictEqual(injected.ports.content.createSkills, contentPort.createSkills);
  assert.strictEqual(injected.ports.content.encounters, contentPort.encounters);
  injected.close();

  const legacy = fodProfile.createBattle({ seed: 43, content: contentPort });
  assert.strictEqual(legacy.ports.content.createSkills, contentPort.createSkills);
  assert.strictEqual(legacy.ports.content.encounters, contentPort.encounters);
  legacy.close();
});

test("battle rejects conflicting content port aliases", () => {
  const first = fodProfile.createBattle({ seed: 44 });
  const second = fodProfile.createBattle({ seed: 45 });
  const firstPort = first.ports.content;
  const secondPort = second.ports.content;
  first.close();
  second.close();
  assert.throws(() => fodProfile.createBattle({ contentPort: firstPort, content: secondPort }), /either contentPort or the legacy content option/);
});

test("profile content port can override profile-owned content capabilities", () => {
  const base = fodProfile.createBattle({ seed: 46 });
  const contentPort = { ...base.ports.content, createSkills: () => ({ skills: {}, enemySkills: {}, summonTurn() {} }) };
  base.close();
  const battle = fodProfile.createBattle({ seed: 47, contentPort });
  assert.strictEqual(battle.ports.content.createSkills, contentPort.createSkills);
  battle.close();
});
