"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const registry = require("../content/profiles/index.js");

test("profile registry exposes the active adapter through neutral metadata", () => {
  const available = registry.listProfiles();
  assert.deepEqual(available.map(({ id, name }) => [id, name]), [["lotc", "LOTC"], ["fod", "FOD"]]);
  const profile = registry.loadProfile("lotc");
  assert.equal(profile.id, "lotc");
  assert.equal(typeof profile.createActor, "function");
  assert.equal(typeof profile.createBattle, "function");
  assert.ok(profile.characterIds.length >= 1);
  assert.equal(profile.listCharacters().length, profile.characterIds.length);
});

test("profile registry provides clear errors for unsupported profiles", () => {
  assert.throws(() => registry.loadProfile("hollow"), /Unknown content profile.*Available profiles: lotc, fod/);
  assert.throws(() => registry.loadProfile("eldoria"), /Unknown content profile.*Available profiles: lotc, fod/);
  assert.throws(() => registry.loadProfile("terra"), /Unknown content profile.*Available profiles: lotc, fod/);
});
