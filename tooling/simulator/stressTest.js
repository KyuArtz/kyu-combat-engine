const { playHeadless } = require("./headless.js");
const { createTestParty } = require("./syntheticActors.js");
const { analyzeBattle, createAnalyticsAccumulator, addBattleAnalytics, finalizeAnalytics } = require("./balanceAnalytics.js");

function finite(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function validateBattleState(state) {
  const issues = [];
  if (!state || !Array.isArray(state.actors)) return ["Battle state has no actors array."];
  const ids = new Set();
  for (const actor of state.actors) {
    if (!actor || typeof actor !== "object" || Array.isArray(actor)) {
      issues.push("Battle contains a non-object actor.");
      continue;
    }
    if (typeof actor.id !== "string" || !actor.id) issues.push("Actor has a missing or invalid id.");
    else if (ids.has(actor.id)) issues.push(`Duplicate actor id: ${actor.id}.`);
    else ids.add(actor.id);
    if (!actor.stats || !finite(actor.stats.HP) || actor.stats.HP <= 0) {
      issues.push(`Actor ${actor.id || "<unknown>"} has invalid max HP.`);
    }
    if (!finite(actor.hp) || actor.hp < 0 || (finite(actor.stats?.HP) && actor.hp > actor.stats.HP)) {
      issues.push(`Actor ${actor.id || "<unknown>"} has invalid HP (${String(actor.hp)}).`);
    }
    if (typeof actor.alive !== "boolean") issues.push(`Actor ${actor.id || "<unknown>"} has invalid alive flag.`);
    if (actor.alive === false && actor.hp > 0) issues.push(`Defeated actor ${actor.id} has positive HP.`);
    if (actor.alive === true && actor.hp <= 0) issues.push(`Living actor ${actor.id} has zero HP.`);
    if (!finite(actor.mp) || actor.mp < 0 || (finite(actor.stats?.MP) && actor.mp > actor.stats.MP)) {
      issues.push(`Actor ${actor.id || "<unknown>"} has invalid MP (${String(actor.mp)}).`);
    }
    if (!actor.statuses || typeof actor.statuses !== "object" || Array.isArray(actor.statuses)) {
      issues.push(`Actor ${actor.id || "<unknown>"} has invalid status storage.`);
    }
    if (!Array.isArray(actor.shields)) issues.push(`Actor ${actor.id || "<unknown>"} has invalid shield storage.`);
    else for (const shield of actor.shields) {
      if (!finite(shield?.value) || shield.value < 0) issues.push(`Actor ${actor.id || "<unknown>"} has an invalid shield.`);
    }
  }
  if (!Number.isInteger(state.round) || state.round < 1) issues.push("Battle has an invalid round counter.");
  if (!state.rng || !Number.isInteger(state.rng.seed) || !Number.isInteger(state.rng.state)) {
    issues.push("Battle has invalid RNG state.");
  }
  return issues;
}

function validateBattleEvents(events, result) {
  const issues = [];
  const history = events?.history;
  if (!Array.isArray(history)) return ["Battle event history is missing."];
  for (let index = 0; index < history.length; index++) {
    const event = history[index];
    if (!event || typeof event !== "object" || Array.isArray(event)) {
      issues.push(`Invalid event entry at index ${index}.`);
      continue;
    }
    if (event.seq !== index + 1) issues.push(`Event sequence is discontinuous at index ${index}.`);
  }
  const validHistory = history.filter((event) => event && typeof event === "object" && !Array.isArray(event));
  const starts = validHistory.filter((event) => event.type === "BattleStarted");
  const ends = validHistory.filter((event) => event.type === "BattleEnded");
  if (starts.length !== 1) issues.push(`Expected exactly one BattleStarted event; received ${starts.length}.`);
  if (ends.length !== 1) issues.push(`Expected exactly one BattleEnded event; received ${ends.length}.`);
  else if (ends[0].result !== result) issues.push(`BattleEnded result (${ends[0].result}) does not match returned result (${result}).`);
  return issues;
}

function stableBattleSignature(battle) {
  return JSON.stringify({
    result: battle.result,
    rounds: battle.rounds,
    events: battle.events.history,
    actors: battle.state.actors.map((actor) => ({
      id: actor.id, side: actor.side, hp: actor.hp, mp: actor.mp, alive: actor.alive,
      statuses: actor.statuses, shields: actor.shields, cooldowns: actor.cooldowns,
    })),
    rng: battle.state.rng,
  });
}

function summarizeBattle(battle) {
  const history = battle.events.history;
  const count = (type) => history.filter((event) => event.type === type).length;
  const damage = history.filter((event) => event.type === "DamageApplied");
  const heals = history.filter((event) => event.type === "Healed");
  return {
    seed: battle.state.rng.seed,
    result: battle.result,
    rounds: battle.rounds,
    turns: count("TurnEnded"),
    damageEvents: damage.length,
    hpDamage: damage.reduce((sum, event) => sum + (finite(event.hpLoss) ? event.hpLoss : 0), 0),
    shieldAbsorbed: damage.reduce((sum, event) => sum + (finite(event.absorbedAmount) ? event.absorbedAmount : 0), 0),
    healing: heals.reduce((sum, event) => sum + (finite(event.healed) ? event.healed : 0), 0),
    skillsUsed: count("SkillUsed"),
    basicAttacks: count("BasicAttackUsed"),
    deaths: count("ActorDied"),
    statusApplications: count("StatusApplied"),
    rejectedDecisions: count("DecisionRejected"),
    damageBySide: damage.reduce((result, event) => {
      const side = event.sourceSide === "ally" || event.sourceSide === "enemy" ? event.sourceSide : "unknown";
      result[side] = (result[side] || 0) + (finite(event.hpLoss) ? event.hpLoss : 0);
      return result;
    }, {}),
    skillUsage: history.filter((event) => event.type === "SkillUsed").reduce((result, event) => {
      const key = event.skillKey || "unknown";
      result[key] = (result[key] || 0) + 1;
      return result;
    }, {}),
    actors: battle.state.actors.map((actor) => ({ id: actor.id, side: actor.side, hp: actor.hp, alive: actor.alive })),
  };
}

/**
 * Run reproducible headless battles and produce a machine-readable balance report.
 * Factories must return fresh actor instances on every invocation.
 */
async function runStressTest({
  battles = 1000,
  startSeed = 1,
  maxTurnsPerBattle = 1000,
  verifyEvery = 10,
  partyFactory = ({ side }) => createTestParty({ side, count: 3 }),
  opponentFactory = ({ side }) => createTestParty({ side, count: 3 }),
  maxActive = 3,
  policy = "basic",
  policySeed = 1,
  includeBattleSummaries = false,
} = {}) {
  if (!Number.isInteger(battles) || battles < 1 || battles > 100000) {
    throw new RangeError("battles must be an integer between 1 and 100000.");
  }
  if (!Number.isInteger(startSeed) || !Number.isInteger(startSeed + battles - 1)) {
    throw new TypeError("startSeed and the final seed must be integers.");
  }
  if (!Number.isInteger(maxTurnsPerBattle) || maxTurnsPerBattle < 1) {
    throw new RangeError("maxTurnsPerBattle must be a positive integer.");
  }
  if (!Number.isInteger(verifyEvery) || verifyEvery < 0) {
    throw new RangeError("verifyEvery must be a non-negative integer (0 disables replay checks).");
  }
  if (typeof partyFactory !== "function" || typeof opponentFactory !== "function") {
    throw new TypeError("partyFactory and opponentFactory must be functions.");
  }

  const startedAt = Date.now();
  const outcomes = { VICTORY: 0, DEFEAT: 0, DRAW: 0, OTHER: 0 };
  const failures = [];
  const battleSummaries = [];
  const analyticsAccumulator = createAnalyticsAccumulator();
  const totals = { rounds: 0, turns: 0, damageEvents: 0, hpDamage: 0, shieldAbsorbed: 0, healing: 0, skillsUsed: 0, basicAttacks: 0, deaths: 0, statusApplications: 0, rejectedDecisions: 0 };
  const roundSamples = [];
  const damageBySide = {};
  const skillUsage = {};
  let determinismChecks = 0;
  let determinismFailures = 0;

  for (let index = 0; index < battles; index++) {
    const seed = startSeed + index;
    try {
      const battle = await playHeadless({
        partyFactory, opponentFactory, seed, maxActive, policy,
        policySeed: policySeed + index, maxTurns: maxTurnsPerBattle,
      });
      const issues = [...validateBattleState(battle.state), ...validateBattleEvents(battle.events, battle.result)];
      if (issues.length) throw Object.assign(new Error(issues.join(" ")), { code: "INVALID_BATTLE_STATE", issues });
      const summary = summarizeBattle(battle);
      const battleAnalytics = analyzeBattle(battle);
      addBattleAnalytics(analyticsAccumulator, battleAnalytics);
      if (summary.result === "VICTORY" || summary.result === "DEFEAT" || summary.result === "DRAW") outcomes[summary.result]++;
      else outcomes.OTHER++;
      totals.rounds += summary.rounds;
      for (const key of Object.keys(totals)) if (key !== "rounds") totals[key] += summary[key];
      roundSamples.push(summary.rounds);
      for (const [side, amount] of Object.entries(summary.damageBySide)) damageBySide[side] = (damageBySide[side] || 0) + amount;
      for (const [skillKey, uses] of Object.entries(summary.skillUsage)) skillUsage[skillKey] = (skillUsage[skillKey] || 0) + uses;
      if (includeBattleSummaries) battleSummaries.push({ ...summary, analytics: battleAnalytics });

      if (verifyEvery > 0 && index % verifyEvery === 0) {
        determinismChecks++;
        try {
          const replay = await playHeadless({
            partyFactory, opponentFactory, seed, maxActive, policy,
            policySeed: policySeed + index, maxTurns: maxTurnsPerBattle,
          });
          const replayIssues = [...validateBattleState(replay.state), ...validateBattleEvents(replay.events, replay.result)];
          if (replayIssues.length || stableBattleSignature(battle) !== stableBattleSignature(replay)) {
            determinismFailures++;
            failures.push({ seed, type: "NON_DETERMINISTIC_REPLAY", message: replayIssues.join(" ") || "Same seed produced a different battle signature." });
          }
        } catch (error) {
          determinismFailures++;
          failures.push({ seed, type: "NON_DETERMINISTIC_REPLAY", message: `Replay failed: ${error.message}`, code: error.code || null });
        }
      }
    } catch (error) {
      failures.push({
        seed,
        type: error.code === "BATTLE_TURN_LIMIT" ? "TURN_LIMIT" : error.code === "INVALID_BATTLE_STATE" ? "INVALID_STATE" : "CRASH",
        code: error.code || null,
        message: error.message,
        ...(error.issues ? { issues: error.issues } : {}),
      });
    }
  }

  const completed = battles - failures.filter((failure) => failure.type !== "NON_DETERMINISTIC_REPLAY").length;
  const average = (value) => completed ? value / completed : 0;
  const sortedRounds = [...roundSamples].sort((a, b) => a - b);
  const percentile = (p) => sortedRounds.length ? sortedRounds[Math.min(sortedRounds.length - 1, Math.ceil(sortedRounds.length * p) - 1)] : 0;
  return {
    version: require("../../package.json").version,
    config: { battles, startSeed, endSeed: startSeed + battles - 1, maxTurnsPerBattle, verifyEvery, maxActive, policy },
    summary: {
      requested: battles, completed, failed: battles - completed,
      outcomes, winRate: completed ? outcomes.VICTORY / completed : 0,
      averageRounds: average(totals.rounds), medianRounds: percentile(0.5), p95Rounds: percentile(0.95),
      determinismChecks, determinismFailures,
      elapsedMs: Date.now() - startedAt,
    },
    combatMetrics: Object.fromEntries(Object.entries(totals).map(([key, value]) => [key, Number(average(value).toFixed(3))])),
    analytics: finalizeAnalytics(analyticsAccumulator),
    breakdowns: { damageBySourceSide: damageBySide, skillUsage },
    failures,
    ...(includeBattleSummaries ? { battleSummaries } : {}),
  };
}

module.exports = { runStressTest, validateBattleState, validateBattleEvents, summarizeBattle };
