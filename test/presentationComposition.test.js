"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createPresentationPort, validatePresentationPort, REQUIRED_PRESENTATION_METHODS } = require("../core/ports/presentationPort");
const { createHeadlessPresentation } = require("../adapters/presentation/headless.js");
const { createHeadlessUI } = require("../core/headlessUI");
const { createProfileBattle } = require("../application/compositionRoot.js");

function createFakeUI() {
  return {
    ask() {}, close() {}, showParty() {}, showStatus() {},
    createBattleMenu() { return {}; },
    createDeploymentSelector() { return {}; },
  };
}

test("presentation port validates every required capability", () => {
  assert.deepEqual(REQUIRED_PRESENTATION_METHODS, ["ask", "close", "showParty", "showStatus", "createBattleMenu", "createDeploymentSelector", "log"]);
  assert.throws(() => validatePresentationPort({}), /presentationPort\.ask/);
  assert.equal(validatePresentationPort(createHeadlessPresentation()).log instanceof Function, true);
});

test("legacy UI and output are adapted to the presentation port", () => {
  const messages = [];
  const port = createPresentationPort({ ui: createFakeUI(), output: { log: (message) => messages.push(message) } });
  port.log("hello");
  assert.deepEqual(messages, ["hello"]);
  assert.equal(typeof port.createBattleMenu, "function");
  assert.equal(typeof createHeadlessUI().ask, "function");
});

test("application composition root delegates battle creation to the selected profile", () => {
  const options = { seed: 17 };
  let received;
  const expected = {};
  const profile = { createBattle(value) { received = value; return expected; } };
  assert.equal(createProfileBattle(profile, options), expected);
  assert.equal(received, options);
  assert.throws(() => createProfileBattle(null), /profile with createBattle/);
  assert.throws(() => createProfileBattle(profile, []), /options must be an object/);
});

test("battle accepts an injected presentation port and exposes the resolved port", () => {
  const profile = require("../content/profiles/fod.js");
  const base = createPresentationPort({ ui: createFakeUI(), output: { log() {} } });
  const battle = profile.createBattle({
    presentationPort: base,
    partyFactory: () => [profile.createActor(profile.characterIds[0], "ally")],
    partyOrder: [profile.characterIds[0]],
    controllers: { player: () => ({ type: "pass" }) },
    seed: 12,
  });
  assert.equal(battle.ports.presentation, base);
  battle.close();
});
