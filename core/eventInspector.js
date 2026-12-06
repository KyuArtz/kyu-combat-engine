"use strict";
const CATEGORY_BY_TYPE = Object.freeze({
  ActionChosen: "actions", SkillUsed: "actions", BasicAttackUsed: "actions", EnemyTargetChosen: "actions", PartySwitched: "actions", ReserveDeployed: "actions", DecisionRejected: "errors",
  DamageApplied: "damage", Healed: "damage", ShieldGained: "effects", ShieldExpired: "effects", StatusApplied: "effects", StatusCleansed: "effects", StatusExpired: "effects",
  ActorDied: "state", ActorSummoned: "state", ActorSummonExpired: "state", TurnStarted: "state", TurnEnded: "state", RoundStarted: "state", RoundEnded: "state", BattleStarted: "state", BattleEnded: "state", EncounterStarted: "state", EncounterWaveStarted: "state", EncounterWaveCleared: "state", EncounterCompleted: "state", OpeningInitiative: "state", FormationSelected: "state", ReinforcementsQueued: "state",
  Log: "log",
});
const LABEL_BY_TYPE = Object.freeze({
  ActionChosen: "Action chosen", SkillUsed: "Skill used", BasicAttackUsed: "Basic attack", EnemyTargetChosen: "AI target choice", DecisionRejected: "Decision rejected", DamageApplied: "Damage applied", Healed: "Healing", ShieldGained: "Shield gained", ShieldExpired: "Shield expired", StatusApplied: "Status applied", StatusCleansed: "Status cleansed", StatusExpired: "Status expired", ActorDied: "Actor defeated", ActorSummoned: "Summon created", PartySwitched: "Party switched", ReserveDeployed: "Reserve deployed", ActorSummonExpired: "Summon expired", TurnStarted: "Turn started", TurnEnded: "Turn ended", RoundStarted: "Round started", RoundEnded: "Round ended", BattleStarted: "Battle started", BattleEnded: "Battle ended", EncounterStarted: "Encounter started", EncounterWaveStarted: "Wave started", EncounterWaveCleared: "Wave cleared", EncounterCompleted: "Encounter completed", OpeningInitiative: "Initiative adjusted", FormationSelected: "Formation selected", ReinforcementsQueued: "Reinforcements queued", Log: "Combat message",
});
function categoryForEvent(type) { return CATEGORY_BY_TYPE[type] || "other"; }
function labelForEvent(type) { return LABEL_BY_TYPE[type] || String(type || "Unknown event").replace(/([a-z])([A-Z])/g, "$1 $2"); }
function filterEvents(events, category = "all") { return (Array.isArray(events) ? events : []).filter((event) => category === "all" || categoryForEvent(event.type) === category); }
function summarizeEvent(event) {
  const type = event?.type || "Unknown";
  const actor = event.actorId || event.sourceId || event.targetId || event.incomingId || event.ownerId;
  const details = [];
  if (event.skillKey) details.push(`skill: ${event.skillKey}`);
  if (event.targetId) details.push(`target: ${event.targetId}`);
  if (event.kind) details.push(`kind: ${event.kind}`);
  if (event.hpLoss !== undefined) details.push(`HP loss: ${event.hpLoss}`);
  if (event.healed !== undefined) details.push(`healed: ${event.healed}`);
  if (event.absorbedAmount !== undefined) details.push(`shield absorbed: ${event.absorbedAmount}`);
  if (event.statusId) details.push(`status: ${event.statusId}`);
  if (event.reason) details.push(`reason: ${event.reason}`);
  if (event.strategy) details.push(`strategy: ${event.strategy}`);
  if (Array.isArray(event.candidates) && event.candidates.length) details.push(`odds: ${event.candidates.slice(0, 3).map((c) => `${c.id} ${c.chance}%`).join(", ")}`);
  return { label: labelForEvent(type), category: categoryForEvent(type), actor: actor || null, details };
}
module.exports = { CATEGORY_BY_TYPE, LABEL_BY_TYPE, categoryForEvent, labelForEvent, filterEvents, summarizeEvent };
