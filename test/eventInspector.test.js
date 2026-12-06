const test = require("node:test");
const assert = require("node:assert/strict");
const { categoryForEvent, labelForEvent, filterEvents, summarizeEvent } = require("../core/eventInspector");
test("event inspector categorizes known combat events and unknown events safely", () => {
  assert.equal(categoryForEvent("DamageApplied"), "damage");
  assert.equal(categoryForEvent("StatusApplied"), "effects");
  assert.equal(categoryForEvent("TurnStarted"), "state");
  assert.equal(categoryForEvent("FutureEvent"), "other");
  assert.equal(labelForEvent("FutureEvent"), "Future Event");
});
test("event filtering returns matching categories and safely handles non-arrays", () => {
  const events = [{ type: "DamageApplied" }, { type: "StatusApplied" }, { type: "TurnStarted" }];
  assert.deepEqual(filterEvents(events, "effects"), [events[1]]);
  assert.equal(filterEvents(null).length, 0);
});
test("event summaries expose readable core details without mutating payload", () => {
  const event = { type: "DamageApplied", sourceId: "a", targetId: "b", hpLoss: 14, absorbedAmount: 3, kind: "mastery" };
  const summary = summarizeEvent(event);
  assert.equal(summary.label, "Damage applied");
  assert.equal(summary.actor, "a");
  assert.ok(summary.details.includes("HP loss: 14"));
  assert.ok(summary.details.includes("shield absorbed: 3"));
  assert.deepEqual(event, { type: "DamageApplied", sourceId: "a", targetId: "b", hpLoss: 14, absorbedAmount: 3, kind: "mastery" });
});
