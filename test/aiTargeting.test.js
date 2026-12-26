const test = require("node:test");
const assert = require("node:assert");
const { enemyTarget, scoreTargets, rolePriority } = require("../combat-core/ai/targeting.js");

function seeded(seed) {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32;
}
const hero = (id, over = {}) => ({
  id,
  name: id,
  alive: true,
  hp: 1000,
  role: "Fighter",
  statuses: {},
  stats: { HP: 1000, ATK: 80, MPow: 40, DEF: 40, RES: 40 },
  ...over,
});
const attacker = {
  id: "foe",
  stats: { ATK: 100, MPow: 10, DEF: 30, RES: 30 },
  statuses: {},
};
const alive = (state) => state.allies;
const tally = (allies, picks, actor = attacker) => {
  const state = { allies },
    random = seeded(7),
    memory = {},
    counts = {};
  for (let i = 0; i < picks; i++) {
    const t = enemyTarget(state, actor, alive, random, memory);
    counts[t.id] = (counts[t.id] || 0) + 1;
  }
  return counts;
};

test("identical full-HP targets are spread out instead of always hitting slot 0", () => {
  const counts = tally(
    ["a", "b", "c", "d"].map((id) => hero(id)),
    400,
  );
  for (const id of ["a", "b", "c", "d"])
    assert.ok(counts[id] >= 40, `${id} was targeted ${counts[id] || 0} times`);
  assert.ok(counts.a < 200, "slot 0 must not dominate");
});

test("a target the attacker can kill is almost always chosen", () => {
  const counts = tally([hero("a"), hero("b"), hero("weak", { hp: 20 })], 200);
  assert.ok(counts.weak >= 190, JSON.stringify(counts));
});

test("squishy support roles are preferred over durable front-liners", () => {
  const counts = tally(
    [
      hero("tank", { role: "Vanguard" }),
      hero("medic", { role: "Field Medic" }),
    ],
    300,
  );
  assert.ok(counts.medic > counts.tank * 1.5, JSON.stringify(counts));
});

test("legacy strategies keep their documented behaviour", () => {
  const allies = [hero("a"), hero("b", { hp: 400 })];
  assert.strictEqual(
    enemyTarget(
      { allies },
      { ...attacker, targetSelection: "frontline" },
      alive,
    ).id,
    "a",
  );
  assert.strictEqual(
    enemyTarget({ allies }, { ...attacker, targetSelection: "weakest" }, alive)
      .id,
    "b",
  );
  assert.strictEqual(enemyTarget({ allies: [] }, attacker, alive), null);
});

test("scoring is inspectable and role keywords add up", () => {
  const [entry] = scoreTargets(attacker, [
    hero("m", { role: "Warrior / Assassin" }),
  ]);
  assert.strictEqual(entry.parts.role, rolePriority("Warrior / Assassin"));
  assert.strictEqual(rolePriority("Warrior / Assassin"), 1);
  assert.ok(Number.isFinite(entry.score));
});
