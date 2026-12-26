export function createReports({ $, esc }) {
function renderDiagnostics(data) {
  const diagnostics = data.diagnostics || {
    status: "idle",
    counts: { errors: 0, warnings: 0, total: 0 },
    issues: [],
  };
  const status = $("diagnostics-status");
  status.textContent = (diagnostics.status || "idle").toUpperCase();
  status.className = `diagnostic-status ${esc(diagnostics.status || "idle")}`;
  const counts = diagnostics.counts || { errors: 0, warnings: 0, total: 0 };
  $("diagnostics-summary").textContent =
    `${counts.errors || 0} errors · ${counts.warnings || 0} warnings · ${counts.total || 0} findings`;
  const issues = diagnostics.issues || [];
  $("diagnostics-issues").innerHTML = issues.length
    ? issues
        .map(
          (issue) =>
            `<div class="diagnostic-issue ${esc(issue.severity)}"><span class="diagnostic-severity">${esc(issue.severity.toUpperCase())}</span><strong>${esc(issue.code)}</strong><p>${esc(issue.message)}</p>${issue.actorId ? `<small>ACTOR: ${esc(issue.actorId)}</small>` : ""}</div>`,
        )
        .join("")
    : `<div class="diagnostics-clean">${diagnostics.status === "healthy" ? "No integrity issues detected." : "Start a battle to run diagnostics."}</div>`;
}
function renderBatchReport(report) {
  const summary = report.summary || {},
    analytics = report.analytics || {},
    perCharacter = analytics.perCharacter || [],
    perSkill = analytics.perSkill || [],
    waves = analytics.waves || [],
    enemyAi = analytics.ai?.perEnemy || [],
    outcomes = summary.outcomes || {};
  const outcomeRows = Object.entries(outcomes)
    .map(
      ([name, count]) =>
        `<div class="batch-metric"><span>${esc(name)}</span><strong>${count}</strong></div>`,
    )
    .join("");
  const top = perCharacter
    .slice()
    .sort((a, b) => (b.damagePerAppearance || 0) - (a.damagePerAppearance || 0))
    .slice(0, 5)
    .map(
      (a) =>
        `<div class="batch-row"><span>${esc(a.name || a.actorId)}</span><b>${Math.round(a.damagePerAppearance || 0).toLocaleString()} dmg / appearance</b><small>${Math.round((a.survivalRate || 0) * 100)}% survival · ${a.appearances || 0} appearances</small></div>`,
    )
    .join("");
  const skill = perSkill
    .slice()
    .sort((a, b) => (b.uses || 0) - (a.uses || 0))
    .slice(0, 6)
    .map(
      (a) =>
        `<div class="batch-row"><span>${esc(a.actorId)} · ${esc(a.skillKey)}</span><b>${a.uses || 0} uses</b><small>${Math.round(a.damagePerUse || 0).toLocaleString()} dmg/use</small></div>`,
    )
    .join("");
  const difficulty = analytics.encounter || {};
  const ai = analytics.ai || {};
  const aiRows = enemyAi.slice().sort((a, b) => (b.decisions || 0) - (a.decisions || 0)).slice(0, 6).map((a) =>
    `<div class="batch-row"><span>${esc(a.actorId)}</span><b>${a.decisions || 0} accepted · ${a.rejectedDecisions || 0} rejected</b><small>${Math.round((a.noObservedEffect || 0) / Math.max(1, a.decisions || 0) * 100)}% no-observed-effect · ${a.targetChoices || 0} target choices · ${esc(Object.keys(a.strategies || {}).join(', ') || 'no target data')}</small></div>`).join("");
  const waveRows = waves.map((wave) =>
    `<div class="batch-row"><span>Wave ${wave.waveIndex} · ${esc(wave.name || wave.waveId)}</span><b>${wave.averageDurationRounds ?? '—'} avg rounds</b><small>${Math.round(wave.allyDamage || 0)} ally dmg · ${Math.round(wave.enemyDamage || 0)} enemy dmg · ${wave.enemyKnockouts || 0} enemy KOs · ${wave.reinforcementsQueued || 0} reinforcements queued</small></div>`).join("");
  const analyticsSummary = `<div class="batch-overview"><div class="batch-metric"><span>Avg difficulty</span><strong>${Number(difficulty.averageDifficultyScore || 0).toFixed(1)}/100</strong></div><div class="batch-metric"><span>Difficulty sample</span><strong>${esc(difficulty.sampleQuality || 'unknown')}</strong></div><div class="batch-metric"><span>Valid enemy decisions</span><strong>${Math.round((ai.validDecisionRate ?? 1) * 100)}%</strong></div><div class="batch-metric"><span>No observed effect</span><strong>${Math.round((ai.noObservedEffectRate || 0) * 100)}%</strong></div><div class="batch-metric"><span>Reinforcements</span><strong>${analytics.reinforcements?.queued || 0}</strong></div></div>`;
  const battles = (report.battleSummaries || [])
    .slice(0, 12)
    .map(
      (b) =>
        `<div class="batch-row"><span>Seed ${b.seed}</span><b>${esc(b.result)}</b><small>${b.rounds} rounds · ${b.eventCount} events</small></div>`,
    )
    .join("");
  return `<div class="batch-overview"><div class="batch-metric"><span>Win rate</span><strong>${Math.round((summary.winRate || 0) * 100)}%</strong></div><div class="batch-metric"><span>Completed</span><strong>${summary.completed || 0}/${summary.requested || 0}</strong></div><div class="batch-metric"><span>Avg rounds</span><strong>${Number(summary.averageRounds || 0).toFixed(1)}</strong></div><div class="batch-metric"><span>Avg turns</span><strong>${Number(summary.averageTurns || 0).toFixed(1)}</strong></div><div class="batch-metric"><span>Elapsed</span><strong>${summary.elapsedMs || 0} ms</strong></div>${outcomeRows}</div><h4>Encounter difficulty & AI quality</h4>${analyticsSummary}<p class="analytics-caveat">Difficulty is a heuristic; AI no-observed-effect counts only events represented in the combat log and does not prove an action was tactically useless.</p><h4>Enemy decision diagnostics</h4>${aiRows || '<div class="inspector-empty">No enemy AI decision telemetry.</div>'}<h4>Wave breakdown</h4>${waveRows || '<div class="inspector-empty">No multi-wave encounter telemetry.</div>'}<h4>Character performance leaders</h4>${top || '<div class="inspector-empty">No character analytics.</div>'}<h4>Skill usage trends</h4>${skill || '<div class="inspector-empty">No skill analytics.</div>'}<h4>Recent battle seeds</h4>${battles || '<div class="inspector-empty">No battle summaries.</div>'}${report.failures?.length ? `<h4>Failures</h4>${report.failures.map((f) => `<div class="batch-row failure"><span>Seed ${f.seed}</span><b>${esc(f.message)}</b></div>`).join("")}` : ""}`;
}
function renderBattleReport(report) {
  const status = $("report-status"),
    summary = $("report-summary"),
    content = $("report-content");
  if (!report) {
    status.textContent = "WAITING";
    status.className = "diagnostic-status idle";
    summary.textContent = "Report will be generated when the battle concludes.";
    content.innerHTML = "";
    return;
  }
  status.textContent = "READY";
  status.className = "diagnostic-status healthy";
  summary.textContent = `${report.outcome || "Battle complete"} · ${report.rounds || 0} rounds · ${report.turns || 0} turns · ${report.eventCount || 0} events`;
  const actors = report.actors || [],
    skills = report.skills || [],
    factions = report.factions || [];
  const top = actors
    .slice(0, 5)
    .map(
      (a) =>
        `<div class="report-stat"><strong>${esc(a.name || a.actorId)}</strong><span>${Math.round(a.damageDealt || 0).toLocaleString()} damage</span><small>${a.turns || 0} turns · ${a.skillsUsed || 0} skills · ${a.kOs || 0} KOs</small></div>`,
    )
    .join("");
  const skillRows = skills
    .slice(0, 8)
    .map(
      (s) =>
        `<div class="report-row"><span>${esc(s.actorId)} · ${esc(s.skillKey)}</span><b>${s.uses}×</b></div>`,
    )
    .join("");
  const factionRows = factions
    .map(
      (f) =>
        `<div class="report-row"><span>${esc(f.faction)}</span><b>${Math.round(f.damageDealt || 0).toLocaleString()} dmg</b><small>${Math.round(f.damageReceived || 0).toLocaleString()} received · ${f.kOs || 0} KOs</small></div>`,
    )
    .join("");
  content.innerHTML = `<h4>Performance leaders</h4>${top || '<div class="inspector-empty">No actor metrics recorded.</div>'}<h4>Skill usage</h4>${skillRows || '<div class="inspector-empty">No skill use recorded.</div>'}<h4>Faction summary</h4>${factionRows || '<div class="inspector-empty">Faction totals unavailable.</div>'}`;
}
  return { renderDiagnostics, renderBatchReport, renderBattleReport };
}
