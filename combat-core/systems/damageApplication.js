const { absorbDamage } = require("./shields.js");

// damageType ("Physical" or a mastery type such as "Plasma") lets adaptive shields
// adapt to what they absorb; leave it out for typeless damage.
function applyDamage(target, amount, say, onIncapacitated = () => {}, damageType = null) {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new RangeError("Damage amount must be a finite, non-negative number.");
  }
  if (!target || !Array.isArray(target.shields)) throw new TypeError("Damage target must have a shields array.");
  const shieldBefore = target.shields.reduce((sum, shield) => sum + shield.value, 0);
  const remaining = absorbDamage(target, amount, damageType, (type, resistance) => {
    say(`${target.name}'s Adaptive Barrier adapts to ${type} damage (+${resistance}% resistance).`);
  });
  const absorbedAmount = Math.max(0, Math.min(amount, shieldBefore - target.shields.reduce((sum, shield) => sum + shield.value, 0)));
  target.hp = Math.max(0, target.hp - remaining);
  // A fraction of 1 HP renders as an empty bar, so it counts as 0.
  if (target.hp < 1) target.hp = 0;
  if (target.hp <= 0 && target.alive) {
    const defeatStatuses = { ...target.statuses };
    target.alive = false;
    target.statuses = {};
    target.shields = [];
    say(`${target.name} is incapacitated!`);
    onIncapacitated(target, defeatStatuses, { requestedAmount: amount, remainingDamage: remaining, absorbedAmount });
  }
  return remaining;
}

function heal(target, amount) {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new RangeError("Healing amount must be a finite, non-negative number.");
  }
  if (!target.alive) return 0;
  const before = target.hp;
  // Temporary max-HP bonuses may expire before the next heal. Never let a
  // healing action lower current HP merely because it is above the new cap.
  const maxHp = Number.isFinite(target.stats?.HP) ? target.stats.HP : before;
  target.hp = Math.max(before, Math.min(maxHp, before + amount));
  return target.hp - before;
}

module.exports = { applyDamage, heal };
