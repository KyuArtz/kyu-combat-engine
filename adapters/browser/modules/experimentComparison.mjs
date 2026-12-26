// Group the report's existing headings and rows into independently readable sections.
export function groupBatchSections(markup) {
  const [overview, ...sections] = markup.split(/<h4>(.*?)<\/h4>/g);
  let result = `<div class="batch-report-overview">${overview}</div><div class="batch-report-sections">`;
  for (let i = 0; i < sections.length; i += 2) {
    result += `<section class="batch-report-section"><h4>${sections[i]}</h4>${sections[i + 1] || ""}</section>`;
  }
  return result + "</div>";
}

export function renderExperimentComparison(comparison, esc) {
  const number = (value, digits = 1) => Number.isFinite(value) ? value.toFixed(digits) : "—";
  const signed = (value, digits = 1, suffix = "") =>
    Number.isFinite(value) ? `${value > 0 ? "+" : ""}${value.toFixed(digits)}${suffix}` : "—";
  const warnings = (comparison.warnings || []).map((warning) => `<li>${esc(warning)}</li>`).join("");
  const metric = (label, before, after, delta) => `<div class="comparison-metric">
    <strong>${label}</strong><span>Imported <b>${before}</b></span>
    <span>Latest <b>${after}</b></span><small>Change ${delta}</small></div>`;
  let content;
  if (comparison.kind === "batch") {
    const { baseline: a, candidate: b, delta: d } = comparison;
    const percent = (v) => Number.isFinite(v) ? `${number(v * 100)}%` : "—";
    content = `<div class="comparison-metrics">
      ${metric("Win rate", percent(a.winRate), percent(b.winRate), signed(d.winRatePercentagePoints, 1, " pp"))}
      ${metric("Average rounds", number(a.averageRounds), number(b.averageRounds), signed(d.averageRounds))}
      ${metric("Average turns", number(a.averageTurns), number(b.averageTurns), signed(d.averageTurns))}
      ${metric("Completed", number(a.completed, 0), number(b.completed, 0), signed(d.completed, 0))}
      ${metric("Failed", number(a.failed, 0), number(b.failed, 0), signed(d.failed, 0))}
    </div>`;
  } else {
    const teams = (comparison.teamDeltas || []).map((team) => `<div class="comparison-team">
      <strong>${esc(team.team)}</strong><span>Rank ${number(team.baselineRank, 0)} → ${number(team.candidateRank, 0)}</span>
      <span>Win rate change ${signed(team.winRateDelta * 100, 1, " pp")}</span>
      <span>Damage change ${signed(team.averageDamageDelta)}</span></div>`).join("");
    content = `<p class="comparison-summary">${number(comparison.matchedTeams, 0)} matched teams ·
      ${number(comparison.addedTeams?.length, 0)} added · ${number(comparison.removedTeams?.length, 0)} removed</p>
      <div class="comparison-teams">${teams || '<p class="comparison-summary">No matching teams.</p>'}</div>`;
  }
  return `<h3>Comparison results</h3>
    <p class="comparison-summary">Imported baseline → latest session run</p>
    ${warnings ? `<div class="comparison-warnings"><strong>Comparability warnings</strong><ul>${warnings}</ul></div>` : ""}
    ${content}
    <details class="comparison-raw"><summary>Raw comparison JSON</summary><pre>${esc(JSON.stringify(comparison, null, 2))}</pre></details>`;
}
