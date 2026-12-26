// Shared cleanse ranking keeps tactical AI decisions and effect execution aligned.
// Higher tiers represent more urgent combat impact; ties are resolved by severity,
// remaining duration, then stable status ID so insertion order never decides.
function getStatusCleansePriority(status) {
  if (!status || !(status.debuff || (Number.isFinite(status.amount) && status.amount < 0))) return 0;
  if (status.skipAction || status.control || status.delayCR > 0) return 100;
  if (status.dotDamage > 0 && typeof status.damageType === "string") return 75;
  if (status.stat && Number.isFinite(status.amount) && status.amount < 0) return 55;
  if (status.damageTakenPercent > 0 || status.evasionPenalty > 0 || status.accuracyPenalty > 0) return 50;
  return 30;
}

function getCleanseSeverity(status) {
  const duration = Number.isFinite(status?.turns) && status.turns > 0 ? status.turns : 1;
  const magnitude = Math.max(
    status?.skipAction ? 1000 : 0,
    status?.control ? 500 : 0,
    Number.isFinite(status?.delayCR) ? Math.abs(status.delayCR) : 0,
    Number.isFinite(status?.dotDamage) ? Math.max(0, status.dotDamage) : 0,
    Number.isFinite(status?.amount) ? Math.abs(status.amount) : 0,
    Number.isFinite(status?.damageTakenPercent) ? Math.max(0, status.damageTakenPercent) : 0,
    Number.isFinite(status?.evasionPenalty) ? Math.max(0, status.evasionPenalty) : 0,
    Number.isFinite(status?.accuracyPenalty) ? Math.max(0, status.accuracyPenalty) : 0,
  );
  return magnitude * duration;
}

function getHighestPriorityCleanseEntry(statuses = {}) {
  return Object.entries(statuses || {})
    .map(([statusId, status]) => ({
      statusId,
      status,
      priority: getStatusCleansePriority(status),
      severity: getCleanseSeverity(status),
    }))
    .filter((entry) => entry.priority > 0)
    .sort((a, b) =>
      b.priority - a.priority ||
      b.severity - a.severity ||
      (Number(b.status?.turns) || 0) - (Number(a.status?.turns) || 0) ||
      a.statusId.localeCompare(b.statusId),
    )
    .map(({ statusId, status }) => [statusId, status])[0] || null;
}

function addStatus(target, key, data) {
  if (!target || typeof target !== "object") throw new TypeError("Status target is required.");
  if (typeof key !== "string" || !key.trim()) throw new TypeError("Status ID must be a non-empty string.");
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new TypeError("Status data must be an object.");
  if (data.turns !== undefined && (!Number.isInteger(data.turns) || data.turns < 1)) {
    throw new RangeError("Status turns must be a positive integer when specified.");
  }
  if (data.stackable !== undefined && typeof data.stackable !== "boolean") {
    throw new TypeError("Status stackable must be a boolean when specified.");
  }
  if (data.dotDamage !== undefined && (!Number.isFinite(data.dotDamage) || data.dotDamage < 0)) {
    throw new RangeError("Status dotDamage must be a finite, non-negative number.");
  }
  if (!target.alive) return false;
  if (!target.statuses || typeof target.statuses !== "object" || Array.isArray(target.statuses)) target.statuses = {};
  const immunities = [
    ...(target.passive?.immunities || []),
    ...Object.values(target.statuses).flatMap((status) => Array.isArray(status.immunities) ? status.immunities : []),
  ];
  const actionDelay = Boolean(data.skipAction || data.skipTurn || (Number.isFinite(data.delayCR) && data.delayCR > 0) || ["stagger", "staggered", "system_lock"].includes(key));
  const displacement = Boolean(data.displacement || data.forceMove || ["displacement", "knockback", "forced_move"].includes(key));
  if (immunities.includes(key) || (actionDelay && immunities.includes("action_delay")) || (displacement && immunities.includes("displacement"))) return false;
  // Stagger delays readiness rather than deleting the actor's next action.
  // Reapplication refreshes the marker but never pushes CR back a second time.
  if (key === "staggered" && !target.statuses.staggered && Number.isFinite(data.delayCR) && data.delayCR > 0) {
    target.cr = (Number.isFinite(target.cr) ? target.cr : 0) - data.delayCR;
  }
  const existing = target.statuses[key];
  let next = { ...data };
  const strengthFields = [
    "amount", "stat", "damageTakenPercent", "damageDealtPercent", "damageReflectionPercent",
    "evasionPenalty", "hotPercentMaxHP", "nextAttackDamagePercent", "nextSkillDamagePercent",
    "nextSkillPowerAdd", "shieldPercent", "resistancePercent",
  ];
  if (existing) {
    // Ordinary statuses refresh duration without silently changing potency.
    // Stackable statuses retain one potency and track each stack's lifetime.
    for (const field of strengthFields) {
      if (existing[field] !== undefined && next[field] !== undefined) next[field] = existing[field];
    }
    // Reapplying the same DoT refreshes duration, but the stronger tick wins.
    // Keep attribution tied to the actor whose stronger DoT is still active.
    if (Number.isFinite(existing.dotDamage) && Number.isFinite(next.dotDamage) && existing.dotDamage >= next.dotDamage) {
      for (const field of ["dotDamage", "damageType", "sourceId", "sourceSide", "turnStart"]) {
        if (existing[field] !== undefined) next[field] = existing[field];
      }
    }
  }
  if (data.stackable || existing?.stackable) {
    next.stackable = true;
    const previousDurations = Array.isArray(existing?.stackDurations)
      ? existing.stackDurations
      : (Number.isInteger(existing?.turns) && existing.turns > 0 ? [existing.turns] : []);
    const incomingDurations = Array.isArray(data.stackDurations)
      ? data.stackDurations
      : (Number.isInteger(data.turns) && data.turns > 0 ? [data.turns] : []);
    if (incomingDurations.some((duration) => !Number.isInteger(duration) || duration < 1)) {
      throw new RangeError("Stack durations must contain positive integers.");
    }
    const maxStacks = Number.isInteger(data.maxStacks) && data.maxStacks > 0 ? data.maxStacks : Infinity;
    const stackDurations = [...previousDurations, ...incomingDurations].slice(-maxStacks);
    if (stackDurations.length) {
      next.stackDurations = stackDurations;
      next.stacks = stackDurations.length;
      next.turns = Math.max(...stackDurations);
    }
  }
  target.statuses[key] = {
    ...(existing || {}),
    ...next,
    ...(target._isTakingTurn ? { appliedDuringCurrentTurn: true } : {}),
  };
  return true;
}

function matchesModifierCondition(actor, condition = {}) {
  if (condition.flag && Boolean(actor.passiveFlags?.[condition.flag]) !== Boolean(condition.equals)) return false;
  for (const item of condition.andFlags || []) {
    if (Boolean(actor.passiveFlags?.[item.flag] ?? actor[item.flag]) !== Boolean(item.equals)) return false;
  }
  return true;
}

function effectiveStat(state, actor, stat) {
  const positive = [];
  const negative = [];
  const isPointsStat = stat === "Evasion";
  const addModifier = (amount) => {
    if (!Number.isFinite(amount) || amount === 0) return;
    (amount > 0 ? positive : negative).push(amount);
  };

  for (const effect of Object.values(actor.statuses || {})) {
    const stackCount = effect.stackable && Number.isInteger(effect.stacks) && effect.stacks > 0 ? effect.stacks : 1;
    if (effect.stat === stat) addModifier(effect.amount * stackCount);
    // Evasion penalties are point reductions and share the same priority rule
    // as explicit Evasion buffs/debuffs.
    if (stat === "Evasion" && Number.isFinite(effect.evasionPenalty)) {
      addModifier(-Math.abs(effect.evasionPenalty) * stackCount);
    }
  }

  // Passive stat modifiers follow the same global priority rule as status modifiers.
  for (const mod of (actor.passive && actor.passive.statMods) || []) {
    if (mod.stat !== stat) continue;
    if (mod.timerKey && !(actor.passiveTimers?.[mod.timerKey] > 0)) continue;
    if (mod.when && !matchesModifierCondition(actor, mod.when)) continue;
    if (mod.points !== undefined) addModifier(mod.points);
    else if (mod.percent !== undefined) addModifier(mod.percent);
  }

  const strongestPositive = positive.length ? Math.max(...positive) : 0;
  const strongestNegative = negative.length ? Math.min(...negative) : 0;
  const netModifier = strongestPositive + strongestNegative;
  let value = actor.stats[stat] || 0;
  if (isPointsStat) value += netModifier;
  else value *= 1 + netModifier / 100;
  return Math.floor(Math.max(0, value));
}

function processTurnStartStatuses(actor, { applyDamage, say, state }) {
  if (!actor?.alive) return;
  for (const status of Object.values(actor.statuses || {})) {
    const tick = status.turnStart;
    if (!tick || typeof tick !== "object") continue;
    const baseAmount = status[tick.damageField];
    const stacks = status.stackable && Number.isInteger(status.stacks) && status.stacks > 0 ? status.stacks : 1;
    const amount = baseAmount * stacks;
    const damageType = status[tick.damageTypeField];
    if (!Number.isFinite(amount) || amount <= 0 || typeof damageType !== "string") continue;
    const sourceActors = [
      ...(state?.actors || []),
      ...(state?.party?.roster || []),
      ...(state?.enemyParty?.roster || []),
    ];
    const sourceActor = status.sourceId
      ? sourceActors.find((unit) => unit.id === status.sourceId && (!status.sourceSide || unit.side === status.sourceSide)) || null
      : null;
    applyDamage(actor, amount, damageType, sourceActor, { kind: "dot" });
    if (tick.message) {
      say(tick.message
        .replaceAll("{actor}", actor.name)
        .replaceAll("{damage}", String(amount))
        .replaceAll("{damageType}", damageType));
    }
    // Once a DoT incapacitates its target, later simultaneous ticks cannot
    // deal additional damage to an already-defeated unit.
    if (!actor.alive) break;
  }
}


function processTurnStartStatusRefreshes(actor) {
  if (!actor?.alive) return;
  for (const status of Object.values(actor.statuses || {})) {
    const refresh = status.turnStartRefresh;
    if (!refresh || typeof refresh !== "object") continue;
    const baseAmount = status[refresh.baseAmountField];
    const conditionalAmount = status[refresh.conditionalAmountField];
    const thresholdPercent = status[refresh.hpThresholdPercentField];
    if (!Number.isFinite(baseAmount) || !Number.isFinite(thresholdPercent)) continue;
    const bonus = Number.isFinite(conditionalAmount) ? conditionalAmount : 0;
    status[refresh.amountField] = baseAmount + (actor.hp / actor.stats.HP > thresholdPercent / 100 ? bonus : 0);
  }
}

const UNIT_DEFEATED_STATUS_REACTIONS = Object.freeze({
  restoreMpToLivingAllies(status, reaction, context) {
    const { alive, state } = context;
    if (typeof alive !== "function" || !state) throw new Error("restoreMpToLivingAllies requires alive() and state");
    for (const ally of alive(state, reaction.side || "ally").filter((member) => !reaction.excludeSummons || !member.summon)) {
      const amount = Math.floor((ally.stats.MP * reaction.percentMaxMP) / 100);
      ally.mp = Math.min(ally.stats.MP, ally.mp + amount);
    }
  },
});

function processUnitDefeatedStatusReactions(unit, statuses = {}, context = {}) {
  for (const status of Object.values(statuses)) {
    const reaction = status?.onUnitDefeated;
    if (!reaction || typeof reaction !== "object") continue;
    if (reaction.once && status.defeatReactionClaimed) continue;
    const handler = UNIT_DEFEATED_STATUS_REACTIONS[reaction.handler];
    if (!handler) throw new Error(`Unknown unit-defeated status reaction: ${reaction.handler}`);
    handler(status, reaction, context, unit);
    if (reaction.once) status.defeatReactionClaimed = true;
  }
}

function expireTurnStartStatuses(actor) {
  if (!actor?.alive) return;
  for (const [key, effect] of Object.entries(actor.statuses || {})) {
    if (effect.expireAtTurnStart) delete actor.statuses[key];
  }
}

function tickStatuses(actor) {
  for (const key of Object.keys(actor.statuses)) {
    const effect = actor.statuses[key];
    if (effect.appliedDuringCurrentTurn) {
      delete effect.appliedDuringCurrentTurn;
      continue;
    }
    if (Array.isArray(effect.stackDurations)) {
      effect.stackDurations = effect.stackDurations
        .map((duration) => duration - 1)
        .filter((duration) => duration > 0);
      effect.stacks = effect.stackDurations.length;
      effect.turns = effect.stackDurations.length ? Math.max(...effect.stackDurations) : 0;
      if (!effect.stackDurations.length) delete actor.statuses[key];
      continue;
    }
    if (!Number.isFinite(effect.turns)) continue;
    effect.turns--;
    if (effect.turns <= 0) delete actor.statuses[key];
  }
}

function consumeNextAttackDamageModifier(actor) {
  const candidates = Object.entries(actor?.statuses || {})
    .filter(([, status]) => Number.isFinite(status.nextAttackDamagePercent) && status.nextAttackDamagePercent > 0)
    .sort((left, right) => right[1].nextAttackDamagePercent - left[1].nextAttackDamagePercent);
  if (!candidates.length) return 0;
  const [statusId, status] = candidates[0];
  delete actor.statuses[statusId];
  return status.nextAttackDamagePercent;
}


function consumeNextSkillDamageModifier(actor, skillKey, damageType) {
  const candidates = Object.entries(actor?.statuses || {})
    .filter(([, status]) => Number.isFinite(status.nextSkillDamagePercent) && status.nextSkillDamagePercent > 0 &&
      (!status.skillKey || status.skillKey === skillKey) &&
      (!status.damageType || status.damageType === damageType))
    .sort((left, right) => right[1].nextSkillDamagePercent - left[1].nextSkillDamagePercent);
  if (!candidates.length) return 0;
  // Multiple one-use bonuses that qualify for this skill obey the global
  // strongest-modifier rule. All triggered one-use tokens are consumed together.
  const strongest = candidates[0][1].nextSkillDamagePercent;
  for (const [statusId] of candidates) delete actor.statuses[statusId];
  return strongest;
}

function consumeNextSkillPowerModifier(actor, skillKey, damageType, scalingStat = "MPow") {
  const candidates = Object.entries(actor?.statuses || {})
    .filter(([, status]) => Number.isFinite(status.nextSkillPowerAdd) && status.nextSkillPowerAdd > 0 &&
      (!status.skillKey || status.skillKey === skillKey) &&
      (!status.damageType || status.damageType === damageType) &&
      (!status.scalingStat || status.scalingStat === scalingStat))
    .sort((left, right) => right[1].nextSkillPowerAdd - left[1].nextSkillPowerAdd);
  if (!candidates.length) return 0;
  const strongest = candidates[0][1].nextSkillPowerAdd;
  // One-use power modifiers obey strongest-value priority and are consumed together.
  for (const [statusId] of candidates) delete actor.statuses[statusId];
  return strongest;
}

function incomingAttackModifier(target, type) {
  return (target.passive?.incomingAttackMods || []).reduce((total, mod) => total + (mod.type === type ? mod.points || 0 : 0), 0);
}

module.exports = { addStatus, getStatusCleansePriority, getCleanseSeverity, getHighestPriorityCleanseEntry, matchesModifierCondition, effectiveStat, incomingAttackModifier, processTurnStartStatuses, processTurnStartStatusRefreshes, processUnitDefeatedStatusReactions, expireTurnStartStatuses, tickStatuses, consumeNextAttackDamageModifier, consumeNextSkillDamageModifier, consumeNextSkillPowerModifier };