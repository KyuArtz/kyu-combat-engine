"use strict";
const EXPERIMENT_SCHEMA = "combat-lab-experiment-1";
function classifyReport(report) {
  if (report?.version === "combat-lab-batch-1" && report.summary && report.config) return "batch";
  if (report?.ranking && report?.config && report?.summary) return "composition";
  throw new TypeError("Unsupported experiment report. Expected a batch or composition report.");
}
function createExperiment(report, { label = "", createdAt = new Date().toISOString() } = {}) {
  const kind = classifyReport(report);
  return { schema: EXPERIMENT_SCHEMA, kind, label: String(label).slice(0, 160), createdAt, profile: report.profile || null, report };
}
function validateExperiment(input) {
  const issues = [];
  if (!input || typeof input !== "object" || Array.isArray(input)) return { valid: false, issues: ["Experiment must be a JSON object."] };
  if (input.schema !== EXPERIMENT_SCHEMA) issues.push(`Unsupported schema: ${String(input.schema || "missing")}`);
  if (! ["batch", "composition"].includes(input.kind)) issues.push("kind must be batch or composition.");
  try { const actual = classifyReport(input.report); if (actual !== input.kind) issues.push(`kind mismatch: envelope says ${input.kind}, report is ${actual}.`); }
  catch (error) { issues.push(error.message); }
  if (!input.profile || typeof input.profile.id !== "string") issues.push("profile identity is missing.");
  if (input.kind === "batch" && input.report?.summary && (!Number.isFinite(input.report.summary.completed) || !Number.isFinite(input.report.summary.winRate))) issues.push("batch summary metrics are malformed.");
  if (input.kind === "composition" && !Array.isArray(input.report?.ranking)) issues.push("composition ranking must be an array.");
  return { valid: issues.length === 0, issues };
}
function csvCell(value) {
  if (value == null) return "";
  const text = typeof value === "object" ? JSON.stringify(value) : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}
function toCSV(experiment) {
  const check = validateExperiment(experiment); if (!check.valid) throw new TypeError(`Invalid experiment: ${check.issues.join("; ")}`);
  const report = experiment.report;
  const rows = [];
  if (experiment.kind === "batch") {
    rows.push(["recordType","profileId","profileName","label","createdAt","battlesRequested","battlesCompleted","failures","winRate","averageRounds","averageTurns","seed","battleResult","battleRounds","battleTurns","eventCount","actorId","characterName","damagePerAppearance","survivalRate","appearances","skillKey","skillUses","damagePerUse"]);
    const base = ["summary", experiment.profile.id, experiment.profile.name || "", experiment.label, experiment.createdAt, report.summary.requested, report.summary.completed, report.summary.failed, report.summary.winRate, report.summary.averageRounds, report.summary.averageTurns];
    if (!(report.battleSummaries || []).length) rows.push([...base, "", "", "", "", "", "", "", "", "", "", "", ""]);
    for (const b of report.battleSummaries || []) rows.push([...base, b.seed, b.result, b.rounds, b.turns, b.eventCount, "", "", "", "", "", "", ""]);
    for (const character of report.analytics?.perCharacter || []) rows.push(["character",experiment.profile.id,experiment.profile.name||"",experiment.label,experiment.createdAt,"","","","","","","","","","",character.actorId,character.name,character.damagePerAppearance,character.survivalRate,character.appearances,"","",""]);
    for (const skill of report.analytics?.perSkill || []) rows.push(["skill",experiment.profile.id,experiment.profile.name||"",experiment.label,experiment.createdAt,"","","","","","","","","","",skill.actorId,"","","","",skill.skillKey,skill.uses,skill.damagePerUse]);
  } else {
    rows.push(["recordType","profileId","profileName","label","createdAt","rank","characterIds","names","roles","factions","completed","failed","wins","losses","draws","winRate","averageSurvival","averageRemainingHp","averageRounds","averageTurns","averageDamage","roleCoverage","statistics"]);
    for (const team of report.ranking || []) rows.push(["composition",experiment.profile.id,experiment.profile.name || "",experiment.label,experiment.createdAt,team.rank,team.characterIds,team.names,team.roles,team.factions,team.completed,team.failed,team.wins,team.losses,team.draws,team.winRate,team.averageSurvival,team.averageRemainingHp,team.averageRounds,team.averageTurns,team.averageDamage,report.roleCoverage?.teamRoleCoverage?.find(x=>x.rank===team.rank)||null,team.statistics||null]);
  }
  return rows.map(row => row.map(csvCell).join(",")).join("\r\n");
}
function compareExperiments(a, b) {
  const va = validateExperiment(a), vb = validateExperiment(b);
  if (!va.valid || !vb.valid) throw new TypeError(`Cannot compare invalid experiments: ${[...va.issues, ...vb.issues].join("; ")}`);
  const warnings = [];
  if (a.kind !== b.kind) throw new TypeError("Experiment types differ; batch reports cannot be compared with composition reports.");
  if (a.profile.id !== b.profile.id) warnings.push("Profile IDs differ; this is not a same-profile comparison.");
  const sameConfig = JSON.stringify(a.report.config) === JSON.stringify(b.report.config);
  if (!sameConfig) warnings.push("Experiment configurations differ; results may not be directly comparable.");
  if (a.kind === "batch") {
    const x=a.report.summary, y=b.report.summary;
    return { kind:"batch", profileMatch:a.profile.id===b.profile.id, sameConfig, warnings, baseline:{winRate:x.winRate,averageRounds:x.averageRounds,averageTurns:x.averageTurns,completed:x.completed,failed:x.failed}, candidate:{winRate:y.winRate,averageRounds:y.averageRounds,averageTurns:y.averageTurns,completed:y.completed,failed:y.failed}, delta:{winRate:y.winRate-x.winRate,winRatePercentagePoints:(y.winRate-x.winRate)*100,averageRounds:y.averageRounds-x.averageRounds,averageTurns:y.averageTurns-x.averageTurns,completed:y.completed-x.completed,failed:y.failed-x.failed} };
  }
  const keyed = (report) => new Map((report.ranking||[]).map(row=>[(row.characterIds||[]).slice().sort().join("|"),row]));
  const left=keyed(a.report), right=keyed(b.report), teamDeltas=[];
  for(const [key,old] of left){const now=right.get(key);if(!now)continue;teamDeltas.push({team:key,baselineRank:old.rank,candidateRank:now.rank,rankDelta:old.rank-now.rank,baselineWinRate:old.winRate,candidateWinRate:now.winRate,winRateDelta:now.winRate-old.winRate,baselineAverageDamage:old.averageDamage,candidateAverageDamage:now.averageDamage,averageDamageDelta:(now.averageDamage||0)-(old.averageDamage||0)});}
  return {kind:"composition",profileMatch:a.profile.id===b.profile.id,sameConfig,warnings,baselineTeams:left.size,candidateTeams:right.size,matchedTeams:teamDeltas.length,addedTeams:[...right.keys()].filter(k=>!left.has(k)),removedTeams:[...left.keys()].filter(k=>!right.has(k)),teamDeltas};
}
module.exports = { EXPERIMENT_SCHEMA, classifyReport, createExperiment, validateExperiment, toCSV, compareExperiments };
