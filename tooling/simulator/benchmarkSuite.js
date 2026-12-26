'use strict';
const { runProfileBatch, validateEncounterId } = require('./profileBatch.js');

function wilsonInterval(successes, trials, z = 1.96) {
  if (!Number.isInteger(successes) || !Number.isInteger(trials) || trials <= 0 || successes < 0 || successes > trials) return null;
  const p = successes / trials, z2 = z * z, denom = 1 + z2 / trials;
  const center = (p + z2 / (2 * trials)) / denom;
  const margin = z * Math.sqrt((p * (1 - p) / trials) + z2 / (4 * trials * trials)) / denom;
  return { lower: Math.max(0, center - margin), upper: Math.min(1, center + margin) };
}

function metricsFromBatch(batch) {
  const analytics = batch.analytics || {};
  return {
    completed: batch.summary.completed,
    failures: batch.summary.failed,
    wins: batch.summary.outcomes?.VICTORY || 0,
    winRate: batch.summary.winRate || 0,
    winRate95CI: wilsonInterval(batch.summary.outcomes?.VICTORY || 0, batch.summary.completed),
    averageRounds: batch.summary.averageRounds || 0,
    averageTurns: batch.summary.averageTurns || 0,
    allyDamagePerBattle: analytics.sides?.ally?.damagePerBattle || 0,
    enemyDamagePerBattle: analytics.sides?.enemy?.damagePerBattle || 0,
    allySurvivalRate: analytics.encounter?.averageAllySurvivalRate || 0,
    allyRemainingHpRatio: analytics.encounter?.averageAllyRemainingHpRatio || 0,
    averageDifficultyScore: analytics.encounter?.averageDifficultyScore || 0,
    difficultyDistribution: analytics.encounter?.difficultyDistribution || null,
    roundDistribution: analytics.encounter?.roundDistribution || null,
    sampleQuality: analytics.encounter?.sampleQuality || 'unknown',
    reinforcements: analytics.reinforcements || { groups: 0, queued: 0 },
    ai: analytics.ai ? {
      acceptedDecisions: analytics.ai.acceptedDecisions || 0,
      rejectedDecisions: analytics.ai.rejectedDecisions || 0,
      validDecisionRate: analytics.ai.validDecisionRate ?? 1,
      noObservedEffectRate: analytics.ai.noObservedEffectRate || 0,
      finishOpportunityConversion: analytics.ai.finishOpportunityConversion ?? null,
      averageChosenCandidateRank: analytics.ai.averageChosenCandidateRank ?? null,
      averageChosenTargetChance: analytics.ai.averageChosenTargetChance ?? null,
      perEnemy: analytics.ai.perEnemy || [],
    } : null,
    waves: analytics.waves || [],
    perCharacter: (analytics.perCharacter || []).map((actor) => ({
      actorId: actor.actorId, name: actor.name, damagePerAppearance: actor.damagePerAppearance,
      survivalRate: actor.survivalRate, appearances: actor.appearances,
    })).sort((a, b) => a.actorId.localeCompare(b.actorId)),
  };
}


async function runBenchmarkSuite(profile, {
  suiteId = 'combat-lab-benchmark-1', suiteName = 'Default benchmark suite',
  battles = 100, startSeed = 50000, maxTurns = 300, policy = 'basic',
  scenarios = null,
} = {}) {
  if (!profile || typeof profile.createBattle !== 'function' || !Array.isArray(profile.characterIds)) throw new TypeError('A valid content profile is required.');
  const scenarioList = scenarios || [{ id: `${profile.id}-default`, name: `${profile.name} default roster benchmark`, partyIds: profile.characterIds.slice(0, 3) }];
  if (!Array.isArray(scenarioList) || scenarioList.length === 0) throw new TypeError('scenarios must be a non-empty array.');
  const ids = new Set();
  for (const scenario of scenarioList) {
    if (!scenario || typeof scenario.id !== 'string' || !scenario.id.trim() || ids.has(scenario.id)) throw new TypeError('Every benchmark scenario needs a unique non-empty id.');
    ids.add(scenario.id);
    const team = scenario.partyIds || profile.characterIds.slice(0, 3);
    if (!Array.isArray(team) || team.length < 1 || team.some((id) => !profile.characterIds.includes(id)) || new Set(team).size !== team.length) throw new TypeError(`Scenario ${scenario.id} has invalid partyIds.`);
    try { validateEncounterId(profile, scenario.encounterId); } catch (error) { error.message = `Scenario ${scenario.id}: ${error.message}`; throw error; }
  }
  const generatedAt = new Date().toISOString();
  const records = [];
  for (const scenario of scenarioList) {
    const batch = await runProfileBatch(profile, { battles, startSeed, maxTurns, policy, partyIds: scenario.partyIds || profile.characterIds.slice(0, 3), encounterId: scenario.encounterId ?? null });
    records.push({ scenario: { id: scenario.id, name: scenario.name || scenario.id, partyIds: scenario.partyIds || profile.characterIds.slice(0, 3), ...(scenario.encounterId ? { encounterId: scenario.encounterId } : {}) }, config: batch.config, metrics: metricsFromBatch(batch), failures: batch.failures });
  }
  return { schemaVersion: suiteId, labVersion: require('../../package.json').version, kind: 'combat-lab-benchmark', generatedAt, suite: { id: suiteId, name: suiteName }, profile: { id: profile.id, name: profile.name }, runConfig: { battles, startSeed, maxTurns, policy }, scenarios: records };
}

function compareBenchmarkSuites(baseline, candidate, thresholds = {}) {
  if (!baseline?.scenarios || !candidate?.scenarios || baseline.kind !== 'combat-lab-benchmark' || candidate.kind !== 'combat-lab-benchmark') throw new TypeError('Both inputs must be valid benchmark suite reports.');
  const limits = { winRateDelta: 0.10, damageRelative: 0.15, roundsRelative: 0.20, survivalDelta: 0.10, difficultyScoreDelta: 10, aiValidDecisionRateDelta: 0.05, aiNoObservedEffectRateDelta: 0.10, minimumBattles: 30, ...thresholds };
  const oldById = new Map(baseline.scenarios.map((s) => [s.scenario.id, s]));
  const comparisons = candidate.scenarios.map((current) => {
    const old = oldById.get(current.scenario.id);
    if (!old) return { scenarioId: current.scenario.id, scenarioName: current.scenario.name, status: 'NEW_SCENARIO', flags: ['No matching baseline scenario.'], baseline: null, candidate: current.metrics };
    const b = old.metrics, c = current.metrics, flags = [];
    const configDifferences = [];
    for (const key of ['battles', 'startSeed', 'endSeed', 'maxTurns', 'policy', 'activeCount']) {
      if (old.config?.[key] !== current.config?.[key]) configDifferences.push({ key, baseline: old.config?.[key] ?? null, candidate: current.config?.[key] ?? null });
    }
    const oldParty = old.config?.partyIds || old.scenario?.partyIds || [];
    const newParty = current.config?.partyIds || current.scenario?.partyIds || [];
    if (JSON.stringify(oldParty) !== JSON.stringify(newParty)) configDifferences.push({ key: 'partyIds', baseline: oldParty, candidate: newParty });
    // Older reports have no encounterId; a missing value means "the profile's default encounter" and compares as null.
    const oldEncounter = old.config?.encounterId ?? old.scenario?.encounterId ?? null;
    const newEncounter = current.config?.encounterId ?? current.scenario?.encounterId ?? null;
    if (oldEncounter !== newEncounter) configDifferences.push({ key: 'encounterId', baseline: oldEncounter, candidate: newEncounter });
    if (configDifferences.length) flags.push(`CONFIGURATION_CHANGED: ${configDifferences.map((item) => item.key).join(', ')} differ; this is not a strict paired benchmark.`);
    if (b.completed < limits.minimumBattles || c.completed < limits.minimumBattles) flags.push(`LOW_SAMPLE_SIZE: each side should complete at least ${limits.minimumBattles} battles.`);
    const winDelta = c.winRate - b.winRate;
    if (Math.abs(winDelta) > limits.winRateDelta) flags.push(`WIN_RATE_SHIFT: ${Math.round(winDelta * 1000) / 10} percentage-point change exceeds ${limits.winRateDelta * 100}.`);
    const relative = (next, previous) => previous === 0 ? (next === 0 ? 0 : null) : (next - previous) / Math.abs(previous);
    const damageDelta = c.allyDamagePerBattle - b.allyDamagePerBattle;
    const damageRel = relative(c.allyDamagePerBattle, b.allyDamagePerBattle);
    if (damageRel !== null && Math.abs(damageRel) > limits.damageRelative) flags.push(`DAMAGE_SHIFT: ${(damageRel * 100).toFixed(1)}% relative change exceeds ${limits.damageRelative * 100}%.`);
    const roundsRel = relative(c.averageRounds, b.averageRounds);
    if (roundsRel !== null && Math.abs(roundsRel) > limits.roundsRelative) flags.push(`BATTLE_LENGTH_SHIFT: ${(roundsRel * 100).toFixed(1)}% relative change exceeds ${limits.roundsRelative * 100}%.`);
    const survivalDelta = c.allySurvivalRate - b.allySurvivalRate;
    if (Math.abs(survivalDelta) > limits.survivalDelta) flags.push(`SURVIVAL_SHIFT: ${(survivalDelta * 100).toFixed(1)} percentage-point change exceeds ${limits.survivalDelta * 100}.`);
    const difficultyDelta = (c.averageDifficultyScore || 0) - (b.averageDifficultyScore || 0);
    if (Math.abs(difficultyDelta) > limits.difficultyScoreDelta) flags.push(`DIFFICULTY_SHIFT: ${difficultyDelta.toFixed(1)} points exceeds ${limits.difficultyScoreDelta}.`);
    const aiValidDelta = c.ai && b.ai ? (c.ai.validDecisionRate || 0) - (b.ai.validDecisionRate || 0) : null;
    if (aiValidDelta !== null && Math.abs(aiValidDelta) > limits.aiValidDecisionRateDelta) flags.push(`AI_VALID_DECISION_SHIFT: ${(aiValidDelta * 100).toFixed(1)} percentage-point change exceeds ${limits.aiValidDecisionRateDelta * 100}.`);
    const aiNoEffectDelta = c.ai && b.ai ? (c.ai.noObservedEffectRate || 0) - (b.ai.noObservedEffectRate || 0) : null;
    if (aiNoEffectDelta !== null && Math.abs(aiNoEffectDelta) > limits.aiNoObservedEffectRateDelta) flags.push(`AI_NO_OBSERVED_EFFECT_SHIFT: ${(aiNoEffectDelta * 100).toFixed(1)} percentage-point change exceeds ${limits.aiNoObservedEffectRateDelta * 100}.`);
    if (c.failures > 0) flags.push(`SIMULATION_FAILURES: ${c.failures} candidate battle(s) failed.`);
    const oldChars = new Map((b.perCharacter || []).map((actor) => [actor.actorId, actor]));
    const characterChanges = (c.perCharacter || []).map((actor) => {
      const prior = oldChars.get(actor.actorId);
      return prior ? { actorId: actor.actorId, name: actor.name, baselineDamage: prior.damagePerAppearance, candidateDamage: actor.damagePerAppearance, damageDelta: actor.damagePerAppearance - prior.damagePerAppearance, baselineSurvival: prior.survivalRate, candidateSurvival: actor.survivalRate, survivalDelta: actor.survivalRate - prior.survivalRate } : { actorId: actor.actorId, name: actor.name, status: 'NEW_CHARACTER_IN_SCENARIO' };
    });
    let severity = 'NORMAL';
    if (flags.some((f) => f.startsWith('SIMULATION_FAILURES:'))) severity = 'CRITICAL';
    else if (configDifferences.length || flags.some((f) => ['WIN_RATE_SHIFT:', 'DAMAGE_SHIFT:', 'SURVIVAL_SHIFT:', 'BATTLE_LENGTH_SHIFT:', 'DIFFICULTY_SHIFT:', 'AI_VALID_DECISION_SHIFT:', 'AI_NO_OBSERVED_EFFECT_SHIFT:'].some((prefix) => f.startsWith(prefix)))) severity = 'WARNING';
    else if (flags.length) severity = 'NOTICE';
    return { scenarioId: current.scenario.id, scenarioName: current.scenario.name, status: severity, flags, configDifferences, deltas: { winRate: winDelta, winRatePercentagePoints: winDelta * 100, allyDamagePerBattle: damageDelta, allyDamageRelative: damageRel, averageRoundsRelative: roundsRel, allySurvivalRate: survivalDelta, averageDifficultyScore: difficultyDelta, aiValidDecisionRate: aiValidDelta, aiNoObservedEffectRate: aiNoEffectDelta }, baseline: b, candidate: c, characterChanges };
  });
  const missing = baseline.scenarios.filter((s) => !candidate.scenarios.some((c) => c.scenario.id === s.scenario.id)).map((s) => s.scenario.id);
  if (missing.length) comparisons.push({ status: 'REMOVED_SCENARIOS', flags: missing.map((id) => `Baseline scenario missing from candidate: ${id}`), scenarioIds: missing });
  return { kind: 'combat-lab-benchmark-comparison', baselineGeneratedAt: baseline.generatedAt, candidateGeneratedAt: candidate.generatedAt, thresholds: limits, comparisons, summary: { scenariosCompared: comparisons.filter((c) => c.scenarioId).length, normal: comparisons.filter((c) => c.status === 'NORMAL').length, notice: comparisons.filter((c) => c.status === 'NOTICE').length, warning: comparisons.filter((c) => c.status === 'WARNING').length, critical: comparisons.filter((c) => c.status === 'CRITICAL').length, unmatched: comparisons.filter((c) => c.status === 'NEW_SCENARIO' || c.status === 'REMOVED_SCENARIOS').length }};
}
module.exports = { runBenchmarkSuite, compareBenchmarkSuites, metricsFromBatch, wilsonInterval };
