"use strict";

const opposite = (side) => side === "ally" ? "enemy" : "ally";

// LOTC-owned summon activations. Shared summon lifecycle timing lives under
// systems/summons and does not depend on these profile-specific effects.
function createLotcSummonHandlers(context) {
  return {
    lotcTreantStrike(summon, rule) {
      const foes = context.alive(context.state, opposite(summon.side)).filter((unit) => !unit.summon);
      const target = foes[0];
      if (!target) return;
      context.hitMastery(summon, target, "Nature", rule.power || 0.65, false, {
        scalingStat: "MPow", kind: "direct", actionType: "summon",
      });
    },
    lotcBloomGolem(summon) {
      const foes = context.alive(context.state, opposite(summon.side)).filter((unit) => !unit.summon);
      if (!foes.length) return;
      const target = foes[Math.floor(context.random() * foes.length)];
      context.hitMastery(summon, target, "Nature", 0.65, false, {
        scalingStat: "MPow", kind: "direct", actionType: "summon",
      });
    },
  };
}

module.exports = { createLotcSummonHandlers };
