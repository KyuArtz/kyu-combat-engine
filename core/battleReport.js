const REPORT_VERSION = 1;

/** Build a compact, deterministic battle report from recorded combat events. */
function createBattleReport(events = [], actorMetadata = []) {
  if (!Array.isArray(events)) throw new TypeError("Battle report requires an event array.");
  const actors = {}, factions = {}, skills = {}, rounds = new Set();
  const metaById = new Map((Array.isArray(actorMetadata) ? actorMetadata : []).filter(x => x && x.id).map(x => [x.id, x]));
  let result = null, eventCount = 0, turns = 0, currentActor = null;
  const actorFor = (id) => { if (!actors[id]) { const meta=metaById.get(id)||{}; actors[id]={ actorId:id, name:meta.name||id, faction:meta.faction||null, side:meta.side||null, turns:0, skillsUsed:0, damageDealt:0, hpDamageDealt:0, shieldDamage:0, damageReceived:0, healingReceived:0, healingGiven:0, kOs:0, statusesApplied:0, shieldsGenerated:0, rejectedActions:0 }; if(actors[id].faction) factionFor(actors[id].faction); } return actors[id]; };
  const factionFor = (key) => factions[key] ||= { faction: key, damageDealt: 0, damageReceived: 0, healingReceived: 0, kOs: 0, turns: 0 };
  for (const meta of metaById.values()) actorFor(meta.id);
  for (const ev of events) {
    if (!ev || typeof ev.type !== "string") continue;
    eventCount++;
    if (Number.isFinite(ev.round)) rounds.add(ev.round);
    if (ev.type === "TurnStarted") { turns++; currentActor = ev.actorId; const a = actorFor(ev.actorId); a.side ||= ev.side; a.turns++; if (a.faction) factionFor(a.faction).turns++; }
    if (ev.type === "SkillUsed") { const a=actorFor(ev.actorId); a.skillsUsed++; const key=`${ev.actorId}:${ev.skillKey}`; skills[key] ||= { actorId: ev.actorId, skillKey: ev.skillKey, uses: 0 }; skills[key].uses++; }
    if (ev.type === "DamageApplied") { const dealt=Math.max(0,Number(ev.hpLoss||0)+Number(ev.absorbedAmount||0)); if(ev.sourceId){const a=actorFor(ev.sourceId);a.damageDealt+=dealt;a.hpDamageDealt+=Math.max(0,Number(ev.hpLoss||0));a.shieldDamage+=Math.max(0,Number(ev.absorbedAmount||0));if(ev.sourceSide)a.side ||= ev.sourceSide; if(a.faction)factionFor(a.faction).damageDealt+=dealt;} if(ev.targetId){const t=actorFor(ev.targetId);t.damageReceived+=dealt;if(t.faction)factionFor(t.faction).damageReceived+=dealt;} }
    if (ev.type === "Healed") { const target=actorFor(ev.targetId), actual=Math.max(0,Number(ev.healed||0));target.healingReceived+=actual;if(target.faction)factionFor(target.faction).healingReceived+=actual;if(currentActor){actorFor(currentActor).healingGiven+=actual;} }
    if (ev.type === "ShieldGained" && ev.targetId) actorFor(ev.targetId).shieldsGenerated+=Math.max(0,Number(ev.amount||0));
    if (ev.type === "StatusApplied" && ev.targetId) actorFor(ev.targetId).statusesApplied++;
    if (ev.type === "ActorDied" && ev.actorId) {const a=actorFor(ev.actorId);a.kOs++;if(a.faction)factionFor(a.faction).kOs++;}
    if (ev.type === "DecisionRejected" && ev.actorId) actorFor(ev.actorId).rejectedActions++;
    if (ev.type === "BattleEnded") result=ev.result;
  }
  return { version: REPORT_VERSION, outcome: result, rounds: rounds.size ? Math.max(...rounds) : 0, turns, eventCount, actors: Object.values(actors).sort((a,b)=>b.damageDealt-a.damageDealt), factions: Object.values(factions).sort((a,b)=>b.damageDealt-a.damageDealt), skills: Object.values(skills).sort((a,b)=>b.uses-a.uses) };
}
module.exports = { REPORT_VERSION, createBattleReport };
