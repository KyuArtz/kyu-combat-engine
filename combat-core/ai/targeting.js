const { getActiveTaunter, hasActiveTaunt } = require("../systems/targetingRules.js");
const { calculatePhysicalDamage } = require("../systems/damage.js");

// Role priorities are applied to profile-authored role labels. Positive values are
// high-value targets; negative values favor durable front-line units less often.
const ROLE_PRIORITY = Object.freeze({
  medic: 15, healer: 15, support: 10, tactician: 8, mage: 7, marksman: 6,
  archer: 6, ranger: 6, assassin: 5, sniper: 5, vanguard: -4, guardian: -5,
  tank: -5, knight: -3, warrior: -2, brawler: -2,
});

function hpRatio(actor) {
  const maxHp = actor?.stats?.HP;
  if (!Number.isFinite(maxHp) || maxHp <= 0 || !Number.isFinite(actor.hp)) return 1;
  return Math.max(0, Math.min(1, actor.hp / maxHp));
}

function finiteStat(actor, key) {
  const value = actor?.stats?.[key];
  return Number.isFinite(value) ? value : 0;
}

// Role keywords are matched against free-text roles ("Field Medic", "Warrior / Assassin").
// Positive = worth removing early, negative = durable and a poor first pick. Matches add up.
const ROLE_KEYWORDS = Object.freeze([
  [/medic|healer|support|cleric|priest|weaver|tactician/i, 9],
  [/mage|marksman|archer|ranger|assassin|stalker|sniper/i, 5],
  [/vanguard|juggernaut|tank|guardian|knight|warrior|brawler/i, -4],
]);

function rolePriority(role) {
  const text = String(role || "");
  return ROLE_KEYWORDS.reduce((sum, [pattern, weight]) => sum + (pattern.test(text) ? weight : 0), 0);
}

function declaredRolePriority(role) {
  const text = String(role || "");
  return Object.entries(ROLE_PRIORITY).reduce((sum, [key, weight]) =>
    sum + (new RegExp(`\\b${key}\\b`, "i").test(text) ? weight : 0), 0);
}

// Rough single-hit estimate used only to spot kills; it never changes combat itself.
function estimateHit(actor, target) {
  try {
    if (finiteStat(actor, "ATK") >= finiteStat(actor, "MPow")) {
      return calculatePhysicalDamage(actor, target, (unit, key) => finiteStat(unit, key), 1, false, () => 1).damage;
    }
  } catch (_) { /* fall back to the rough mastery estimate below */ }
  return finiteStat(actor, "MPow") * (100 / (100 + finiteStat(target, "RES")));
}

const SMART_WEIGHTS = Object.freeze({ missingHp: 40, lethal: 45, threat: 8, recent: 6, temperature: 16 });

function scoreTargets(actor, targets, memory = {}) {
  const maxThreat = Math.max(1, ...targets.map((t) => finiteStat(t, "ATK") + finiteStat(t, "MPow")));
  return targets.map((target) => {
    const parts = {
      missingHp: (1 - hpRatio(target)) * SMART_WEIGHTS.missingHp,
      lethal: estimateHit(actor, target) >= target.hp ? SMART_WEIGHTS.lethal : 0,
      threat: ((finiteStat(target, "ATK") + finiteStat(target, "MPow")) / maxThreat) * SMART_WEIGHTS.threat,
      role: rolePriority(target.role),
      // Variety: each of the last few enemy picks that hit this target makes it slightly less attractive.
      recent: -SMART_WEIGHTS.recent * (memory.recent || []).filter((id) => id === target.id).length,
    };
    return { target, parts, score: Object.values(parts).reduce((a, b) => a + b, 0) };
  });
}

// Score every target, then pick with a softmax draw: clear leaders (kills, wounded, squishy)
// win almost every time, while near-ties spread out instead of always hitting formation slot 0.
function smartTarget(actor, targets, random, memory) {
  const scored = scoreTargets(actor, targets, memory);
  const best = Math.max(...scored.map((entry) => entry.score));
  const weights = scored.map((entry) => Math.exp((entry.score - best) / SMART_WEIGHTS.temperature));
  const total = weights.reduce((a, b) => a + b, 0);
  // Explanation for the event log / lab UI: top candidates with their odds and non-zero score parts.
  memory.lastExplain = {
    strategy: "smart",
    candidates: scored
      .map((entry, index) => ({
        id: entry.target.id,
        score: Math.round(entry.score * 10) / 10,
        chance: Math.round((100 * weights[index]) / total),
        reasons: Object.fromEntries(Object.entries(entry.parts).filter(([, v]) => v !== 0).map(([k, v]) => [k, Math.round(v * 10) / 10])),
      }))
      .sort((a, b) => b.chance - a.chance || b.score - a.score)
      .slice(0, 5),
  };
  let roll = random() * total;
  for (const [index, weight] of weights.entries()) {
    roll -= weight;
    if (roll <= 0) return scored[index].target;
  }
  return scored.at(-1).target;
}

function enemyTarget(state, actor, alive, random = Math.random, memory = {}) {
  const targets = alive(state, "ally").filter((target) => target?.alive && (!target.summon || target.targetableByEnemy) &&
    !Object.values(target.statuses || {}).some((status) => status?.untargetable));
  if (!targets.length) return null;
  memory.lastExplain = { strategy: actor.targetSelection || "smart", candidates: [] };
  // Shared payload-based Taunt lookup: longest duration wins; ties keep formation order.
  const taunter = getActiveTaunter(targets);
  if (taunter) {
    memory.lastExplain = { strategy: "taunt", candidates: [] };
    return taunter;
  }

  switch (actor.targetSelection || "smart") {
    case "smart": {
      const chosen = smartTarget(actor, targets, random, memory);
      memory.recent = [...(memory.recent || []), chosen.id].slice(-3);
      return chosen;
    }
    case "frontline":
      return targets[0];
    case "supportPriority": {
      return targets.reduce((best, current) => {
        const bestScore = declaredRolePriority(best.role) + (1 - hpRatio(best)) * 12;
        const currentScore = declaredRolePriority(current.role) + (1 - hpRatio(current)) * 12;
        return currentScore > bestScore ? current : best;
      });
    }
    case "highestThreat":
      return targets.reduce((best, current) =>
        (finiteStat(current, "ATK") + finiteStat(current, "MPow")) > (finiteStat(best, "ATK") + finiteStat(best, "MPow")) ? current : best);
    case "highestMasteryPower":
      return targets.reduce((best, current) => finiteStat(current, "MPow") > finiteStat(best, "MPow") ? current : best);
    case "weakest":
    default:
      return targets.reduce((weakest, current) =>
        hpRatio(current) < hpRatio(weakest) ? current : weakest);
  }
}

module.exports = { enemyTarget, hasActiveTaunt, scoreTargets, rolePriority };
