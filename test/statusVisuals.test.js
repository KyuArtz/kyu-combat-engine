const test = require("node:test");
const assert = require("node:assert/strict");

test("status visuals distinguish buffs, debuffs and control effects", async () => {
  const { statusVisual, renderStatusMarkers } = await import("../adapters/browser/modules/statusVisuals.mjs");
  assert.equal(statusVisual("attack_up", { amount: 10 }).kind, "buff");
  assert.equal(statusVisual("stat_change", { amount: -10 }).kind, "debuff");
  assert.equal(statusVisual("freeze").kind, "control");
  assert.equal(statusVisual("shield").kind, "shield");
  assert.match(renderStatusMarkers([{ key: "slow", turns: 2 }], String), /unit-status-marker debuff/);
});

test("status expiration and cleansing target the affected unit", async () => {
  const { toEffect } = await import("../adapters/browser/modules/combatFx.mjs");
  assert.equal(toEffect({ type: "StatusExpired", actorId: "a", statusIds: ["slow"] }).target, "a");
  assert.equal(toEffect({ type: "StatusCleansed", targetId: "b", statusIds: ["burn"] }).type, "status-end");
});
