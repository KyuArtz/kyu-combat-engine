// Placeholder combatants for engine tests. They are deliberately generic: the
// project ships no characters, so tests build their own minimal actors.
const { makeActor } = require("../characters/actorFactory.js");

const BASE_STATS = Object.freeze({
  HP: 600, MP: 50, ATK: 60, MPow: 40, DEF: 30, RES: 30, SPD: 50,
  CritRate: 5, Evasion: 0,
});

function createTestParty({ side = "ally", count = 3, prefix = side, stats = {} } = {}) {
  return Array.from({ length: count }, (_, index) => makeActor({
    id: `${prefix}-${index + 1}`,
    name: `${prefix[0].toUpperCase()}${prefix.slice(1)} ${index + 1}`,
    side,
    stats: {
      ...BASE_STATS,
      SPD: BASE_STATS.SPD + index, // distinct speeds keep turn order unambiguous
      masteryBonus: {},
      masteryResistance: {},
      ...stats,
    },
  }));
}

module.exports = { createTestParty, BASE_STATS };
