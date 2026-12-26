const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeSides, normalizeStatSet, assignAndValidateSides, validateStatSet } = require("../core/battleConfig");
const { createTestParty } = require("../testkit/testActors.js");

test("side configuration requires unique ids and both hostility allegiances", () => {
  assert.throws(() => normalizeSides([{ id: "one", allegiance: "ally" }]), /at least two/);
  assert.throws(() => normalizeSides([
    { id: "one", allegiance: "ally" },
    { id: "one", allegiance: "enemy" },
  ]), /Duplicate side id/);
  assert.throws(() => normalizeSides([
    { id: "one", allegiance: "ally" },
    { id: "two", allegiance: "ally" },
  ]), /at least one enemy side/);
});

test("custom stat sets retain required engine stats and validate configured extensions", () => {
  assert.throws(() => normalizeStatSet(["HP", "MP"]), /must include engine-required/);
  const statSet = normalizeStatSet(["HP", "MP", "ATK", "MPow", "DEF", "RES", "SPD", "FOCUS"]);
  const roster = createTestParty({ count: 1, stats: { FOCUS: 10 } });
  assert.equal(validateStatSet(roster, statSet), roster);
  assert.throws(() => validateStatSet(createTestParty({ count: 1 }), statSet), /FOCUS stat/);
});

test("side assignment preserves ally/enemy compatibility and records named side identity", () => {
  const sides = normalizeSides([
    { id: "blue-team", allegiance: "ally" },
    { id: "red-team", allegiance: "enemy" },
    { id: "green-team", allegiance: "enemy" },
  ]);
  const roster = createTestParty({ side: "enemy", count: 1 }).map((actor) => ({ ...actor, sideId: "green-team" }));
  assignAndValidateSides(roster, "enemy", sides);
  assert.equal(roster[0].side, "enemy");
  assert.equal(roster[0].sideId, "green-team");
  assert.throws(() => assignAndValidateSides(roster, "ally", sides), /conflicts/);
});
