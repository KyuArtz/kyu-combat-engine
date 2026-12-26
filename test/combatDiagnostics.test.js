const test = require("node:test");
const assert = require("node:assert/strict");
const { diagnoseCombatSnapshot } = require("../core/combatDiagnostics");
const unit = (overrides = {}) => ({ id: "u1", side: "ally", hp: 100, maxHp: 100, mp: 10, maxMp: 20, alive: true, shields: 0, statuses: [], ...overrides });

test("diagnostics reports healthy snapshots without mutating them", () => {
  const snapshot = { phase: "player-turn", pending: { actor: unit() }, player: { active: [unit()], reserve: [] }, enemies: [unit({ id: "e1", side: "enemy" })], summons: [] };
  const before = structuredClone(snapshot);
  const result = diagnoseCombatSnapshot(snapshot);
  assert.equal(result.status, "healthy");
  assert.deepEqual(result.counts, { errors: 0, warnings: 0, total: 0 });
  assert.deepEqual(snapshot, before);
});

test("diagnostics detects duplicate IDs and invalid HP/MP/shields", () => {
  const snapshot = { phase: "resolving", player: { active: [unit({ hp: 120, mp: -1, shields: -2 })], reserve: [unit()] }, enemies: [], summons: [] };
  const result = diagnoseCombatSnapshot(snapshot);
  assert.equal(result.status, "error");
  const codes = result.issues.map((x) => x.code);
  assert.ok(codes.includes("DUPLICATE_ACTOR_ID"));
  assert.ok(codes.includes("HP_OUT_OF_RANGE"));
  assert.ok(codes.includes("MP_OUT_OF_RANGE"));
  assert.ok(codes.includes("NEGATIVE_SHIELDS"));
});

test("diagnostics warns for state mismatches and missing active allies", () => {
  const result = diagnoseCombatSnapshot({ phase: "player-turn", pending: null, player: { active: [], reserve: [] }, enemies: [], summons: [] });
  assert.equal(result.status, "warning");
  const codes = result.issues.map((x) => x.code);
  assert.ok(codes.includes("NO_ACTIVE_ALLIES"));
  assert.ok(codes.includes("MISSING_PENDING_ACTION"));
});


test("diagnostics safely rejects null, primitive and array snapshots", () => {
  for (const invalid of [null, 7, "snapshot", []]) {
    const result = diagnoseCombatSnapshot(invalid);
    assert.equal(result.status, "error");
    assert.equal(result.counts.errors, 1);
    assert.equal(result.issues[0].code, "INVALID_SNAPSHOT");
  }
});

test("diagnostics safely scans mixed malformed unit entries without mutating input", () => {
  const snapshot = { phase: "resolving", player: { active: [null, [], unit({ id: "bad", hp: Infinity })], reserve: [] }, enemies: ["bad"], summons: [] };
  const before = structuredClone(snapshot);
  const result = diagnoseCombatSnapshot(snapshot);
  assert.equal(result.status, "error");
  assert.ok(result.issues.some(issue => issue.code === "INVALID_UNIT"));
  assert.deepEqual(snapshot, before);
});
