const test = require("node:test");
const assert = require("node:assert/strict");
const { forecastTurns } = require("../combat-core/systems/turnForecast");
const { createThresholdScheduler } = require("../combat-core/systems/thresholdCombatReadiness");

test("forecast follows scheduler ties and preserves the live state", () => {
  const a = { id: "z", alive: true, cr: 50, speed: 10 };
  const b = { id: "a", alive: true, cr: 50, speed: 10 };
  const state = { actors: [a, b], schedulerTicks: 0, scheduler: { time: 0, tieCursor: 1, readyQueue: [] } };
  const speed = (actor) => actor.speed;
  const before = structuredClone(state);
  const forecast = forecastTurns(state, speed, null, 5);
  assert.deepEqual(state, before);
  const actual = structuredClone(state);
  const scheduler = createThresholdScheduler();
  const ids = [];
  for (let i = 0; i < 5; i++) {
    const actor = scheduler.nextActor(actual, speed);
    ids.push(actor.id);
    scheduler.resetCR(actor);
  }
  assert.deepEqual(forecast.map((actor) => actor.id), ids);
});

test("current actor leads the forecast even with zero speed", () => {
  const current = { id: "current", alive: true, cr: 100, speed: 0 };
  const next = { id: "next", alive: true, cr: 90, speed: 10 };
  const state = { actors: [current, next], scheduler: {
    time: 0, tieCursor: 0, readyQueue: [{ actor: next, readyAt: 0 }]
  } };
  const result = forecastTurns(state, (actor) => actor.speed, current, 3);
  assert.deepEqual(result.map((actor) => actor.id), ["current", "next", "next"]);
  assert.equal(current.cr, 100);
});
