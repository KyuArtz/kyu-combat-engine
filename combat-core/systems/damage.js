function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function nonNegativeFinite(value, label) {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${label} must be a finite, non-negative number.`);
  }
  return value;
}

function defensiveMultiplier(value, label) {
  const defense = Number.isFinite(value) ? Math.max(0, value) : 0;
  return 100 / (100 + defense);
}

function rollCritical(attacker, target, effectiveStat, random, canCrit, bonus = 0) {
  if (!canCrit) return false;
  const rawChance = effectiveStat(attacker, "CritRate") + bonus +
    (target.statuses?.tacticalMark ? (attacker.statuses?.fullSpectrumCrit?.critVsMarked || 0) : 0);
  const passiveCritBonus = (attacker.passive?.critRateVsStatuses || []).some((statusId) => target.statuses?.[statusId]) ? 10 : 0;
  const critResistance = Math.max(0, ...Object.values(target.statuses || {}).map((status) =>
    Number(status.critResistance) || 0));
  const chance = clamp(Number.isFinite(rawChance + passiveCritBonus - critResistance)
    ? rawChance + passiveCritBonus - critResistance : 0, 0, 100);
  const roll = random();
  if (!Number.isFinite(roll) || roll < 0 || roll >= 1) {
    throw new RangeError("random() must return a finite number in [0, 1).");
  }
  return Boolean(canCrit && roll * 100 < chance);
}

function targetedPenetration(attacker, target) {
  const rule = attacker.passive?.targetedDamageBonus;
  const matchesTarget = rule && [
    rule.targetFlag,
    rule.transientTargetFlag,
  ].some((flag) => flag && attacker.passiveFlags?.[flag] === target.id);
  return matchesTarget ? Number(rule.penetrationPercent) || 0 : 0;
}

function priorityPercentMultiplier(statuses, field, attackerFaction = null, passiveValue = 0) {
  const values = Object.values(statuses || {})
    .filter((status) => !status.damageTakenFaction || status.damageTakenFaction === attackerFaction)
    .map((status) => status[field] * (status.stackable && Number.isInteger(status.stacks) && status.stacks > 0 ? status.stacks : 1))
    .filter(Number.isFinite);
  if (Number.isFinite(passiveValue) && passiveValue !== 0) values.push(passiveValue);
  const positive = values.filter((value) => value > 0);
  const negative = values.filter((value) => value < 0);
  const strongestPositive = positive.length ? Math.max(...positive) : 0;
  const strongestNegative = negative.length ? Math.min(...negative) : 0;
  return Math.max(0, 1 + (strongestPositive + strongestNegative) / 100);
}

function markMultiplier(target, attacker) {
  return priorityPercentMultiplier(
    target.statuses,
    "damageTakenPercent",
    attacker?.faction || null,
    target.passive?.damageTakenPercent || 0,
  );
}

function damageDealtMultiplier(attacker) {
  return priorityPercentMultiplier(attacker.statuses, "damageDealtPercent");
}

function criticalDamageMultiplier(attacker, target, bonus = 0) {
  const passiveBonus = Math.max(0, ...Object.values(attacker.statuses || {}).map((status) =>
    Number(status.critDamageBonus) || 0));
  const conditionalBonus = Math.max(0, ...Object.values(target.statuses || {}).map((status) =>
    status.sourceId === attacker.id ? Number(status.critDamageBonusAgainstSource) || 0 : 0));
  return Math.max(1, 1.5 + (passiveBonus + conditionalBonus + bonus) / 100);
}

function conditionalDamageDealtMultiplier(attacker, target, damageType) {
  const values = (attacker?.passive?.conditionalDamageMods || [])
    .filter((modifier) => modifier.damageType === damageType && target?.statuses?.[modifier.targetStatus])
    .map((modifier) => modifier.percent)
    .filter(Number.isFinite);
  if (!values.length) return 1;
  const positive = values.filter((value) => value > 0);
  const negative = values.filter((value) => value < 0);
  const strongestPositive = positive.length ? Math.max(...positive) : 0;
  const strongestNegative = negative.length ? Math.min(...negative) : 0;
  return Math.max(0, 1 + (strongestPositive + strongestNegative) / 100);
}

function mitigateReflectedDamage(target, amount, damageType, effectiveStat, attacker = null) {
  const defenseStat = damageType === "Physical" ? "DEF" : "RES";
  nonNegativeFinite(amount, "Reflected damage");
  let damage = amount * defensiveMultiplier(effectiveStat(target, defenseStat), defenseStat);
  if (damageType !== "Physical") {
    damage *= 1 - clamp(target.stats.masteryResistance?.[damageType] || 0, 0, 100) / 100;
  }
  damage *= resistanceMultiplier(target, damageType);
  damage *= markMultiplier(target, attacker);
  return Math.max(1, Math.floor(damage));
}

// Resistance resolution supports legacy single-channel statuses, optional multi-channel
// filters, and universal resistance statuses. Adaptive Barrier remains a separate source.
function resistanceMultiplier(target, damageType) {
  const adaptive = target.statuses?.adaptiveResistance;
  const resistances = Object.values(target.statuses || {})
    .filter((status) => {
      if (!status || !Number.isFinite(status.resistancePercent)) return false;
      if (status.resistanceType && status.resistanceType !== damageType) return false;
      if (status.damageTypes !== undefined) {
        if (!Array.isArray(status.damageTypes) || !status.damageTypes.includes(damageType)) return false;
      }
      return true;
    })
    .map((status) => status.resistancePercent * (status.stackable && Number.isInteger(status.stacks) && status.stacks > 0 ? status.stacks : 1));
  if (adaptive?.damageType === damageType && Number.isFinite(adaptive.amount)) {
    resistances.push(adaptive.amount);
  }
  const strongest = resistances.length ? Math.max(...resistances) : 0;
  return Math.max(0, 1 - clamp(strongest, 0, 100) / 100);
}

function calculatePhysicalDamage(
  attacker,
  target,
  effectiveStat,
  power = 1,
  canCrit = true,
  random = Math.random,
  critRateBonus = 0,
  critDamageBonus = 0,
) {
  nonNegativeFinite(power, "Physical power");
  let raw = Math.max(0, effectiveStat(attacker, "ATK")) * power * damageDealtMultiplier(attacker) * conditionalDamageDealtMultiplier(attacker, target, "Physical");
  const crit = rollCritical(attacker, target, effectiveStat, random, canCrit, critRateBonus);
  if (crit) raw *= criticalDamageMultiplier(attacker, target, critDamageBonus);
  const passivePenetration = targetedPenetration(attacker, target);
  const physicalPenetration = Math.max(passivePenetration, ...Object.values(attacker.statuses || {}).map((status) =>
    Number(status.physicalDefensePenetration) || 0));
  const passiveDefenseBonus = target._singleTargetDefenseActive ? Math.max(0, target.passive?.singleTargetDefensePercent || 0) : 0;
  const effectiveDefense = Math.max(0, effectiveStat(target, "DEF") * (1 + passiveDefenseBonus / 100) * (1 - clamp(physicalPenetration, 0, 90) / 100));
  raw *= defensiveMultiplier(effectiveDefense, "DEF");
  raw *= resistanceMultiplier(target, "Physical");
  raw *= markMultiplier(target, attacker);
  return { damage: Math.max(1, Math.floor(raw)), crit };
}

function calculateMasteryDamage(
  attacker,
  target,
  type,
  effectiveStat,
  power = 1,
  canCrit = true,
  random = Math.random,
  scalingStat = "MPow",
  critRateBonus = 0,
  critDamageBonus = 0,
  resPenetrationBonus = 0,
) {
  nonNegativeFinite(power, "Mastery power");
  if (typeof type !== "string" || !type) throw new TypeError("Mastery damage type must be a non-empty string.");
  let raw =
    Math.max(0, effectiveStat(attacker, scalingStat)) *
    power *
    damageDealtMultiplier(attacker) *
    conditionalDamageDealtMultiplier(attacker, target, type) *
    (1 + (attacker.stats.masteryBonus?.[type] || 0) / 100);
  const crit = rollCritical(attacker, target, effectiveStat, random, canCrit, critRateBonus);
  if (crit) raw *= criticalDamageMultiplier(attacker, target, critDamageBonus);
  const statusPenetration = Math.max(0, ...Object.values(attacker.statuses || {}).map((status) =>
    Number(status.resPenetrationPercent) || 0));
  const flagPenetration = attacker.passiveFlags?.oblivionForm ? 20 : (attacker.passiveFlags?.nextElementPenetration ? 15 : 0);
  const passivePenetration = targetedPenetration(attacker, target);
  const penetration = clamp(Math.max(statusPenetration, flagPenetration, passivePenetration, resPenetrationBonus), 0, 90);
  const passiveDefenseBonus = target._singleTargetDefenseActive ? Math.max(0, target.passive?.singleTargetDefensePercent || 0) : 0;
  const effectiveResistance = Math.max(0, effectiveStat(target, "RES") * (1 + passiveDefenseBonus / 100) * (1 - penetration / 100));
  raw *= defensiveMultiplier(effectiveResistance, "RES");
  raw *=
    1 -
    clamp(target.stats.masteryResistance?.[type] || 0, 0, 100) / 100;
  raw *= resistanceMultiplier(target, type);
  raw *= markMultiplier(target, attacker);
  return { damage: Math.max(1, Math.floor(raw)), crit };
}

module.exports = { calculatePhysicalDamage, calculateMasteryDamage, mitigateReflectedDamage, conditionalDamageDealtMultiplier };