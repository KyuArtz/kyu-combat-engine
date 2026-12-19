const { createEnemyAI } = require("../ai/enemyAI");
const { makeActor } = require("../domain/actors/actorFactory");
const { createActionResolver } = require("./actionResolver");
const { createBattleState } = require("./battleState");
const { createEventBus } = require("./eventBus");
const { emitCombatEvent } = require("./combatEvents");
const { nextFloat } = require("./rng");
const { applyOpeningInitiative } = require("../systems/openingInitiative");
const { createTurnEngine } = require("./turnEngine");
const { createTurnRunner } = require("./turnRunner");
const cooldowns = require("../systems/cooldowns");
const formation = require("../systems/formation");
const { effectiveStat: getEffectiveStat, incomingAttackModifier } = require("../systems/statusEffects");
const { createBattleLog } = require("./battleLog");
const { createHeadlessUI, validateUI } = require("./headlessUI");
const thresholdCombatReadiness = require("../systems/thresholdCombatReadiness");
const { resolveBattleContent } = require("./battleContent");
const { createBattleEncounterFlow } = require("./battleEncounterFlow");
const { selectPlayerRoster } = require("./battlePartySetup");
const { createBattleDamageRuntime } = require("./battleDamage");
const { normalizeStatSet, normalizeSides, assignAndValidateSides, validateStatSet } = require("./battleConfig");

function createBattle({
  // Where log lines go (anything with log()).
  output = console,
  // Prompts and screens. Defaults to a silent headless UI; use ui/terminal.js for terminal play.
  ui = createHeadlessUI(),
  readinessScheduler = thresholdCombatReadiness,
  seed,
  events = createEventBus(),
  // "player-first": the player's side acts first (PvE default). "speed": pure SPD order.
  openingInitiative = "player-first",
  // Who decides each turn. Defaults: the terminal menu for the player's party, the
  // built-in AI for enemies, automatic behaviour for summons. Each is a function or
  // an object with chooseAction(view). See core/controllers.js for headless ones.
  controllers = {},
  // Optional party order by actor id (a permutation of the selected faction roster). When
  // given, the interactive formation prompts are skipped.
  partyOrder,
  // Returns the player roster. Optional when using interactive selection.
  partyFactory = null,
  // Backwards-compatible single-faction picker.
  selectPartyFaction = false,
  // Unified mixed-faction roster selector for interactive play.
  selectPartyCharacters = false,
  // A faction-versus-faction match uses a complete opponent roster instead of PvE waves.
  opponentFactory = null,
  maxActive,
  enemyMaxActive,
  symmetricEvasion = false,
  // Encounter id from data/encounters. Not needed when opponentFactory is given.
  encounter = null,
  onEncounterComplete = () => {},
  // Optional additional effect handlers; registered once alongside the built-in systems handlers.
  effectHandlers = {},
  passiveHandlers = {},
  summonHandlers = {},
  lifecycleHandlers = {},
  maxTurns = Infinity,
  content: contentOverrides = {},
  sides: sideOptions,
  statSet: statSetOptions,
} = {}) {
  const content = resolveBattleContent(contentOverrides);
  const sideDefinitions = normalizeSides(sideOptions);
  const statSet = normalizeStatSet(statSetOptions);
  const allySideId = sideDefinitions.find((side) => side.allegiance === "ally").id;
  const enemySideId = sideDefinitions.find((side) => side.allegiance === "enemy").id;
  if (opponentFactory === null) {
    if (!content.encounters[encounter]) {
      throw new TypeError(
        encounter === null
          ? "No encounter given. Pass an encounter id from data/encounters or an opponentFactory."
          : `Unknown encounter "${encounter}".`,
      );
    }
    content.validateEncounterData(content.encounters[encounter]);
  }
  if (typeof onEncounterComplete !== "function") throw new TypeError("onEncounterComplete must be a function.");
  if (openingInitiative !== "player-first" && openingInitiative !== "speed") {
    throw new TypeError(
      `Unknown openingInitiative "${openingInitiative}". Use "player-first" or "speed".`,
    );
  }
  for (const key of Object.keys(controllers)) {
    if (key !== "player" && key !== "enemy" && key !== "summon") {
      throw new TypeError(`Unknown controller "${key}". Use "player", "enemy" or "summon".`);
    }
  }
  if (partyOrder !== undefined && !(Array.isArray(partyOrder) && partyOrder.every((id) => typeof id === "string"))) {
    throw new TypeError("partyOrder must be an array of actor id strings.");
  }
  if (partyFactory !== null && typeof partyFactory !== "function") throw new TypeError("partyFactory must be a function returning a combat roster.");
  if (typeof selectPartyFaction !== "boolean") throw new TypeError("selectPartyFaction must be a boolean.");
  if (typeof selectPartyCharacters !== "boolean") throw new TypeError("selectPartyCharacters must be a boolean.");
  if (selectPartyFaction && selectPartyCharacters) throw new TypeError("selectPartyFaction and selectPartyCharacters cannot both be enabled.");
  if ((selectPartyFaction || selectPartyCharacters) && partyOrder !== undefined) throw new TypeError("Interactive party selection cannot be combined with partyOrder.");
  if (opponentFactory !== null && typeof opponentFactory !== "function") throw new TypeError("opponentFactory must be a function returning an opponent roster.");
  for (const [key, value] of [["maxActive", maxActive], ["enemyMaxActive", enemyMaxActive]]) {
    if (value !== undefined && (!Number.isInteger(value) || value < 1 || value > 5)) {
      throw new RangeError(`${key} must be an integer from 1 to 5.`);
    }
  }
  if (typeof symmetricEvasion !== "boolean") throw new TypeError("symmetricEvasion must be a boolean.");
  if (maxTurns !== Infinity && (!Number.isInteger(maxTurns) || maxTurns < 1)) {
    throw new RangeError("maxTurns must be a positive integer or Infinity.");
  }
  validateUI(ui);
  const state = createBattleState({ seed, sides: sideDefinitions, statSet });
  if (maxActive !== undefined) state.party.maxActive = maxActive;
  if (enemyMaxActive !== undefined) state.enemyParty.maxActive = enemyMaxActive;
  else if (opponentFactory && maxActive !== undefined) state.enemyParty.maxActive = maxActive;
  const standaloneMatch = Boolean(opponentFactory);
  const random = () => nextFloat(state.rng);
  const ask = ui.ask;
  const { say } = createBattleLog(state, output, events);
  let skillSet;
  const deploymentSelector = ui.createDeploymentSelector({ ask, output });
  const encounterFlow = createBattleEncounterFlow({
    state, encounter, standaloneMatch, content, events, say,
    formation, sideDefinitions, statSet, onEncounterComplete,
  });
  const { queueTriggeredReinforcements, evaluateBattleResult } = encounterFlow;
  const effectiveStat = (actor, stat) => getEffectiveStat(state, actor, stat);
  // Late-bound: assigned once the skills (which define summon behaviour) exist.
  let summonDestroyed = () => {};
  let passiveHooks = {};
  const damageRuntime = createBattleDamageRuntime({
    state, events, say, effectiveStat, formation, queueTriggeredReinforcements,
    getPassiveHooks: () => passiveHooks,
    getSummonDestroyed: () => summonDestroyed,
    getSkillSet: () => skillSet,
  });
  const { applyTargetDamage, trackedHeal, trackedAddShield, trackedAddStatus, trackedTickStatuses, trackedTickShields } = damageRuntime;
  const actionResolver = createActionResolver({
    state,
    effectiveStat,
    applyDamage: applyTargetDamage,
    addStatus: trackedAddStatus,
    say,
    random,
    incomingAttackModifier,
    onEvade: (target, attacker) => passiveHooks.onEvade?.(target, attacker),
    onMiss: (attacker, target) => passiveHooks.onMissedAttack?.(attacker, target),
    symmetricEvasion,
  });

  const context = {
    state,
    statSet,
    effectHandlers: {},
    passiveHandlers: {},
    summonHandlers: {},
    lifecycleHandlers,
    ask,
    output,
    say,
    events,
    random,
    alive: formation.alive,
    addShield: trackedAddShield,
    addStatus: trackedAddStatus,
    applyDamage: applyTargetDamage,
    basicAttack: actionResolver.basicAttack,
    calculateMastery: actionResolver.calculateMastery,
    calculatePhysical: actionResolver.calculatePhysical,
    effectiveStat,
    heal: trackedHeal,
    hitMastery: actionResolver.hitMastery,
    hitPhysical: actionResolver.hitPhysical,
    makeActor,
    pay: cooldowns.pay,
    ready: cooldowns.ready,
    tickCooldowns: cooldowns.tickCooldowns,
    tickShields: trackedTickShields,
    tickStatuses: trackedTickStatuses,
    adjustCR: readinessScheduler.adjustCR,
  };
  context.effectHandlers = typeof effectHandlers === "function" ? effectHandlers(context) : effectHandlers;
  context.passiveHandlers = typeof passiveHandlers === "function" ? passiveHandlers(context) : passiveHandlers;
  context.summonHandlers = typeof summonHandlers === "function" ? summonHandlers(context) : summonHandlers;
  skillSet = content.createSkills(context);
  const { skills, enemySkills, summonTurn } = skillSet;
  summonDestroyed = skillSet.summonDestroyed;
  passiveHooks = skillSet;
  const battleMenu = ui.createBattleMenu(context);
  const enemyAI = createEnemyAI({ ...context, skills: { ...skills, ...enemySkills }, policies: content.enemyPolicies, ready: cooldowns.ready });
  const turnRunner = createTurnRunner({
    state,
    events,
    skills,
    enemyAI,
    summonTurn,
    basicAttack: actionResolver.basicAttack,
    alive: formation.alive,
    ready: cooldowns.ready,
    say,
    formation,
    onEnemySkillTargeted: skillSet.onEnemySkillTargeted,
    onControlSkip: (actor, status) => passiveHooks.onControlSkip?.(actor, status),
    onPassiveDeploy: (actor) => skillSet.onBattleStart([actor]),
    onPassiveUndeploy: (actor) => {
      for (const summon of state.actors.filter((unit) => unit.summon && unit.ownerId === actor.id)) {
        summon.alive = false;
        summon.summonTurns = 0;
      }
    },
    controllers: {
      player: battleMenu,
      enemy: enemyAI.controller,
      summon: { chooseAction: () => ({ type: "summonAuto" }) },
      ...controllers,
    },
  });
  const turnEngine = createTurnEngine({
    ...context,
    onTurnStart: skillSet.onTurnStart,
    onTurnEnd: skillSet.onTurnEnd,
    onRoundStart: skillSet.onRoundStart,
    combatReadiness: readinessScheduler,
    getResult: evaluateBattleResult,
    takeTurn: turnRunner.runTurn,
    meoTurn: summonTurn, // legacy parameter name, used only when no takeTurn is given
    showStatus: ui.showStatus,
    maxTurns,
  });

  async function run() {
    output.log(
      "=== F.O.D. COMBAT SIMULATOR: =======================================================",
    );
    output.log(`Seed: ${state.rng.seed}`);
    const { allyRoster, selectedParty } = await selectPlayerRoster({
      state, selectPartyCharacters, selectPartyFaction, partyFactory, partyOrder,
      deploymentSelector, content, sideId: allySideId, statSet, say,
    });
    assignAndValidateSides(selectedParty, "ally", sideDefinitions);
    validateStatSet(selectedParty, statSet);
    emitCombatEvent(events, "FormationSelected", { ids: selectedParty.map((actor) => actor.id) });
    formation.setupParty(state, selectedParty);
    const encounterDefinition = standaloneMatch ? null : content.encounters[encounter];
    if (!standaloneMatch && !encounterDefinition) throw new Error(`Unknown encounter "${encounter}".`);
    const enemyRoster = standaloneMatch
      ? opponentFactory({ side: "enemy", sideId: enemySideId, statSet })
      : content.createEncounterWaveEnemies(encounter, 0);
    if (!Array.isArray(enemyRoster) || enemyRoster.length < 1) {
      throw new TypeError("opponentFactory must return at least one combatant.");
    }
    assignAndValidateSides(enemyRoster, "enemy", sideDefinitions);
    validateStatSet(enemyRoster, statSet);
    formation.setupEnemyParty(state, enemyRoster);
    const actorsBeforeBattleStart = new Set(state.actors);
    // Battle-start passives are global: both factions and all enemy archetypes receive them.
    // Only deployed combatants activate battle-start passives. Reserve members
    // activate their passives when they enter the field.
    skillSet.onBattleStart([...state.party.active, ...state.enemyParty.active]);
    const initialSummons = state.actors.filter((unit) => !actorsBeforeBattleStart.has(unit) && unit.summon);
    const waves = standaloneMatch
      ? [{ id: "faction-duel", name: "Faction Duel", enemies: [] }]
      : Array.isArray(encounterDefinition.waves)
        ? encounterDefinition.waves
        : [{ id: "main", name: encounterDefinition.name || "Main Wave", enemies: encounterDefinition.enemies }];
    const encounterId = standaloneMatch ? "factionDuel" : encounter;
    state.encounter = {
      id: encounterId, waveIndex: 0,
      waveRosters: waves.map((wave) => (wave.enemies || []).map((entry) => (typeof entry === "string" ? entry : entry.enemy))), enemyDefeatedCount: 0, triggeredReinforcements: [],
      ...(standaloneMatch ? { standalone: true } : {}),
    };
    emitCombatEvent(events, "BattleStarted", { seed: state.rng.seed });
    emitCombatEvent(events, "EncounterStarted", { encounterId, waveCount: waves.length, round: state.round });
    emitCombatEvent(events, "EncounterWaveStarted", {
      encounterId, waveIndex: 1, waveId: waves[0].id || "main", name: waves[0].name || "Main Wave", round: state.round,
    });
    for (const unit of initialSummons) {
      emitCombatEvent(events, "ActorSummoned", { actorId: unit.id, ownerId: unit.ownerId || "unknown", side: unit.side, round: state.round });
    }
    ui.showParty(state.enemyParty, output, "ENEMY FORMATION");
    battleMenu.showParty();

    if (openingInitiative === "player-first") {
      const opening = applyOpeningInitiative(state, effectiveStat, { firstSide: "ally" });
      if (opening.applied) {
        const teamName = String(allyRoster[0]?.faction || "ally");
        say(`The ${teamName.charAt(0).toUpperCase()}${teamName.slice(1)} team seizes the initiative!`);
        emitCombatEvent(events, "OpeningInitiative", opening);
      }
    }

    await turnEngine.runRounds();
    const finalResult = evaluateBattleResult();
    emitCombatEvent(events, "BattleEnded", { result: finalResult, round: state.round });
    output.log(
      `\n=== ${finalResult} ===========================================================================`,
    );
    ui.showStatus(state, output);
    return finalResult;
  }

  return {
    run,
    close: () => {
      ui.close();
    },
    state,
    events,
    // Engine damage entry point (typed damage, shields, incapacitation handling).
    // For tests and dev tools; the game itself deals damage through skills and AI.
    dealDamage: applyTargetDamage,
  };
}

module.exports = { createBattle };