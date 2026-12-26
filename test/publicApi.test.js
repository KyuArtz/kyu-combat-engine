"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const api = require("kyu-combat-engine");
const registryFacade = require("../content/profiles/index.js");
const applicationRegistry = require("../application/profiles/index.js");

test("package root resolves to a deliberately small public API", () => {
  assert.equal(api.API_VERSION, "0.1");
  assert.equal(api.version, require("../package.json").version);
  assert.equal(typeof api.createBattle, "function");
  assert.equal(typeof api.createProfileBattle, "function");
  assert.equal(typeof api.createEventBus, "function");
  assert.equal(typeof api.defaultRngPort.createState, "function");
  assert.deepEqual(Object.keys(api).sort(), [
    "API_VERSION", "createBattle", "createEventBus", "createProfileBattle",
    "defaultRngPort", "profiles", "version",
  ].sort());
  assert.ok(Object.isFrozen(api));
  assert.ok(Object.isFrozen(api.profiles));
});

test("historical root exports remain reachable through the legacy package subpath", () => {
  const legacy = require("kyu-combat-engine/legacy");
  assert.equal(typeof legacy.main, "function");
  assert.equal(typeof legacy.getOpeningInitiative, "function");
});

test("public profile discovery delegates to the application registry", () => {
  assert.deepEqual(api.profiles.list().map((entry) => entry.id).sort(), ["fod", "lotc"]);
  assert.equal(api.profiles.load("lotc").id, "lotc");
  assert.equal(api.profiles.get("fod").id, "fod");
  assert.equal(api.profiles.get("missing"), null);
  assert.throws(() => api.profiles.load("missing"), /Unknown content profile/);
});

test("public profile battle factory accepts a registered profile ID", () => {
  const battle = api.createProfileBattle("fod", { maxTurns: 1 });
  assert.equal(typeof battle.run, "function");
  assert.equal(typeof battle.close, "function");
  assert.equal(battle.ports.content.playableFactions.length > 0, true);
  battle.close();
});

test("profile registry moved to application with a working content-path facade", () => {
  assert.equal(registryFacade.registerProfile, applicationRegistry.registerProfile);
  assert.equal(registryFacade.getProfile, applicationRegistry.getProfile);
  assert.equal(registryFacade.listProfiles, applicationRegistry.listProfiles);
  assert.equal(registryFacade.loadProfile, applicationRegistry.loadProfile);
});

test("public event bus records structured event data when requested", () => {
  const events = api.createEventBus({ record: true });
  const received = [];
  events.on("TestEvent", (event) => received.push(event));
  const emitted = events.emit("TestEvent", { actorId: "unit-1", amount: 12 });
  assert.equal(received[0], emitted);
  assert.equal(events.history[0].type, "TestEvent");
  assert.equal(events.history[0].seq, 1);
  assert.doesNotThrow(() => structuredClone(events.history));
});
