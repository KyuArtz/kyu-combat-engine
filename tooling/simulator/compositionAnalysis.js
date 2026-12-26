"use strict";
const { runProfileBatch, BATCH_POLICIES } = require("./profileBatch.js");
const { summarizeProportion, twoProportionZTest, adjustBonferroni } = require("./statisticalAnalysis.js");
const { createRngState, nextFloat } = require("../../combat-core/core/rng.js");

function combinations(items, size) {
  const result = [];
  function visit(start, picked) {
    if (picked.length === size) { result.push([...picked]); return; }
    for (let i = start; i <= items.length - (size - picked.length); i++) {
      picked.push(items[i]); visit(i + 1, picked); picked.pop();
    }
  }
  visit(0, []);
  return result;
}

function sampleWithoutReplacement(items, count, seed) {
  const shuffled = [...items];
  const rng = createRngState(seed);
  for (let index = shuffled.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(nextFloat(rng) * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled.slice(0, count);
}

async function analyzeCompositions(profile, { characterIds, teamSize = 3, battlesPerTeam = 3, startSeed = 1, policy = "random", maxCompositions = 40 } = {}) {
  if (!Array.isArray(characterIds) || characterIds.length < 3 || characterIds.length > 10) throw new RangeError("Select between 3 and 10 candidate characters.");
  if (new Set(characterIds).size !== characterIds.length || characterIds.some(id => !profile.characterIds.includes(id))) throw new TypeError("Candidate character IDs must be unique and belong to the active profile.");
  if (!Number.isInteger(teamSize) || teamSize < 2 || teamSize > 5 || teamSize > characterIds.length) throw new RangeError("Team size must be 2–5 and no larger than the candidate pool.");
  if (!Number.isInteger(battlesPerTeam) || battlesPerTeam < 1 || battlesPerTeam > 10) throw new RangeError("Battles per composition must be 1–10.");
  if (!Number.isInteger(startSeed)) throw new TypeError("startSeed must be an integer.");
  if (!BATCH_POLICIES.includes(policy)) throw new RangeError(`policy must be one of: ${BATCH_POLICIES.join(", ")}.`);
  if (!Number.isInteger(maxCompositions) || maxCompositions < 1 || maxCompositions > 40) throw new RangeError("maxCompositions must be between 1 and 40.");
  const all = combinations(characterIds, teamSize);
  const truncated = all.length > maxCompositions;
  const teams = truncated ? sampleWithoutReplacement(all, maxCompositions, startSeed) : all;
  const sampling = truncated ? "seeded-random" : "exhaustive";
  const roster = profile.listCharacters(), byId = new Map(roster.map(c => [c.id, c]));
  const results = [];
  for (let index = 0; index < teams.length; index++) {
    const ids = teams[index];
    const batch = await runProfileBatch(profile, { battles: battlesPerTeam, startSeed, policy, partyIds: ids });
    const team = ids.map(id => byId.get(id));
    const roles = [...new Set(team.flatMap(c => Array.isArray(c.roles) ? c.roles : String(c.role || "").split(/[\s/,&]+/)).filter(Boolean))];
    const factions = [...new Set(team.map(c => c.faction).filter(Boolean))];
    results.push({ rank: index + 1, characterIds: ids, names: team.map((c, i) => c?.name || ids[i]), roles, factions, completed: batch.summary.completed, failed: batch.summary.failed, wins: batch.summary.outcomes.VICTORY || 0, losses: batch.summary.outcomes.DEFEAT || 0, draws: batch.summary.outcomes.DRAW || 0, winRate: batch.summary.winRate, outcomes: batch.summary.outcomes, averageRounds: batch.summary.averageRounds, averageTurns: batch.summary.averageTurns, averageSurvival: batch.analytics?.encounter.averageAllySurvivalRate || 0, averageRemainingHp: batch.analytics?.encounter.averageAllyRemainingHpRatio || 0, averageDifficultyScore: batch.analytics?.encounter.averageDifficultyScore ?? null, difficultyDistribution: batch.analytics?.encounter.difficultyDistribution || null, difficultySampleQuality: batch.analytics?.encounter.sampleQuality || "unknown", aiPerEnemy: batch.analytics?.ai?.perEnemy || [], aiValidDecisionRate: batch.analytics?.ai?.validDecisionRate ?? null, aiNoObservedEffectRate: batch.analytics?.ai?.noObservedEffectRate ?? null, reinforcementCount: batch.analytics?.reinforcements?.queued || 0, waveAnalytics: batch.analytics?.waves || [], averageDamage: (batch.analytics?.sides?.ally?.damagePerBattle || 0), avgDamageByCharacter: (batch.analytics?.perCharacter || []).map(c => ({ actorId: c.actorId, name: c.name, damagePerAppearance: c.damagePerAppearance, survivalRate: c.survivalRate })) });
  }
  results.sort((a,b) => b.winRate - a.winRate || b.averageSurvival - a.averageSurvival || a.averageRounds - b.averageRounds || b.averageDamage - a.averageDamage);
  results.forEach((row, i) => row.rank = i + 1);
  const totalWins = results.reduce((sum, row) => sum + row.wins, 0);
  const totalTrials = results.reduce((sum, row) => sum + row.completed, 0);
  const baselineRate = totalTrials ? totalWins / totalTrials : 0;
  const rawTests = results.map(row => row.completed ? twoProportionZTest(row.wins, row.completed, totalWins, totalTrials) : { z: null, pValue: null });
  const adjustedP = adjustBonferroni(rawTests.map(test => test.pValue));
  results.forEach((row, i) => {
    row.statistics = {
      winRate: summarizeProportion(row.wins, row.completed),
      comparison: { baselineWinRate: baselineRate, z: rawTests[i].z, pValue: rawTests[i].pValue, adjustedPValue: adjustedP[i], significantAt05: adjustedP[i] != null && adjustedP[i] < 0.05 },
    };
  });
  return { profile: { id: profile.id, name: profile.name }, config: { candidateCount: characterIds.length, teamSize, battlesPerTeam, startSeed, policy, totalCombinations: all.length, testedCompositions: results.length, maxCompositions, truncated, sampling }, ranking: results, summary: { best: results[0] || null, averageWinRate: results.length ? Number((results.reduce((sum, row) => sum + row.winRate, 0) / results.length).toFixed(4)) : 0, pooledWinRate: totalTrials ? totalWins / totalTrials : 0, pooledWins: totalWins, pooledTrials: totalTrials, pooledWinRateConfidence95: summarizeProportion(totalWins, totalTrials).confidence95 }, statisticalNote: "Confidence intervals use Wilson score. Exploratory z-tests compare each team with the pooled tested-team baseline; tests share observations and may not be independent. Bonferroni adjustment controls the family-wise error estimate, but these comparisons are not causal." };
}
module.exports = { combinations, analyzeCompositions };
