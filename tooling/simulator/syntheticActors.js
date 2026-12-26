"use strict";

// Synthetic stat blocks used by simulator tooling, not shipped profile content.
const { makeActor } = require("../../domain/actors/actorFactory.js");

const BASE_STATS = Object.freeze({
  HP: 600,
  MP: 50,
  ATK: 60,
  MPow: 40,
  DEF: 30,
  RES: 30,
  SPD: 50,
  CritRate: 5,
  Evasion: 0,
});

function createTestParty({ side = "ally", count = 3, prefix = side, stats = {} } = {}) {
  if (!Number.isInteger(count) || count < 0) throw new RangeError("count must be a non-negative integer.");
  return Array.from({ length: count }, (_, index) => makeActor({
    id: `${prefix}-${index + 1}`,
    name: `${prefix[0].toUpperCase()}${prefix.slice(1)} ${index + 1}`,
    side,
    stats: {
      ...BASE_STATS,
      SPD: BASE_STATS.SPD + index,
      masteryBonus: {},
      masteryResistance: {},
      ...stats,
    },
  }));
}

module.exports = { createTestParty, BASE_STATS };
