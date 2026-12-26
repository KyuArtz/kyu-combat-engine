const test = require("node:test");
const assert = require("node:assert/strict");

const esc = (value) => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

test("batch report headings are grouped into sections", async () => {
  const { groupBatchSections } = await import("../adapters/browser/modules/experimentComparison.mjs");
  const html = groupBatchSections("<div>Overview</div><h4>Waves</h4><div>Wave 1</div><h4>Seeds</h4><div>123</div>");
  assert.match(html, /batch-report-overview/);
  assert.equal((html.match(/class="batch-report-section"/g) || []).length, 2);
  assert.match(html, /<h4>Waves<\/h4><div>Wave 1<\/div>/);
});

test("comparison displays batch deltas and escapes warnings", async () => {
  const { renderExperimentComparison } = await import("../adapters/browser/modules/experimentComparison.mjs");
  const html = renderExperimentComparison({
    kind: "batch", warnings: ["<different>"],
    baseline: { winRate: .5, averageRounds: 4, averageTurns: 8, completed: 10, failed: 0 },
    candidate: { winRate: .6, averageRounds: 3, averageTurns: 7, completed: 10, failed: 0 },
    delta: { winRatePercentagePoints: 10, averageRounds: -1, averageTurns: -1, completed: 0, failed: 0 }
  }, esc);
  assert.match(html, /\+10\.0 pp/);
  assert.match(html, /&lt;different&gt;/);
  assert.match(html, /Raw comparison JSON/);
});

test("composition comparison handles unmatched teams", async () => {
  const { renderExperimentComparison } = await import("../adapters/browser/modules/experimentComparison.mjs");
  const html = renderExperimentComparison({
    kind: "composition", matchedTeams: 0, addedTeams: ["a"], removedTeams: [], teamDeltas: []
  }, esc);
  assert.match(html, /1 added/);
  assert.match(html, /No matching teams/);
});
