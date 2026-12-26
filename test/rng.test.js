const test = require("node:test");
const assert = require("node:assert/strict");
const { createRngState, nextFloat, normalizeSeed, rollPercent } = require("../core/rng");

test("seed normalization accepts integer numbers and numeric strings", () => {
  assert.equal(normalizeSeed(42), 42);
  assert.equal(normalizeSeed("42"), 42);
  assert.equal(normalizeSeed(-1), 0xffffffff);
  assert.throws(() => normalizeSeed(""), /Seed must be an integer/);
  assert.throws(() => normalizeSeed("not-a-number"), /Seed must be an integer/);
  assert.throws(() => normalizeSeed(1.5), /Seed must be an integer/);
});

test("identical seeds produce identical sequences, including after cloning state", () => {
  const first = createRngState(1234);
  const second = createRngState("1234");
  assert.deepEqual(Array.from({ length: 8 }, () => nextFloat(first)),
    Array.from({ length: 8 }, () => nextFloat(second)));

  const preview = structuredClone(first);
  assert.equal(nextFloat(first), nextFloat(preview));
});

test("rollPercent handles the inclusive probability boundaries", () => {
  const rng = createRngState(7);
  assert.equal(rollPercent(rng, 0), false);
  assert.equal(rollPercent(rng, 100), true);
});

test("rollPercent rejects invalid probabilities instead of silently accepting them", () => {
  const invalid = [-0.01, 100.01, NaN, Infinity, -Infinity, "50", null];
  for (const chance of invalid) {
    const rng = createRngState(7);
    const before = rng.state;
    assert.throws(() => rollPercent(rng, chance), RangeError);
    assert.equal(rng.state, before, "invalid probabilities must not consume RNG state");
  }
});
