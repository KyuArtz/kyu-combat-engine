"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { wilsonInterval, twoProportionZTest, adjustBonferroni, summarizeProportion } = require("../simulator/statisticalAnalysis.js");
const { analyzeCompositions } = require("../simulator/compositionAnalysis.js");
const { loadProfile } = require("../content/profiles/index.js");

test("Wilson interval is bounded, ordered and null for zero trials", () => {
  const interval = wilsonInterval(7, 10);
  assert.ok(interval.lower > 0 && interval.lower < 0.7);
  assert.ok(interval.upper > 0.7 && interval.upper < 1);
  assert.deepEqual(wilsonInterval(0, 0), { lower: null, upper: null, level: 0.95 });
  assert.deepEqual(summarizeProportion(0, 0).confidence95, { lower: null, upper: null, level: 0.95 });
});

test("two-proportion test and Bonferroni correction are valid and bounded", () => {
  const equal = twoProportionZTest(5, 10, 50, 100);
  const different = twoProportionZTest(9, 10, 10, 100);
  assert.ok(equal.pValue > 0.999999);
  assert.ok(different.pValue < equal.pValue);
  assert.deepEqual(adjustBonferroni([0.01, 0.04, null]), [0.03, 0.12, null]);
});

test("composition results include Wilson intervals and adjusted comparison metadata", async () => {
  const profile = loadProfile("fod");
  const report = await analyzeCompositions(profile, { characterIds: profile.characterIds.slice(0, 3), teamSize: 2, battlesPerTeam: 1, startSeed: 501, policy: "basic", maxCompositions: 3 });
  assert.equal(report.ranking.length, 3);
  assert.ok(report.summary.pooledWinRateConfidence95);
  assert.ok(report.statisticalNote.includes("Wilson"));
  assert.ok(report.ranking.every(row => row.statistics.winRate.confidence95 && typeof row.statistics.comparison.adjustedPValue === "number"));
});


