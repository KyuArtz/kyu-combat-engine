const { emitCombatEvent } = require("./combatEvents.js");
const { assignAndValidateSides, validateStatSet } = require("./battleConfig.js");

function createBattleEncounterFlow({ state, encounter, standaloneMatch, content, events, say, formation, sideDefinitions, statSet, onEncounterComplete }) {
  let encounterCompleted = false;
  function queueTriggeredReinforcements(downedActor) {
    const runtime = state.encounter;
    const definition = content.encounters[encounter];
    if (!runtime || runtime.standalone || downedActor.side !== "enemy" || downedActor.summon) return;
    runtime.enemyDefeatedCount++;
    for (const reinforcement of definition.reinforcements || []) {
      if (runtime.triggeredReinforcements.includes(reinforcement.id)) continue;
      if (reinforcement.trigger.type !== "enemyDefeatedCount" || runtime.enemyDefeatedCount < reinforcement.trigger.atLeast) continue;
      const incoming = content.createEncounterReinforcements(encounter, reinforcement.id);
      assignAndValidateSides(incoming, "enemy", sideDefinitions);
      validateStatSet(incoming, statSet);
      runtime.triggeredReinforcements.push(reinforcement.id);
      state.enemyParty.roster.push(...incoming);
      state.enemyParty.reserve.push(...incoming);
      emitCombatEvent(events, "ReinforcementsQueued", {
        encounterId: encounter,
        reinforcementId: reinforcement.id,
        count: incoming.length,
        triggeredByActorId: downedActor.id,
        round: state.round,
      });
      say(`${incoming.length} reinforcements are dispatched to the enemy reserve!`);
    }
  }

  function evaluateBattleResult() {
    const result = formation.result(state);
    if (result !== "VICTORY" || !state.encounter) return result;
    if (encounterCompleted) return result;
    if (standaloneMatch) {
      encounterCompleted = true;
      const rewards = {};
      emitCombatEvent(events, "EncounterCompleted", { encounterId: "factionDuel", result, round: state.round, rewards });
      onEncounterComplete({ encounterId: "factionDuel", result, round: state.round, rewards });
      return result;
    }
    const runtime = state.encounter;
    const definition = content.encounters[encounter];
    const waves = Array.isArray(definition.waves)
      ? definition.waves
      : [{ id: "main", name: definition.name || "Main Wave", enemies: definition.enemies }];
    const currentWave = waves[runtime.waveIndex];
    emitCombatEvent(events, "EncounterWaveCleared", {
      encounterId: encounter, waveIndex: runtime.waveIndex + 1, waveId: currentWave.id || `wave-${runtime.waveIndex + 1}`, round: state.round,
    });
    if (runtime.waveIndex + 1 < waves.length) {
      runtime.waveIndex++;
      const nextWave = waves[runtime.waveIndex];
      const roster = content.createEncounterWaveEnemies(encounter, runtime.waveIndex);
      assignAndValidateSides(roster, "enemy", sideDefinitions);
      validateStatSet(roster, statSet);
      state.enemyParty.roster = roster;
      state.enemyParty.active = roster.slice(0, state.enemyParty.maxActive);
      state.enemyParty.reserve = roster.slice(state.enemyParty.maxActive);
      state.actors = state.actors.filter((actor) => !(actor.side === "enemy" && actor.summon));
      state.actors.push(...state.enemyParty.active);
      for (const actor of state.enemyParty.active) actor.cr = 0;
      emitCombatEvent(events, "EncounterWaveStarted", {
        encounterId: encounter,
        waveIndex: runtime.waveIndex + 1,
        waveId: nextWave.id || `wave-${runtime.waveIndex + 1}`,
        name: nextWave.name || `Wave ${runtime.waveIndex + 1}`,
        round: state.round,
      });
      say(`Enemy reinforcements form the next wave: ${nextWave.name || `Wave ${runtime.waveIndex + 1}`}!`);
      return null;
    }
    if (!encounterCompleted) {
      encounterCompleted = true;
      const rewards = structuredClone(definition.rewards || {});
      emitCombatEvent(events, "EncounterCompleted", { encounterId: encounter, result, round: state.round, rewards });
      onEncounterComplete({ encounterId: encounter, result, round: state.round, rewards });
    }
    return result;
  }
  return { queueTriggeredReinforcements, evaluateBattleResult };
}

module.exports = { createBattleEncounterFlow };
