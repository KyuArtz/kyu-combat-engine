"use strict";

const ROLE_BUCKETS = [
  { id: "tank", label: "Tank", pattern: /tank|guardian|defender|fortress|protector/i },
  { id: "healer", label: "Healer", pattern: /heal|medic|healer|field medic/i },
  { id: "damage", label: "Damage", pattern: /damage|striker|assassin|warrior|mage|dps|artillery|executioner/i },
  { id: "control", label: "Control", pattern: /control|disrupt|sentinel|debuff|binder|tether/i },
  { id: "support", label: "Support", pattern: /support|buffer|catalyst|tactician/i },
  { id: "utility", label: "Utility", pattern: /utility|scout|recon|hacker|cipher|engineer/i },
];
function classifyRoles(character) {
  const raw = [...(Array.isArray(character.roles) ? character.roles : []), character.role, character.title, character.codename].filter(Boolean).join(" ");
  const found = ROLE_BUCKETS.filter(bucket => bucket.pattern.test(raw)).map(bucket => bucket.id);
  return found.length ? found : ["other"];
}
function analyzeRoleCoverage(ranking, roster, battlesPerTeam = 1) {
  const characterById = new Map(roster.map(c => [c.id, c]));
  const roleCounts = Object.fromEntries([...ROLE_BUCKETS, {id: "other", label: "Other"}].map(r => [r.id, 0]));
  const roleCoverage = ranking.map(team => {
    const buckets = new Set(team.characterIds.flatMap(id => classifyRoles(characterById.get(id) || {})));
    buckets.forEach(b => { if (roleCounts[b] !== undefined) roleCounts[b]++; });
    const duplicateBuckets = ROLE_BUCKETS.filter(r => team.characterIds.filter(id => classifyRoles(characterById.get(id) || {}).includes(r.id)).length > 1).map(r => r.label);
    const present = ROLE_BUCKETS.filter(r => buckets.has(r.id)).map(r => r.label);
    const missing = ROLE_BUCKETS.filter(r => !buckets.has(r.id)).map(r => r.label);
    return { rank: team.rank, present, missing, duplicate: duplicateBuckets, coverageCount: present.length, coverageMax: ROLE_BUCKETS.length, coveragePercent: Math.round(present.length / ROLE_BUCKETS.length * 100), roleBuckets: [...buckets] };
  });
  return { roleBuckets: [...ROLE_BUCKETS.map(({id,label}) => ({id,label,teamsWithRole:roleCounts[id]})), {id: "other", label: "Other", teamsWithRole: roleCounts.other}], teamRoleCoverage: roleCoverage, interpretation: "Role buckets are heuristic labels inferred from profile role text; coverage indicates breadth, not effectiveness." };
}
module.exports = { ROLE_BUCKETS, classifyRoles, analyzeRoleCoverage };
