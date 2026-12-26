'use strict';

function finite(value) { return typeof value === 'number' && Number.isFinite(value); }
function round(value, digits = 3) { return Number((finite(value) ? value : 0).toFixed(digits)); }
function actorKey(actor) { return actor?.id || 'unknown'; }

/** Analyze one completed battle using the engine's stable combat event stream. */
function analyzeBattle(battle, { lowHpThreshold = 0.2 } = {}) {
  if (!battle?.state?.actors || !Array.isArray(battle.events?.history)) {
    throw new TypeError('analyzeBattle requires a completed battle with state.actors and events.history.');
  }
  if (!finite(lowHpThreshold) || lowHpThreshold < 0 || lowHpThreshold > 1) {
    throw new RangeError('lowHpThreshold must be between 0 and 1.');
  }
  const actors = new Map(battle.state.actors.map((actor) => [actor.id, actor]));
  const sideById = new Map(battle.state.actors.map((actor) => [actor.id, actor.side || null]));
  const byActor = {};
  const skills = {};
  const side = {};
  const metrics = (id) => byActor[id] ||= {
    actorId: id, name: actors.get(id)?.name || id, faction: actors.get(id)?.faction || null,
    side: actors.get(id)?.side || sideById.get(id) || null, appearances: 1, damageDealt: 0, hpDamageDealt: 0,
    shieldDamageDealt: 0, damageReceived: 0, healingGiven: 0, healingReceived: 0,
    shieldsGiven: 0, statusesApplied: 0, skillUses: 0, basicAttacks: 0, knockouts: 0,
    survived: Boolean(actors.get(id)?.alive), survivalRate: actors.get(id)?.alive ? 1 : 0, remainingHpRatio: actors.get(id)?.stats?.HP > 0
      ? round(actors.get(id).hp / actors.get(id).stats.HP, 4) : null,
  };
  const skillMetric = (actorId, skillKey) => {
    const key = `${actorId}:${skillKey}`;
    return skills[key] ||= { actorId, skillKey, uses: 0, damage: 0, hpDamage: 0, shieldDamage: 0, healing: 0, shielding: 0, statusesApplied: 0, knockouts: 0 };
  };
  const activeAction = new Map();
  const lastDamageSource = new Map();
  const currentTurnActor = new Map();
  const ai = { decisions: 0, rejected: 0, finishOpportunities: 0, missedFinishOpportunities: 0, targetSwitches: 0, noObservedEffect: 0, targetChoices: 0, chosenTopRank: 0, chosenRankSamples: 0, chosenChance: 0, chosenChanceSamples: 0 };
  const aiActors = {};
  const lastTarget = new Map();
  const waves = new Map();
  let currentWaveIndex = null;
  let encounterId = null;
  const aiMetric = (id) => aiActors[id] ||= { actorId: id, decisions: 0, rejectedDecisions: 0, noObservedEffect: 0, targetChoices: 0, targetSwitches: 0, strategies: {}, chosenTopRank: 0, chosenRankSamples: 0, chosenChance: 0, chosenChanceSamples: 0, candidateCount: 0 };
  const waveMetric = (event) => {
    const index = Number.isInteger(event?.waveIndex) ? event.waveIndex : (currentWaveIndex || 1);
    const key = `${event?.encounterId || encounterId || 'encounter'}:${index}`;
    if (!waves.has(key)) waves.set(key, { encounterId: event?.encounterId || encounterId || null, waveIndex: index, waveId: event?.waveId || `wave-${index}`, name: event?.name || `Wave ${index}`, startRound: null, clearRound: null, durationRounds: null, allyTurns: 0, enemyTurns: 0, allyDamage: 0, enemyDamage: 0, enemyKnockouts: 0, reinforcementGroups: 0, reinforcementsQueued: 0 });
    return waves.get(key);
  };
  const allies = battle.state.actors.filter((actor) => actor.side === 'ally');
  const enemies = battle.state.actors.filter((actor) => actor.side === 'enemy');
  const sideMetrics = (name) => side[name] ||= { actors: 0, survivingActors: 0, knockouts: 0, damageDealt: 0, damageReceived: 0, healing: 0 };
  for (const actor of battle.state.actors) { metrics(actorKey(actor)); sideMetrics(actor.side); }

  for (const event of battle.events.history) {
    const actorId = event.actorId || event.sourceId;
    if (event.type === 'EncounterStarted') encounterId = event.encounterId || null;
    if (event.type === 'EncounterWaveStarted') {
      currentWaveIndex = event.waveIndex;
      const wave = waveMetric(event);
      wave.waveId = event.waveId || wave.waveId;
      wave.name = event.name || wave.name;
      if (wave.startRound === null && finite(event.round)) wave.startRound = event.round;
    }
    if (event.type === 'EncounterWaveCleared') {
      const wave = waveMetric(event);
      wave.clearRound = finite(event.round) ? event.round : null;
      wave.durationRounds = wave.startRound === null || wave.clearRound === null ? null : Math.max(1, wave.clearRound - wave.startRound + 1);
    }
    if (event.type === 'ReinforcementsQueued') {
      const wave = waveMetric({ waveIndex: currentWaveIndex });
      wave.reinforcementGroups++;
      wave.reinforcementsQueued += Math.max(0, Number(event.count || 0));
    }
    if (event.type === 'TurnStarted') {
      activeAction.delete(event.actorId);
      const turnSide = event.side || actors.get(event.actorId)?.side || null;
      if (turnSide) sideById.set(event.actorId, turnSide);
      currentTurnActor.set(turnSide, event.actorId);
      const wave = waveMetric({ waveIndex: currentWaveIndex });
      if (event.side === 'ally') wave.allyTurns++;
      if (event.side === 'enemy') wave.enemyTurns++;
    }
    if (event.type === 'EnemyTargetChosen') {
      const m = aiMetric(event.actorId);
      const candidates = Array.isArray(event.candidates) ? event.candidates : [];
      const rank = candidates.findIndex((candidate) => candidate.id === event.targetId);
      const chosen = rank >= 0 ? candidates[rank] : null;
      m.targetChoices++; m.strategies[event.strategy || 'unknown'] = (m.strategies[event.strategy || 'unknown'] || 0) + 1;
      m.candidateCount += candidates.length;
      if (rank >= 0) { m.chosenTopRank += rank + 1; m.chosenRankSamples++; }
      if (finite(chosen?.chance)) { m.chosenChance += chosen.chance; m.chosenChanceSamples++; }
      ai.targetChoices++;
      if (rank >= 0) { ai.chosenTopRank += rank + 1; ai.chosenRankSamples++; }
      if (finite(chosen?.chance)) { ai.chosenChance += chosen.chance; ai.chosenChanceSamples++; }
    }
    if (event.type === 'ActionChosen') {
      const decision = event.decision || {};
      if (event.kind === 'enemy') sideById.set(event.actorId, 'enemy');
      if (event.kind === 'player') sideById.set(event.actorId, 'ally');
      const action = { type: decision.type, skillKey: decision.skillKey || null, targetId: decision.targetId || null, rejected: false,
        effects: { damage: 0, healing: 0, shielding: 0, statuses: 0, knockouts: 0 },
        skill: (decision.type === 'skill' || decision.type === 'enemySkill') ? skillMetric(event.actorId, decision.skillKey || 'unknown') : null };
      if (sideById.get(event.actorId) === 'enemy' && decision.targetId) {
        const opposing = battle.state.actors.filter((unit) => unit.alive && unit.side === 'ally');
        const low = opposing.filter((unit) => finite(unit.stats?.HP) && unit.stats.HP > 0 && unit.hp / unit.stats.HP <= lowHpThreshold);
        action.finishOpportunity = low.length > 0;
        action.missedFinishOpportunity = low.length > 0 && !low.some((unit) => unit.id === decision.targetId);
      }
      activeAction.set(event.actorId, action);
    }
    if (event.type === 'DecisionRejected' && (event.kind === 'enemy' || sideById.get(event.actorId) === 'enemy')) {
      ai.rejected++;
      aiMetric(event.actorId).rejectedDecisions++;
      const rejectedAction = activeAction.get(event.actorId);
      if (rejectedAction) rejectedAction.rejected = true;
    }
    if (event.type === 'SkillUsed') {
      const action = activeAction.get(event.actorId) || { skillKey: event.skillKey };
      const key = event.skillKey || action.skillKey || 'unknown';
      const sm = action.skill || skillMetric(event.actorId, key); sm.uses++;
      metrics(event.actorId).skillUses++;
      action.skill = sm;
      activeAction.set(event.actorId, action);
    }
    if (event.type === 'BasicAttackUsed') metrics(event.actorId).basicAttacks++;
    if (event.type === 'DamageApplied') {
      const source = event.sourceId;
      const target = event.targetId;
      const hp = Math.max(0, Number(event.hpLoss || 0));
      const shield = Math.max(0, Number(event.absorbedAmount || 0));
      const total = hp + shield;
      if (source) {
        const m = metrics(source); m.damageDealt += total; m.hpDamageDealt += hp; m.shieldDamageDealt += shield;
        sideMetrics(m.side).damageDealt += total;
        const action = activeAction.get(source);
        if (action) action.effects.damage += total;
        if (action?.skill) { action.skill.damage += total; action.skill.hpDamage += hp; action.skill.shieldDamage += shield; }
        const wave = waveMetric({ waveIndex: currentWaveIndex });
        if (event.sourceSide === 'ally' || actors.get(source)?.side === 'ally') wave.allyDamage += total;
        else if (event.sourceSide === 'enemy' || actors.get(source)?.side === 'enemy') wave.enemyDamage += total;
      }
      if (target) { const m = metrics(target); m.damageReceived += total; sideMetrics(m.side).damageReceived += total; }
      if (target) lastDamageSource.set(target, source || null);
    }
    if (event.type === 'Healed') {
      const amount = Math.max(0, Number(event.healed || 0));
      metrics(event.targetId).healingReceived += amount;
      const source = currentTurnActor.get('ally') || currentTurnActor.get('enemy');
      if (source) {
        metrics(source).healingGiven += amount;
        sideMetrics(metrics(source).side).healing += amount;
        const action = activeAction.get(source); if (action) action.effects.healing += amount;
        if (action?.skill) action.skill.healing += amount;
      }
    }
    if (event.type === 'ShieldGained') {
      const amount = Math.max(0, Number(event.amount || 0));
      const source = currentTurnActor.get('ally') || currentTurnActor.get('enemy');
      if (source) { metrics(source).shieldsGiven += amount; const action = activeAction.get(source); if (action) action.effects.shielding += amount; if (action?.skill) action.skill.shielding += amount; }
    }
    if (event.type === 'StatusApplied') {
      const source = currentTurnActor.get('ally') || currentTurnActor.get('enemy');
      if (source) { metrics(source).statusesApplied++; const action = activeAction.get(source); if (action) action.effects.statuses++; if (action?.skill) action.skill.statusesApplied++; }
      if (event.targetId) metrics(event.targetId);
    }
    if (event.type === 'ActorDied') {
      metrics(event.actorId).knockouts++;
      const source = lastDamageSource.get(event.actorId);
      if (source) { const action = activeAction.get(source); if (action) action.effects.knockouts++; if (action?.skill) action.skill.knockouts++; }
      sideMetrics(event.side).knockouts++;
      if (event.side === 'enemy') waveMetric({ waveIndex: currentWaveIndex }).enemyKnockouts++;
    }
    if (event.type === 'TurnEnded' && event.actorId) {
      const completedAction = activeAction.get(event.actorId);
      if ((event.side === 'enemy' || sideById.get(event.actorId) === 'enemy') && completedAction && !completedAction.rejected) {
        ai.decisions++;
        const actorAi = aiMetric(event.actorId);
        actorAi.decisions++;
        if (Object.values(completedAction.effects || {}).every((value) => value === 0)) { ai.noObservedEffect++; actorAi.noObservedEffect++; }
        if (completedAction.finishOpportunity) ai.finishOpportunities++;
        if (completedAction.missedFinishOpportunity) ai.missedFinishOpportunities++;
        if (completedAction.targetId) {
          const previous = lastTarget.get(event.actorId);
          if (previous && previous !== completedAction.targetId) { ai.targetSwitches++; actorAi.targetSwitches++; }
          lastTarget.set(event.actorId, completedAction.targetId);
        }
      }
      activeAction.delete(event.actorId);
      currentTurnActor.delete(event.side || sideById.get(event.actorId) || actors.get(event.actorId)?.side);
    }
  }

  for (const actor of battle.state.actors) {
    const m = metrics(actor.id); m.survived = Boolean(actor.alive);
    m.remainingHpRatio = finite(actor.stats?.HP) && actor.stats.HP > 0 ? round(Math.max(0, actor.hp) / actor.stats.HP, 4) : null;
    const sm = sideMetrics(actor.side); sm.actors++; if (actor.alive) sm.survivingActors++;
  }
  const skillList = Object.values(skills).map((skill) => ({
    ...skill,
    damagePerUse: round(skill.damage / Math.max(1, skill.uses)),
    utilityPerUse: round((skill.healing + skill.shielding) / Math.max(1, skill.uses)),
  }));
  const allySide = sideMetrics('ally');
  const allyHp = allies.reduce((sum, actor) => sum + (finite(actor.stats?.HP) && actor.stats.HP > 0 ? actor.hp / actor.stats.HP : 0), 0);
  const allyCount = Math.max(1, allies.length);
  const allyKoRate = allySide.knockouts / allyCount;
  const hpLostRatio = 1 - (allies.length ? allyHp / allies.length : 0);
  const durationPressure = Math.min(1, Math.max(0, battle.rounds) / 30);
  const difficultyScore = round(Math.max(0, Math.min(100, (allyKoRate * 40 + hpLostRatio * 40 + durationPressure * 20))), 1);
  const difficulty = difficultyScore < 20 ? 'easy' : difficultyScore < 40 ? 'moderate' : difficultyScore < 60 ? 'hard' : 'extreme';
  const decisionAttempts = ai.decisions + ai.rejected;
  return {
    actors: Object.values(byActor), skills: skillList,
    sides: Object.fromEntries(Object.entries(side).map(([key, value]) => [key, { ...value, survivalRate: value.actors ? round(value.survivingActors / value.actors, 4) : 0 }])),
    encounter: {
      result: battle.result, rounds: battle.rounds, difficulty, difficultyScore,
      allyKnockouts: allySide.knockouts, allySurvivalRate: allySide.actors ? round(allySide.survivingActors / allySide.actors, 4) : 0,
      averageAllyRemainingHpRatio: allies.length ? round(allyHp / allies.length, 4) : 0,
    },
    ai: {
      acceptedDecisions: ai.decisions, rejectedDecisions: ai.rejected,
      validDecisionRate: decisionAttempts ? round(ai.decisions / decisionAttempts, 4) : 1,
      finishOpportunities: ai.finishOpportunities, missedFinishOpportunities: ai.missedFinishOpportunities,
      finishOpportunityConversion: ai.finishOpportunities ? round((ai.finishOpportunities - ai.missedFinishOpportunities) / ai.finishOpportunities, 4) : null,
      targetSwitches: ai.targetSwitches,
      noObservedEffectTurns: ai.noObservedEffect,
      noObservedEffectRate: ai.decisions ? round(ai.noObservedEffect / ai.decisions, 4) : 0,
      targetChoices: ai.targetChoices,
      chosenTopRank: ai.chosenTopRank, chosenRankSamples: ai.chosenRankSamples,
      chosenChance: ai.chosenChance, chosenChanceSamples: ai.chosenChanceSamples,
      averageChosenCandidateRank: ai.chosenRankSamples ? round(ai.chosenTopRank / ai.chosenRankSamples, 2) : null,
      averageChosenTargetChance: ai.chosenChanceSamples ? round(ai.chosenChance / ai.chosenChanceSamples, 2) : null,
      perEnemy: Object.values(aiActors).map((item) => ({ ...item,
        averageChosenCandidateRank: item.targetChoices ? round(item.chosenTopRank / item.targetChoices, 2) : null,
        averageChosenTargetChance: item.targetChoices ? round(item.chosenChance / item.targetChoices, 2) : null,
        averageCandidateCount: item.targetChoices ? round(item.candidateCount / item.targetChoices, 2) : 0,
      })),
      note: 'Heuristic indicators only. No-observed-effect turns exclude effects not represented in the event stream; finish opportunities use the configured low-HP threshold and do not establish optimal play. Candidate rank follows the target-choice event ordering, not a proof of tactical optimality.',
    },
    waves: [...waves.values()].sort((a, b) => a.waveIndex - b.waveIndex),
    reinforcements: [...waves.values()].reduce((sum, wave) => ({ groups: sum.groups + wave.reinforcementGroups, queued: sum.queued + wave.reinforcementsQueued }), { groups: 0, queued: 0 }),
  };
}

function createAnalyticsAccumulator() {
  return {
    battles: 0, outcomes: {}, difficulties: {}, rounds: 0, allyKnockouts: 0, allySurvivalRate: 0, allyRemainingHp: 0, difficultyScore: 0,
    actors: new Map(), skills: new Map(), sides: {}, waves: new Map(),
    difficultySamples: [], roundSamples: [], survivalSamples: [],
    ai: { acceptedDecisions: 0, rejectedDecisions: 0, finishOpportunities: 0, missedFinishOpportunities: 0, targetSwitches: 0, noObservedEffectTurns: 0, targetChoices: 0, chosenTopRank: 0, chosenRankSamples: 0, chosenChance: 0, chosenChanceSamples: 0 },
    aiActors: new Map(), reinforcements: { groups: 0, queued: 0 },
  };
}

function addBattleAnalytics(acc, report) {
  acc.battles++;
  acc.outcomes[report.encounter.result] = (acc.outcomes[report.encounter.result] || 0) + 1;
  acc.rounds += report.encounter.rounds;
  acc.difficulties[report.encounter.difficulty] = (acc.difficulties[report.encounter.difficulty] || 0) + 1;
  acc.difficultyScore += report.encounter.difficultyScore;
  acc.allyKnockouts += report.encounter.allyKnockouts;
  acc.allySurvivalRate += report.encounter.allySurvivalRate;
  acc.allyRemainingHp += report.encounter.averageAllyRemainingHpRatio;
  acc.difficultySamples.push(report.encounter.difficultyScore);
  acc.roundSamples.push(report.encounter.rounds);
  acc.survivalSamples.push(report.encounter.allySurvivalRate);
  acc.reinforcements.groups += report.reinforcements?.groups || 0;
  acc.reinforcements.queued += report.reinforcements?.queued || 0;
  for (const wave of report.waves || []) {
    const key = `${wave.waveIndex}:${wave.waveId}`;
    const a = acc.waves.get(key) || { waveIndex: wave.waveIndex, waveId: wave.waveId, name: wave.name, appearances: 0, durationRounds: 0, durationSamples: 0, allyTurns: 0, enemyTurns: 0, allyDamage: 0, enemyDamage: 0, enemyKnockouts: 0, reinforcementGroups: 0, reinforcementsQueued: 0 };
    a.appearances++;
    if (finite(wave.durationRounds)) { a.durationRounds += wave.durationRounds; a.durationSamples++; }
    for (const field of ['allyTurns', 'enemyTurns', 'allyDamage', 'enemyDamage', 'enemyKnockouts', 'reinforcementGroups', 'reinforcementsQueued']) a[field] += wave[field] || 0;
    acc.waves.set(key, a);
  }
  for (const [key, m] of Object.entries(report.sides)) {
    const a = acc.sides[key] ||= { battles: 0, actors: 0, survivingActors: 0, knockouts: 0, damageDealt: 0, damageReceived: 0, healing: 0 };
    a.battles++;
    for (const field of ['actors', 'survivingActors', 'knockouts', 'damageDealt', 'damageReceived', 'healing']) a[field] += m[field];
  }
  for (const m of report.actors) {
    const a = acc.actors.get(m.actorId) || { actorId: m.actorId, name: m.name, faction: m.faction, side: m.side, appearances: 0, damageDealt: 0, hpDamageDealt: 0, shieldDamageDealt: 0, damageReceived: 0, healingGiven: 0, skillUses: 0, knockouts: 0, survived: 0, remainingHpRatioTotal: 0, remainingHpSamples: 0 };
    a.appearances++;
    for (const field of ['damageDealt', 'hpDamageDealt', 'shieldDamageDealt', 'damageReceived', 'healingGiven', 'skillUses', 'knockouts']) a[field] += m[field];
    if (m.survived) a.survived++;
    if (finite(m.remainingHpRatio)) { a.remainingHpRatioTotal += m.remainingHpRatio; a.remainingHpSamples++; }
    acc.actors.set(m.actorId, a);
  }
  for (const m of report.skills) {
    const key = `${m.actorId}:${m.skillKey}`;
    const a = acc.skills.get(key) || { actorId: m.actorId, skillKey: m.skillKey, uses: 0, damage: 0, hpDamage: 0, shieldDamage: 0, healing: 0, shielding: 0, statusesApplied: 0, knockouts: 0 };
    for (const field of ['uses', 'damage', 'hpDamage', 'shieldDamage', 'healing', 'shielding', 'statusesApplied', 'knockouts']) a[field] += m[field];
    acc.skills.set(key, a);
  }
  for (const field of Object.keys(acc.ai)) acc.ai[field] += report.ai[field] || 0;
  for (const item of report.ai.perEnemy || []) {
    const a = acc.aiActors.get(item.actorId) || { actorId: item.actorId, decisions: 0, rejectedDecisions: 0, noObservedEffect: 0, targetChoices: 0, targetSwitches: 0, chosenTopRank: 0, chosenRankSamples: 0, chosenChance: 0, chosenChanceSamples: 0, candidateCount: 0, strategies: {} };
    for (const field of ['decisions', 'rejectedDecisions', 'noObservedEffect', 'targetChoices', 'targetSwitches', 'chosenTopRank', 'chosenRankSamples', 'chosenChance', 'chosenChanceSamples', 'candidateCount']) a[field] += item[field] || 0;
    for (const [strategy, count] of Object.entries(item.strategies || {})) a.strategies[strategy] = (a.strategies[strategy] || 0) + count;
    acc.aiActors.set(item.actorId, a);
  }
  return acc;
}

function sampleDistribution(values) {
  const sorted = values.filter(finite).sort((a, b) => a - b);
  if (!sorted.length) return { samples: 0, min: null, median: null, p90: null, max: null, standardDeviation: null };
  const at = (p) => sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1)];
  const mean = sorted.reduce((sum, value) => sum + value, 0) / sorted.length;
  const variance = sorted.reduce((sum, value) => sum + ((value - mean) ** 2), 0) / sorted.length;
  const middle = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  return { samples: sorted.length, min: round(sorted[0]), median: round(median), p90: round(at(0.9)), max: round(sorted.at(-1)), standardDeviation: round(Math.sqrt(variance)) };
}

function finalizeAnalytics(acc) {
  const n = acc.battles;
  const encounter = {
    outcomes: acc.outcomes, averageRounds: n ? round(acc.rounds / n) : 0,
    averageAllyKnockouts: n ? round(acc.allyKnockouts / n) : 0,
    averageAllySurvivalRate: n ? round(acc.allySurvivalRate / n) : 0,
    averageAllyRemainingHpRatio: n ? round(acc.allyRemainingHp / n) : 0,
    averageDifficultyScore: n ? round(acc.difficultyScore / n, 2) : 0, difficulties: acc.difficulties,
    difficultyDistribution: sampleDistribution(acc.difficultySamples),
    roundDistribution: sampleDistribution(acc.roundSamples),
    allySurvivalDistribution: sampleDistribution(acc.survivalSamples),
    sampleQuality: n < 30 ? 'low' : n < 100 ? 'moderate' : 'strong',
    sampleQualityThresholds: { lowBelow: 30, moderateBelow: 100, strongFrom: 100 },
  };
  const perCharacter = [...acc.actors.values()].map((a) => ({
    ...a, damagePerAppearance: round(a.damageDealt / a.appearances), healingPerAppearance: round(a.healingGiven / a.appearances),
    survivalRate: round(a.survived / a.appearances, 4), knockoutRate: round(a.knockouts / a.appearances, 4),
    averageRemainingHpRatio: a.remainingHpSamples ? round(a.remainingHpRatioTotal / a.remainingHpSamples, 4) : null,
  }));
  const perSkill = [...acc.skills.values()].map((s) => ({ ...s, damagePerUse: round(s.damage / Math.max(1, s.uses)), utilityPerUse: round((s.healing + s.shielding) / Math.max(1, s.uses)) }));
  const sides = Object.fromEntries(Object.entries(acc.sides).map(([key, s]) => [key, { ...s, survivalRate: s.actors ? round(s.survivingActors / s.actors, 4) : 0, damagePerBattle: round(s.damageDealt / Math.max(1, s.battles)) }]));
  const aiAttempts = acc.ai.acceptedDecisions + acc.ai.rejectedDecisions;
  const ai = { ...acc.ai, validDecisionRate: aiAttempts ? round(acc.ai.acceptedDecisions / aiAttempts, 4) : 1,
    finishOpportunityConversion: acc.ai.finishOpportunities ? round((acc.ai.finishOpportunities - acc.ai.missedFinishOpportunities) / acc.ai.finishOpportunities, 4) : null,
    noObservedEffectRate: acc.ai.acceptedDecisions ? round(acc.ai.noObservedEffectTurns / acc.ai.acceptedDecisions, 4) : 0,
    averageChosenCandidateRank: acc.ai.chosenRankSamples ? round(acc.ai.chosenTopRank / acc.ai.chosenRankSamples, 2) : null,
    averageChosenTargetChance: acc.ai.chosenChanceSamples ? round(acc.ai.chosenChance / acc.ai.chosenChanceSamples, 2) : null,
    perEnemy: [...acc.aiActors.values()].map((item) => ({ ...item,
      averageChosenCandidateRank: item.chosenRankSamples ? round(item.chosenTopRank / item.chosenRankSamples, 2) : null,
      averageChosenTargetChance: item.chosenChanceSamples ? round(item.chosenChance / item.chosenChanceSamples, 2) : null,
      averageCandidateCount: item.targetChoices ? round(item.candidateCount / item.targetChoices, 2) : 0,
    })),
    note: 'AI quality metrics are diagnostic heuristics, not a claim of optimal tactical play. No-observed-effect turns exclude effects not represented in the event stream; target candidate rank is not a proof of tactical optimality.' };
  const waveAnalytics = [...acc.waves.values()].sort((a, b) => a.waveIndex - b.waveIndex).map((wave) => ({ ...wave, averageDurationRounds: wave.durationSamples ? round(wave.durationRounds / wave.durationSamples) : null }));
  return { battles: n, encounter, perCharacter, perSkill, sides, ai, waves: waveAnalytics, reinforcements: { ...acc.reinforcements } };
}

function aggregateAnalytics(battleAnalytics) {
  return finalizeAnalytics(battleAnalytics.reduce(addBattleAnalytics, createAnalyticsAccumulator()));
}

function compareStressReports(baseline, candidate) {
  if (!baseline?.summary || !candidate?.summary) {
    throw new TypeError('Both reports must contain a summary section.');
  }
  const baselineAnalytics = baseline.analytics || { perCharacter: [], perSkill: [] };
  const candidateAnalytics = candidate.analytics || { perCharacter: [], perSkill: [] };
  const delta = (before, after) => round(Number(after || 0) - Number(before || 0));
  const pct = (before, after) => before ? round((after - before) / Math.abs(before), 4) : null;
  const beforeActors = new Map((baselineAnalytics.perCharacter || []).map((item) => [item.actorId, item]));
  const afterActors = new Map((candidateAnalytics.perCharacter || []).map((item) => [item.actorId, item]));
  const characterChanges = [...new Set([...beforeActors.keys(), ...afterActors.keys()])].sort().map((id) => {
    const before = beforeActors.get(id); const after = afterActors.get(id);
    return { actorId: id, baselineDamagePerAppearance: before?.damagePerAppearance ?? null, candidateDamagePerAppearance: after?.damagePerAppearance ?? null,
      damageDelta: before && after ? delta(before.damagePerAppearance, after.damagePerAppearance) : null,
      baselineSurvivalRate: before?.survivalRate ?? null, candidateSurvivalRate: after?.survivalRate ?? null,
      survivalRateDelta: before && after ? delta(before.survivalRate, after.survivalRate) : null,
      availability: !before ? 'candidate-only' : !after ? 'baseline-only' : 'both' };
  });
  const waveMap = (items) => new Map((items || []).map((item) => [`${item.waveIndex}:${item.waveId}`, item]));
  const beforeWaves = waveMap(baselineAnalytics.waves), afterWaves = waveMap(candidateAnalytics.waves);
  const waveChanges = [...new Set([...beforeWaves.keys(), ...afterWaves.keys()])].sort().map((key) => {
    const before = beforeWaves.get(key), after = afterWaves.get(key);
    return { key, availability: !before ? 'candidate-only' : !after ? 'baseline-only' : 'both',
      averageDurationRoundsDelta: before && after ? delta(before.averageDurationRounds, after.averageDurationRounds) : null,
      allyDamageDelta: before && after ? delta(before.allyDamage, after.allyDamage) : null,
      enemyDamageDelta: before && after ? delta(before.enemyDamage, after.enemyDamage) : null,
      enemyKnockoutsDelta: before && after ? delta(before.enemyKnockouts, after.enemyKnockouts) : null,
      reinforcementsQueuedDelta: before && after ? delta(before.reinforcementsQueued, after.reinforcementsQueued) : null };
  });
  const aiActorMap = (items) => new Map((items || []).map((item) => [item.actorId, item]));
  const beforeAiActors = aiActorMap(baselineAnalytics.ai?.perEnemy), afterAiActors = aiActorMap(candidateAnalytics.ai?.perEnemy);
  const perEnemyChanges = [...new Set([...beforeAiActors.keys(), ...afterAiActors.keys()])].sort().map((id) => {
    const before = beforeAiActors.get(id), after = afterAiActors.get(id);
    return { actorId: id, availability: !before ? 'candidate-only' : !after ? 'baseline-only' : 'both',
      decisionsDelta: before && after ? delta(before.decisions, after.decisions) : null,
      rejectedDecisionsDelta: before && after ? delta(before.rejectedDecisions, after.rejectedDecisions) : null,
      noObservedEffectDelta: before && after ? delta(before.noObservedEffect, after.noObservedEffect) : null,
      targetSwitchesDelta: before && after ? delta(before.targetSwitches, after.targetSwitches) : null };
  });
  return {
    baselineVersion: baseline.version || null, candidateVersion: candidate.version || null,
    analyticsAvailability: { baseline: Boolean(baseline.analytics), candidate: Boolean(candidate.analytics) },
    configurationDifferences: ['battles', 'startSeed', 'endSeed', 'maxTurnsPerBattle', 'maxActive', 'policy', 'policySeed', 'verifyEvery'].filter((key) => baseline.config?.[key] !== candidate.config?.[key]).map((key) => ({ key, baseline: baseline.config?.[key] ?? null, candidate: candidate.config?.[key] ?? null })),
    battles: { baseline: baseline.summary.completed, candidate: candidate.summary.completed },
    summary: {
      winRateDelta: delta(baseline.summary.winRate, candidate.summary.winRate),
      winRateRelativeChange: pct(baseline.summary.winRate, candidate.summary.winRate),
      averageRoundsDelta: delta(baseline.summary.averageRounds, candidate.summary.averageRounds),
      failuresDelta: delta(baseline.summary.failed, candidate.summary.failed),
      difficultyScoreDelta: baselineAnalytics.encounter && candidateAnalytics.encounter ? delta(baselineAnalytics.encounter.averageDifficultyScore, candidateAnalytics.encounter.averageDifficultyScore) : null,
      allySurvivalRateDelta: baselineAnalytics.encounter && candidateAnalytics.encounter ? delta(baselineAnalytics.encounter.averageAllySurvivalRate, candidateAnalytics.encounter.averageAllySurvivalRate) : null,
      aiValidDecisionRateDelta: baselineAnalytics.ai && candidateAnalytics.ai ? delta(baselineAnalytics.ai.validDecisionRate, candidateAnalytics.ai.validDecisionRate) : null,
      aiNoObservedEffectRateDelta: baselineAnalytics.ai && candidateAnalytics.ai ? delta(baselineAnalytics.ai.noObservedEffectRate, candidateAnalytics.ai.noObservedEffectRate) : null,
    },
    encounterChanges: {
      baselineDifficulty: baselineAnalytics.encounter?.averageDifficultyScore ?? null,
      candidateDifficulty: candidateAnalytics.encounter?.averageDifficultyScore ?? null,
      baselineRoundDistribution: baselineAnalytics.encounter?.roundDistribution ?? null,
      candidateRoundDistribution: candidateAnalytics.encounter?.roundDistribution ?? null,
      baselineWaves: baselineAnalytics.waves || [], candidateWaves: candidateAnalytics.waves || [],
    },
    aiChanges: { baseline: baselineAnalytics.ai || null, candidate: candidateAnalytics.ai || null },
    characterChanges,
    skillChanges: (() => {
      const beforeSkills = new Map((baselineAnalytics.perSkill || []).map((item) => [`${item.actorId}:${item.skillKey}`, item]));
      const afterSkills = new Map((candidateAnalytics.perSkill || []).map((item) => [`${item.actorId}:${item.skillKey}`, item]));
      return [...new Set([...beforeSkills.keys(), ...afterSkills.keys()])].sort().map((key) => {
        const before = beforeSkills.get(key); const after = afterSkills.get(key);
        return { key, baselineUses: before?.uses ?? 0, candidateUses: after?.uses ?? 0,
          baselineDamagePerUse: before?.damagePerUse ?? null, candidateDamagePerUse: after?.damagePerUse ?? null,
          damagePerUseDelta: before && after ? delta(before.damagePerUse, after.damagePerUse) : null,
          availability: !before ? 'candidate-only' : !after ? 'baseline-only' : 'both' };
      });
    })(),
    caveat: 'Compare like-for-like seeds, encounter factories, controller policies and simulation settings. Differences in configuration can confound balance conclusions. Older reports without analytics can only be compared on summary metrics.',
  };
}

module.exports = { analyzeBattle, aggregateAnalytics, createAnalyticsAccumulator, addBattleAnalytics, finalizeAnalytics, compareStressReports };
