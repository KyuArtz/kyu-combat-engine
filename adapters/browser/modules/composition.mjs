import { visualGroups } from "./visualGroups.mjs";
import { unitIconUrl } from "./contentAssets.mjs";

export function createComposition(ctx) {
function renderCompositionPool() {
  const pool = ctx.$("composition-pool");
  if (!pool) return;
  pool.innerHTML = ctx.characters
    .map((c) => {
      const search = [c.name, c.codename, c.subtitle, c.role, c.faction,
        ...[].concat(c.roles || [], c.factions || [], c.masteries || [])]
        .filter(Boolean).join(" ").toLowerCase();
      return `<label class="composition-option" data-search="${ctx.esc(search)}">
        <span class="composition-option-head">
          <span class="unit-icon-frame composition-unit-icon"><img src="${ctx.esc(unitIconUrl(c.id))}" alt="" loading="lazy"></span>
          <span class="composition-option-copy"><strong>${ctx.esc(c.name)}</strong><small>${ctx.esc(c.codename || c.subtitle || "")}</small></span>
          <input type="checkbox" value="${ctx.esc(c.id)}" aria-label="Select ${ctx.esc(c.name)}" ${ctx.compositionCandidates.has(c.id) ? "checked" : ""}>
        </span>
        ${visualGroups(c, ctx.getProfileId(), ctx.esc)}
      </label>`;
    })
    .join("");
  pool.querySelectorAll("input[type=checkbox]").forEach((input) =>
    input.addEventListener("change", () => {
      if (input.checked) {
        if (ctx.compositionCandidates.size >= 10) {
          input.checked = false;
          ctx.toast("Candidate pool is limited to 10 characters.");
          return;
        }
        ctx.compositionCandidates.add(input.value);
      } else ctx.compositionCandidates.delete(input.value);
      updateCompositionSelection();
    }),
  );
  const search = ctx.$("composition-search");
  if (search) search.oninput = () => filterCompositionPool();
  const clear = ctx.$("composition-clear");
  if (clear) clear.onclick = () => {
    ctx.compositionCandidates.clear();
    pool.querySelectorAll("input[type=checkbox]").forEach((input) => { input.checked = false; });
    updateCompositionSelection();
  };
  filterCompositionPool();
  updateCompositionSelection();
}
function filterCompositionPool() {
  const query = (ctx.$("composition-search")?.value || "").trim().toLowerCase();
  let visible = 0;
  ctx.$("composition-pool")?.querySelectorAll(".composition-option").forEach((card) => {
    card.hidden = Boolean(query && !card.dataset.search.includes(query));
    if (!card.hidden) visible++;
  });
  const empty = ctx.$("composition-empty");
  if (empty) empty.hidden = visible > 0;
}
async function downloadExperiment(report, format, label = "") {
  const response = await fetch("/api/experiments/export", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ report, format, label }),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Export failed");
  }
  const blob = await response.blob(),
    url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = `combatlab-${report.ranking ? "composition" : "batch"}-experiment.${format}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
function exportControls(report) {
  return `<div class="experiment-export-actions"><button type="button" data-exp-export="json">EXPORT JSON</button><button type="button" data-exp-export="csv">EXPORT CSV</button></div>`;
}
function wireExportControls(container, report) {
  container.querySelectorAll("[data-exp-export]").forEach((button) =>
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        await downloadExperiment(report, button.dataset.expExport);
        ctx.toast(
          `Experiment exported as ${button.dataset.expExport.toUpperCase()}.`,
        );
      } catch (error) {
        ctx.toast(error.message);
      } finally {
        button.disabled = false;
      }
    }),
  );
}
function updateImportCompareButton() {
  const button = ctx.$("compare-imported");
  if (button)
    button.disabled =
      !ctx.importedExperiment ||
      !(ctx.importedExperiment.kind === "batch"
        ? ctx.latestBatchReport
        : ctx.latestCompositionReport);
}
function updateCompositionSelection() {
  const count = ctx.compositionCandidates.size;
  const label = ctx.$("composition-selected-count");
  if (label) label.textContent = `${count} / 10 selected`;
  const clear = ctx.$("composition-clear");
  if (clear) clear.disabled = count === 0;
  const size = ctx.$("composition-team-size");
  if (size) {
    [...size.options].forEach((o) => (o.disabled = Number(o.value) > count));
    if (Number(size.value) > count) size.value = String(Math.max(2, count));
  }
}
function renderCompositionResults(report) {
  const ci = (interval) =>
    interval && interval.lower != null && interval.upper != null
      ? `${Math.round(interval.lower * 100)}–${Math.round(interval.upper * 100)}%`
      : `n/a`;
  const rows = (report.ranking || [])
    .slice(0, 12)
    .map((team) => {
      const coverage = (report.roleCoverage?.teamRoleCoverage || []).find(
        (x) => x.rank === team.rank,
      );
      const stats = team.statistics || {};
      const significant = stats.comparison?.significantAt05;
      return `<article class="composition-result"><div class="composition-rank">#${team.rank}</div><div class="composition-team"><strong>${team.names.map(ctx.esc).join(" + ")}</strong><small>${team.roles.map(ctx.esc).join(" · ") || "Roles unavailable"}</small>${coverage ? `<small class="role-coverage">Coverage ${coverage.coverageCount}/${coverage.coverageMax}: ${coverage.present.map(ctx.esc).join(" · ") || "None"}${coverage.missing.length ? ` · Missing ${coverage.missing.map(ctx.esc).join(", ")}` : ""}</small>` : ""}<small class="statistics-note">95% CI ${ci(stats.winRate?.confidence95)}${stats.comparison?.adjustedPValue != null ? ` · adjusted p ${stats.comparison.adjustedPValue.toFixed(3)}` : ""}${significant ? ` · statistically flagged` : ` · not significant`}</small><small class="statistics-note">Enemy AI valid decisions ${team.aiValidDecisionRate == null ? "n/a" : `${Math.round(team.aiValidDecisionRate * 100)}%`} · no observed effect ${team.aiNoObservedEffectRate == null ? "n/a" : `${Math.round(team.aiNoObservedEffectRate * 100)}%`}</small></div><div class="composition-stat"><span>WIN RATE</span><b>${Math.round(team.winRate * 100)}%</b></div><div class="composition-stat"><span>SURVIVAL</span><b>${Math.round(team.averageSurvival * 100)}%</b></div><div class="composition-stat"><span>AVG ROUNDS</span><b>${Number(team.averageRounds || 0).toFixed(1)}</b></div><div class="composition-stat"><span>DIFFICULTY / 100</span><b>${team.averageDifficultyScore == null ? "n/a" : Number(team.averageDifficultyScore).toFixed(1)}</b></div></article>`;
    })
    .join("");
  const best = report.summary?.best;
  const coverage = report.roleCoverage?.roleBuckets || [];

  const roleRows = coverage
    .map(
      (r) =>
        `<div class="role-category"><span>${ctx.esc(r.label)}</span><b>${r.teamsWithRole} team(s)</b></div>`,
    )
    .join("");
  const pooled = report.summary?.pooledWinRateConfidence95;
  return `<div class="composition-overview"><div class="batch-metric"><span>Teams tested</span><strong>${report.config.testedCompositions}/${report.config.totalCombinations}</strong></div><div class="batch-metric"><span>Battles per team</span><strong>${report.config.battlesPerTeam}</strong></div><div class="batch-metric"><span>Average team win rate</span><strong>${Math.round(report.summary.averageWinRate * 100)}%</strong></div><div class="batch-metric"><span>Top team win rate</span><strong>${best ? Math.round(best.winRate * 100) : 0}%</strong></div></div>${pooled ? `<p class="composition-note">Pooled win rate: ${Math.round(report.summary.pooledWinRate * 100)}% · 95% CI ${ci(pooled)} (${report.summary.pooledWins}/${report.summary.pooledTrials} wins)</p>` : ""}<p class="composition-note">${ctx.esc(report.statisticalNote || "These results are observational and should not be interpreted as causal evidence.")}</p>${report.config.truncated ? `<p class="composition-note">Combination count exceeds the 40-team analysis cap. Results show a deterministic sample of 40 combinations from the full candidate pool.</p>` : ""}<h4>Team ranking <small>sorted by win rate, survival, then average rounds</small></h4>${rows || '<div class="inspector-empty">No compositions analyzed.</div>'}<section class="role-coverage-analysis"><h4>Role coverage <small>heuristic role buckets</small></h4><div class="role-coverage-grid">${roleRows}</div><p class="composition-note">${ctx.esc(report.roleCoverage?.interpretation || "Role coverage is heuristic and not a performance score.")}</p></section>`;
}

  return { renderCompositionPool, exportControls, wireExportControls, updateImportCompareButton, renderCompositionResults };
}
