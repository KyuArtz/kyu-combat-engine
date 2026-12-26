function assertCost(cost) {
  if (!Number.isFinite(cost) || cost < 0) {
    throw new RangeError("Skill cost must be a finite, non-negative number.");
  }
}

function assertSkillKey(skill) {
  if (typeof skill !== "string" || !skill.trim()) {
    throw new TypeError("Skill key must be a non-empty string.");
  }
}

function discountFor(actor) {
  // `discount` remains supported for old fixtures; new passives use a flat MP amount.
  const discount = Number(actor.mpDiscount);
  return Number.isFinite(discount) ? Math.max(0, discount) : 0;
}

function actualCost(actor, cost) {
  assertCost(cost);
  const flat = discountFor(actor);
  return Math.max(0, cost - flat - (actor.discount ? Math.ceil(cost * 0.1) : 0));
}

function pay(actor, cost) {
  if (!actor || !Number.isFinite(actor.mp) || actor.mp < 0) {
    throw new TypeError("Actor must have a finite, non-negative MP value.");
  }
  const actual = actualCost(actor, cost);
  if (actor.mp < actual) throw new Error("Not enough MP.");
  actor.mp -= actual;
  actor.discount = false;
  actor.mpDiscount = 0;
  return true;
}

function ready(actor, skill, cost, { ignoreCooldown = false } = {}) {
  assertSkillKey(skill);
  assertCost(cost);
  if (!actor?.alive || !Number.isFinite(actor.mp) || actor.mp < 0) return false;
  const cooldown = actor.cooldowns?.[skill] ?? 0;
  if (!ignoreCooldown && (!Number.isFinite(cooldown) || cooldown > 0)) return false;
  return actor.mp >= actualCost(actor, cost);
}

function tickCooldowns(actor) {
  if (!actor || !actor.cooldowns || typeof actor.cooldowns !== "object") return;
  actor.cooldownFresh ||= {};
  for (const key of Object.keys(actor.cooldowns)) {
    // A cooldown is assigned during the actor's action. The next turn-start
    // must not immediately consume one of its turns; its first decrement is
    // on the following turn-start, after the actor has sat out one full turn.
    if (actor.cooldownFresh[key]) {
      delete actor.cooldownFresh[key];
      continue;
    }
    const cooldown = actor.cooldowns[key];
    actor.cooldowns[key] = Number.isFinite(cooldown) && cooldown > 0
      ? Math.max(0, cooldown - 1)
      : 0;
  }
}

module.exports = { pay, ready, tickCooldowns, actualCost };
