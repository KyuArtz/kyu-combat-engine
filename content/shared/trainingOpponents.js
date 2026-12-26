"use strict";

// Shared stat-block opponents used when a profile has no encounter content yet.
// Profiles and the browser lab use this as their default `opponentFactory`, so
// headless batches, benchmarks and the web UI all fight the same dummies.
const { makeActor } = require("../../domain/actors/actorFactory.js");

const TRAINING_UNITS = [
  { suffix: "alpha", label: "Alpha", stats: { HP: 2600, MP: 0, ATK: 105, MPow: 45, DEF: 85, RES: 80, SPD: 70, CritRate: 5, Evasion: 0 } },
  { suffix: "beta", label: "Beta", stats: { HP: 1250, MP: 0, ATK: 80, MPow: 95, DEF: 45, RES: 100, SPD: 110, CritRate: 8, Evasion: 5 } },
];

function createTrainingOpponents({ side = "enemy" } = {}) {
  return TRAINING_UNITS.map((unit) => makeActor({
    id: `training-unit-${unit.suffix}`,
    name: `Training Unit ${unit.label}`,
    side,
    faction: "training",
    stats: { ...unit.stats },
  }));
}

module.exports = { createTrainingOpponents, TRAINING_UNITS };
