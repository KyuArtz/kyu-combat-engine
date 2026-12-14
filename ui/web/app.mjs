import { initWorkspaceTabs, initArenaFullscreen } from "./modules/workspace.mjs";
import { createCombatPresentation } from "./modules/combatPresentation.mjs";
const $ = (id) => document.getElementById(id);
const factionColors = {
  dracona: ["#553c42", "#d47d64"],
  abyssal: ["#433c62", "#a68ed7"],
  bloomforge: ["#354f48", "#8ac29b"],
  forgesteel: ["#555047", "#c2a36b"],
  neutral: ["#4b4d5b", "#a8a9bd"],
  default: ["#4c4654", "#c2a2b8"],
};
let characters = [],
  selected = [],
  current = null,
  busy = false,
  lastLog = [],
  currentPendingKey = null,
  selectedAction = null,
  pollTimer = null,
  pollingActive = false,
  polling = false,
  lastUnits = new Map(),
  renderPreviousUnits = new Map(),
  lastCombatantSignature = "",
  lastActionSignature = "",
  lastEventSignature = "",
  selectedEventSeq = null;
const retainedDefeated = new Map();
const colorFor = (faction) => {
  const key = String(faction || "")
    .toLowerCase()
    .split(/[ ,]/)[0];
  return factionColors[key] || factionColors.default;
};
const PORTRAIT_FALLBACK = "/portraits/thumb/silhouette.webp";
const portrait = (id) => `/portraits/thumb/${encodeURIComponent(id)}.webp`;
// Safety net if the server fallback is unreachable: swap any failed portrait for the silhouette once.
document.addEventListener(
  "error",
  (event) => {
    const img = event.target;
    if (
      img instanceof HTMLImageElement &&
      img.src.includes("/portraits/") &&
      img.dataset.fallback !== "1"
    ) {
      img.dataset.fallback = "1";
      img.src = PORTRAIT_FALLBACK;
    }
  },
  true,
);
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
async function api(path, body) {
  const response = await fetch(path, {
    method: body ? "POST" : "GET",
    headers: body ? { "content-type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Request failed");
  return data;
}
function toast(message) {
  const node = $("toast");
  node.textContent = message;
  node.classList.add("show");
  setTimeout(() => node.classList.remove("show"), 2400);
}
function activeSlots() {
  return Number($("active-slots").value || 3);
}
function reserveSlots() {
  return Number($("reserve-slots").value || 0);
}
function totalSlots() {
  return activeSlots() + reserveSlots();
}
function renderRoster() {
  const filter = $("faction-filter").value,
    visible = characters.filter(
      (c) => filter === "all" || c.faction === filter,
    );
  $("roster-grid").innerHTML = visible
    .map((c) => {
      const [tint, glow] = colorFor(c.faction),
        chosen = selected.includes(c.id);
      const stats = c.stats || {};
      const statLine = [["HP", stats.HP], ["ATK", stats.ATK], ["MP", stats.MP], ["SPD", stats.SPD]]
        .filter(([, value]) => Number.isFinite(Number(value)))
        .map(([label, value]) => `<span><b>${label}</b> ${Math.round(Number(value))}</span>`).join("");
      return `<button class="hero-card ${chosen ? "selected" : ""}" data-id="${esc(c.id)}" style="--tint:${tint};--glow:${glow}"><div class="hero-art"><img src="${portrait(c.id)}" alt="${esc(c.name)} portrait" loading="lazy"><span class="hero-index">${String(characters.indexOf(c) + 1).padStart(2, "0")}</span></div><div class="hero-info"><div class="hero-name">${esc(c.name)}</div><div class="hero-sub">${esc(c.codename || c.subtitle || c.faction)}</div><div class="hero-role">${esc(c.role || "Adventurer")}</div><div class="hero-ability" title="${esc(c.passiveDescription || "")}"><strong>${esc(c.passive || c.signatureAbility || "Combat kit")}</strong><small>${esc(c.passiveDescription || "")}</small></div><div class="hero-stats">${statLine || `<span>${esc(c.faction || "Combatant")}</span>`}</div></div><span class="selected-mark">✓</span></button>`;
    })
    .join("");
  document
    .querySelectorAll(".hero-card")
    .forEach((card) =>
      card.addEventListener("click", () => toggleCharacter(card.dataset.id)),
    );
  renderSelected();
}
function toggleCharacter(id) {
  if (selected.includes(id)) selected = selected.filter((x) => x !== id);
  else if (selected.length < totalSlots()) selected.push(id);
  else
    toast(
      `Deployment is full (${totalSlots()} slots). Adjust deployment or remove a character.`,
    );
  renderRoster();
}
function renderSelected() {
  $("selected-count").textContent = `${selected.length} / ${totalSlots()}`;
  const active = activeSlots(),
    reserve = reserveSlots();
  $("deployment-summary").textContent =
    `${active} active · ${reserve} reserve · ${totalSlots()} total`;
  const nodes = selected.map((id, i) => {
    const c = characters.find((x) => x.id === id);
    const slotType = i < active ? "ACTIVE" : "RESERVE";
    return `<div class="selected-slot ${slotType.toLowerCase()}-deployment-slot"><img src="${portrait(id)}" alt=""><span>${String(i + 1).padStart(2, "0")}</span><strong>${esc(c.name)} <small>${slotType}</small></strong><button data-remove="${id}" aria-label="Remove">×</button></div>`;
  });
  while (nodes.length < totalSlots()) {
    const i = nodes.length,
      slotType = i < active ? "ACTIVE" : "RESERVE";
    nodes.push(
      `<div class="empty-slot ${slotType.toLowerCase()}-empty-slot">SELECT ${slotType} <span>${String(i + 1).padStart(2, "0")}</span></div>`,
    );
  }
  $("selected-list").innerHTML = nodes.join("");
  document
    .querySelectorAll("[data-remove]")
    .forEach((b) =>
      b.addEventListener("click", () => toggleCharacter(b.dataset.remove)),
    );
  $("start-battle").disabled =
    selected.length < active || selected.length > totalSlots();
}
function bar(value, max, kind = "") {
  const pct = max ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return `<div class="bar-wrap ${kind ? `${kind}-wrap` : ""}"><div class="bar ${kind}" style="width:${pct}%"></div></div>`;
}
function animateDelta(unit) {
  if (deltaOff) return "";
  const old = renderPreviousUnits.get(unit.id);
  if (!old) return "";
  const diff = unit.hp - old.hp;
  if (diff < 0)
    return `<span class="float-number damage">−${Math.abs(diff)}</span>`;
  if (diff > 0) return `<span class="float-number heal">+${diff}</span>`;
  return "";
}
function statusKind(key) {
  const name = String(key || "").toLowerCase();
  if (
    /burn|poison|bleed|curse|slow|stun|weak|vulner|silence|blind|freeze|debuff|fragile|expose/.test(
      name,
    )
  )
    return "debuff";
  return "buff";
}

function detectChanges(data) {
  const now = [
    ...(data.player?.active || []),
    ...(data.player?.reserve || []),
    ...(data.enemies || []),
    ...(data.summons || []),
  ];
  renderPreviousUnits = lastUnits;
  lastUnits = new Map(now.map((u) => [u.id, { hp: displayUnit(u).hp }]));
  return renderPreviousUnits.size > 0;
}
function combatantSnapshot(data) {
  const units = [
    ...(data.player?.active || []),
    ...(data.player?.reserve || []),
    ...(data.enemies || []),
    ...(data.summons || []),
  ];
  return JSON.stringify({
    pending: Boolean(data.pending),
    activeActor: data.pending?.actor?.id || null,
    units: units.map((u) => ({
      id: u.id,
      hp: u.hp,
      maxHp: u.maxHp,
      mp: u.mp,
      maxMp: u.maxMp,
      alive: u.alive,
      incapacitated: u.incapacitated,
      reserve: u.reserve,
      passiveSummon: u.passiveSummon,
      untargetable: u.untargetable,
      targetableByEnemy: u.targetableByEnemy,
      ownerId: u.ownerId,
      shields: u.shields,
      statuses: u.statuses,
      side: u.side,
      role: u.role,
      faction: u.faction,
      summon: u.summon,
    })),
  });
}
// Legacy preference-key migration reference: eldoria-effects-collapsed
function setEffectsCollapsed(collapsed, persist = true) {
  const panel = $("effects-panel"),
    button = $("effects-toggle");
  panel.classList.toggle("collapsed", collapsed);
  button.setAttribute("aria-expanded", String(!collapsed));
  button.innerHTML = collapsed
    ? "SHOW <span>＋</span>"
    : "COLLAPSE <span>−</span>";
  button.setAttribute(
    "aria-label",
    collapsed ? "Expand battle effects" : "Collapse battle effects",
  );
  if (persist) {
    try {
      localStorage.setItem("combatlab-effects-collapsed", String(collapsed));
    } catch (_) {}
  }
}
function initEffectsDock() {
  let collapsed = false;
  try {
    collapsed = localStorage.getItem("combatlab-effects-collapsed") === "true";
  } catch (_) {}
  setEffectsCollapsed(collapsed, false);
  $("effects-toggle").addEventListener("click", () =>
    setEffectsCollapsed(!$("effects-panel").classList.contains("collapsed")),
  );
}
function renderEffects(data) {
  const units = [
    ...(data.player?.active || []),
    ...(data.player?.reserve || []),
    ...(data.enemies || []),
    ...(data.summons || []),
  ];
  const entries = units
    .map((raw) => {
      const u = displayUnit(raw);
      const statuses = (u.statuses || [])
        .filter((x) => x && x.key)
        .map(
          (x) =>
            `<span class="effect-pill ${statusKind(x.key)}" title="${esc(x.key)} · ${x.turns ?? 0} turns"><span>${esc(String(x.key).replaceAll("_", " "))}</span><i>${x.turns ?? 0}T</i></span>`,
        )
        .join("");
      const shield =
        u.shields > 0
          ? `<span class="effect-pill shield-effect"><span>SHIELD</span><i>${u.shields}</i></span>`
          : "";
      if (!statuses && !shield) return "";
      const side = u.side === "enemy" ? "HOSTILE" : "ALLY";
      return `<div class="effect-unit"><div class="effect-name"><span class="effect-side ${side === "HOSTILE" ? "enemy" : ""}">${side}</span><strong>${esc(u.name)}</strong></div><div class="effect-tags">${shield}${statuses}</div></div>`;
    })
    .filter(Boolean);
  $("effects-list").innerHTML = entries.length
    ? entries.join("")
    : `<div class="effects-empty">No active buffs, debuffs, shields, or effects.</div>`;
  $("effects-count").textContent = entries.reduce(
    (n, html) => n + (html.match(/class="effect-pill/g) || []).length,
    0,
  );
  $("effects-panel").classList.toggle("has-effects", entries.length > 0);
}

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
// --- Attack animation: shows who hits whom. Polling delivers events in batches, so they are queued. ---
// HP bars are held back (fxPending) until each hit lands, so they never drop before the animation.
let lastFxSeq = null;
const fxQueue = [],
  fxPending = new Map();
let fxRunning = false,
  fxCaptionTimer = null,
  deltaOff = false;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const reducedMotion = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const unitCardFor = (id) =>
  document.querySelector(`.unit-card[data-unit="${CSS.escape(String(id))}"]`);
const allUnits = (data) => [
  ...(data?.player?.active || []),
  ...(data?.player?.reserve || []),
  ...(data?.enemies || []),
  ...(data?.summons || []),
];
const unitName = (id) => allUnits(current).find((u) => u.id === id)?.name || id;
function displayUnit(unit) {
  const pending = fxPending.get(unit.id);
  if (!pending) return unit;
  return {
    ...unit,
    hp: Math.min(unit.maxHp, unit.hp + pending.hp),
    shields: (unit.shields || 0) + pending.shield,
    alive: unit.alive || pending.hp > 0,
    incapacitated: pending.hp > 0 ? false : unit.incapacitated,
  };
}

const { unitCard, renderCombatants } = createCombatPresentation({
  $, esc, colorFor, animateDelta, portrait, bar, displayUnit,
  getCurrent: () => current, detectChanges, renderEffects,
  isRetained: (id) => retainedDefeated.has(id),
  onUnitClick, fallbackPortrait: PORTRAIT_FALLBACK,
});
// "−12", "30 blocked" or "−12 · 30 blocked": shielded hits count as attacks too.
const hitText = (fx) =>
  [
    fx.amount > 0 && `−${fx.amount}`,
    fx.absorbed > 0 && `${fx.absorbed} blocked`,
  ]
    .filter(Boolean)
    .join(" · ");
function fxLayer() {
  let layer = $("fx-layer");
  if (!layer) {
    layer = document.createElement("div");
    layer.id = "fx-layer";
    document.body.append(layer);
  }
  return layer;
}
const WHY = {
  lethal: "can kill",
  missingHp: "wounded",
  threat: "high threat",
  role: "priority role",
};
function describeWhy(e) {
  if (e.strategy === "taunt") return "taunted";
  if (e.strategy !== "smart") return e.strategy || "";
  const pick = (e.candidates || []).find((c) => c.id === e.targetId),
    parts = Object.entries(pick?.reasons || {})
      .filter(([key, value]) => WHY[key] && value > 0)
      .sort((x, y) => y[1] - x[1])
      .slice(0, 2)
      .map(([key]) => WHY[key]);
  return parts.length ? parts.join(", ") : "spread pick";
}
function queueAttackFx(events) {
  const list = events || [],
    latest = list.reduce((max, e) => Math.max(max, e.seq || 0), 0);
  if (lastFxSeq === null) {
    lastFxSeq = latest;
    return;
  }
  const fresh = list.filter((e) => e.seq > lastFxSeq),
    why = new Map();
  lastFxSeq = Math.max(lastFxSeq, latest);
  let previousSource = null;
  for (const e of fresh) {
    if (e.type === "ActorDied" || e.type === "ActorDefeated") {
      const defeatedId = e.actorId || e.targetId || e.unitId;
      if (defeatedId) {
        retainedDefeated.set(defeatedId, Date.now() + 1150);
        setTimeout(async () => {
          // Keep the downed card mounted until every queued hit/impact animation has finished.
          while (fxRunning || fxQueue.length) await wait(100);
          await wait(260);
          retainedDefeated.delete(defeatedId);
          if (current) { lastCombatantSignature = ""; renderCombatants(current); lastCombatantSignature = combatantSnapshot(current); }
        }, 850);
      }
    }
    if (e.type === "EnemyTargetChosen") why.set(e.actorId, describeWhy(e));
    const direct = e.kind === undefined || e.kind === "direct";
    if (e.type === "Healed" && e.healed > 0 && e.targetId) {
      fxQueue.push({ type: "heal", target: e.targetId, amount: e.healed, absorbed: 0, source: null });
      continue;
    }
    if (e.type === "ShieldGained" && e.amount > 0 && e.targetId) {
      fxQueue.push({ type: "effect", target: e.targetId, amount: e.amount, label: `+${e.amount} SHIELD`, source: null });
      continue;
    }
    if (e.type === "StatusApplied" && e.targetId) {
      fxQueue.push({ type: "effect", target: e.targetId, amount: 0, label: `${String(e.statusId || "STATUS").replaceAll("_", " ")} · ${e.turns || 0}T`, source: null });
      continue;
    }
    if (
      e.type !== "DamageApplied" ||
      !direct ||
      !e.sourceId ||
      !e.targetId ||
      e.sourceId === e.targetId ||
      !(e.hpLoss > 0 || e.absorbedAmount > 0)
    )
      continue;
    fxQueue.push({
      source: e.sourceId,
      target: e.targetId,
      amount: e.hpLoss || 0,
      absorbed: e.absorbedAmount || 0,
      crit: Boolean(e.crit),
      type: "damage",
      follow: e.sourceId === previousSource,
      why: why.get(e.sourceId) || "",
    });
    const held = fxPending.get(e.targetId) || { hp: 0, shield: 0 };
    held.hp += e.hpLoss || 0;
    held.shield += e.absorbedAmount || 0;
    fxPending.set(e.targetId, held);
    previousSource = e.sourceId;
  }
}
async function runAttackFx() {
  if (fxRunning) return;
  fxRunning = true;
  try {
    while (fxQueue.length) await playAttack(fxQueue.shift());
  } finally {
    fxRunning = false;
  }
}
// Show the hit: release the held-back HP for this attack and redraw only the target card.
function applyImpact(fx) {
  const held = fxPending.get(fx.target);
  if (held) {
    held.hp -= fx.amount;
    held.shield -= fx.absorbed;
    if (held.hp <= 0 && held.shield <= 0) fxPending.delete(fx.target);
  }
  const old = unitCardFor(fx.target),
    raw = allUnits(current).find((u) => u.id === fx.target);
  if (!old || !raw) {
    if (current) renderCombatants(current);
    return null;
  }
  deltaOff = true;
  const holder = document.createElement("template");
  holder.innerHTML = unitCard(raw, 0, old.dataset.side, old.classList.contains("reserve-card")).trim();
  deltaOff = false;
  const card = holder.content.querySelector(".unit-card");
  const nextChip = holder.content.querySelector(".unit-state-chip");
  const oldChip = old.nextElementSibling;
  card.addEventListener("click", () =>
    onUnitClick(card.dataset.unit, card.dataset.side),
  );
  old.replaceWith(card);
  if (oldChip?.classList.contains("unit-state-chip") && nextChip) oldChip.replaceWith(nextChip);
  renderEffects(current);
  lastUnits.set(raw.id, { hp: displayUnit(raw).hp });
  const portrait = card.querySelector(".unit-portrait");
  if (portrait) {
    portrait.classList.add(fx.type === "heal" ? "restore" : fx.type === "effect" ? "status-pulse" : "impact");
    if (fx.absorbed > 0) portrait.classList.add("shield-hit");
    const label = fx.type === "heal" ? `+${fx.amount} HP` : fx.type === "effect" ? fx.label : `${fx.crit ? "CRIT " : ""}${hitText(fx)}`;
    const kind = fx.type === "heal" ? "heal" : fx.type === "effect" ? "effect" : fx.crit ? "crit" : fx.amount > 0 ? "damage" : "absorb";
    card.insertAdjacentHTML("beforeend", `<span class="float-number ${kind}">${label}</span>`);
    setTimeout(() => card.querySelector(":scope > .float-number")?.remove(), 1250);
  }
  return card;
}
async function playAttack(fx) {
  const from = fx.source ? unitCardFor(fx.source) : null,
    to = unitCardFor(fx.target);
  if (fx.type === "heal" || fx.type === "effect") { applyImpact(fx); return; }
  if (!from || !to) {
    applyImpact(fx);
    return;
  }
  const side = from.dataset.side === "enemy" ? "enemy" : "ally",
    layer = fxLayer(),
    a = from.getBoundingClientRect(),
    b = to.getBoundingClientRect(),
    ax = a.left + a.width / 2,
    ay = a.top + a.height / 2,
    dx = b.left + b.width / 2 - ax,
    dy = b.top + b.height / 2 - ay,
    angle = (Math.atan2(dy, dx) * 180) / Math.PI,
    ms = fx.follow ? 240 : 420;
  from.classList.add("fx-attacker", side);
  from.dataset.fxRole = "ATTACKER";
  to.classList.add("fx-target", side);
  to.dataset.fxRole = "TARGET";
  let caption = layer.querySelector(".fx-caption");
  if (!caption) {
    caption = document.createElement("div");
    layer.append(caption);
  }
  caption.className = `fx-caption ${side}`;
  caption.textContent = `${unitName(fx.source)} ▶ ${unitName(fx.target)}  ${hitText(fx)}${fx.why ? ` · ${fx.why}` : ""}`;
  clearTimeout(fxCaptionTimer);
  fxCaptionTimer = setTimeout(() => caption.remove(), 2200);
  const animated = !reducedMotion() && from.animate;
  if (animated) {
    const beam = document.createElement("div");
    beam.className = `fx-beam ${side}`;
    Object.assign(beam.style, {
      left: `${ax}px`,
      top: `${ay - 2}px`,
      width: `${Math.hypot(dx, dy)}px`,
      transform: `rotate(${angle}deg)`,
    });
    const spark = document.createElement("div");
    spark.className = `fx-spark ${side}`;
    Object.assign(spark.style, {
      left: `${ax + dx}px`,
      top: `${ay + dy}px`,
    });
    layer.append(beam, spark);
    const base = `rotate(${angle}deg)`;
    beam.animate(
      [
        { transform: `${base} scaleX(0)`, opacity: 1 },
        { transform: `${base} scaleX(1)`, opacity: 1, offset: 0.55 },
        { transform: `${base} scaleX(1)`, opacity: 0 },
      ],
      { duration: ms, easing: "ease-out" },
    ).onfinish = () => beam.remove();
    spark.animate(
      [
        { transform: "scale(0.2)", opacity: 0 },
        { transform: "scale(0.2)", opacity: 1, offset: 0.5 },
        { transform: "scale(1.5)", opacity: 0 },
      ],
      { duration: ms + 120, easing: "ease-out" },
    ).onfinish = () => spark.remove();
    from.animate(
      [
        { transform: "none" },
        {
          transform: `translate(${dx * 0.2}px, ${dy * 0.2}px) scale(1.06)`,
          offset: 0.4,
        },
        { transform: "none" },
      ],
      { duration: ms, easing: "ease-in-out" },
    );
  }
  await wait(animated ? Math.round(ms * 0.55) : 120);
  const hit = applyImpact(fx);
  if (hit) {
    hit.classList.add("fx-target", side);
    hit.dataset.fxRole = "TARGET";
    if (animated && hit.animate)
      hit.animate(
        [
          { transform: "none" },
          { transform: "translateX(-7px)", offset: 0.3 },
          { transform: "translateX(6px)", offset: 0.6 },
          { transform: "none" },
        ],
        { duration: 260 },
      );
  }
  await wait(fx.follow ? 200 : 340);
  document.querySelectorAll(".fx-attacker, .fx-target").forEach((card) => {
    card.classList.remove("fx-attacker", "fx-target", "ally", "enemy");
    delete card.dataset.fxRole;
  });
}
function renderBattle(data) {
  current = data;
  $("lobby").classList.add("hidden");
  $("battle").classList.remove("hidden");
  $("round-number").textContent = data.round || 1;
  $("seed-display").textContent = `SEED ${data.seed ?? "—"}`;
  $("connection").textContent = "ENGINE ONLINE";
  queueAttackFx(data.events);
  const signature = combatantSnapshot(data);
  if (signature !== lastCombatantSignature) {
    renderCombatants(data);
    lastCombatantSignature = signature;
  }
  runAttackFx();
  renderLog(data.log || []);
  renderEventInspector(data.events || []);
  renderDiagnostics(data);
  renderBattleReport(data.report || null);
  renderActions(data);
  if (data.phase === "finished") {
    if (!$("new-deployment")) {
      $("action-area").innerHTML =
        `<div class="battle-result">${esc(data.result || "Encounter complete.")}<button class="primary-button" id="new-deployment">NEW DEPLOYMENT</button></div>`;
      $("new-deployment").addEventListener("click", resetBattle);
    }
  }
  if (data.phase === "error") toast(data.error || "Battle error");
}
function renderLog(lines) {
  if (
    lines.length === lastLog.length &&
    lines.every((x, i) => x === lastLog[i])
  )
    return;
  lastLog = lines.slice();
  $("combat-log").innerHTML = lines
    .map((line) => `<div class="log-line">${esc(line)}</div>`)
    .join("");
  $("combat-log").scrollTop = $("combat-log").scrollHeight;
}
const eventCategory = {
  ActionChosen: "actions",
  SkillUsed: "actions",
  BasicAttackUsed: "actions",
  EnemyTargetChosen: "actions",
  PartySwitched: "actions",
  ReserveDeployed: "actions",
  DecisionRejected: "errors",
  DamageApplied: "damage",
  Healed: "damage",
  ShieldGained: "effects",
  ShieldExpired: "effects",
  StatusApplied: "effects",
  StatusCleansed: "effects",
  StatusExpired: "effects",
  ActorDied: "state",
  ActorSummoned: "state",
  ActorSummonExpired: "state",
  TurnStarted: "state",
  TurnEnded: "state",
  RoundStarted: "state",
  RoundEnded: "state",
  BattleStarted: "state",
  BattleEnded: "state",
  EncounterStarted: "state",
  EncounterWaveStarted: "state",
  EncounterWaveCleared: "state",
  EncounterCompleted: "state",
  OpeningInitiative: "state",
  FormationSelected: "state",
  ReinforcementsQueued: "state",
  Log: "log",
};
const eventLabels = {
  ActionChosen: "Action chosen",
  SkillUsed: "Skill used",
  BasicAttackUsed: "Basic attack",
  EnemyTargetChosen: "AI target choice",
  DecisionRejected: "Decision rejected",
  DamageApplied: "Damage applied",
  Healed: "Healing",
  ShieldGained: "Shield gained",
  ShieldExpired: "Shield expired",
  StatusApplied: "Status applied",
  StatusCleansed: "Status cleansed",
  StatusExpired: "Status expired",
  ActorDied: "Actor defeated",
  ActorSummoned: "Summon created",
  PartySwitched: "Party switched",
  ReserveDeployed: "Reserve deployed",
  ActorSummonExpired: "Summon expired",
  TurnStarted: "Turn started",
  TurnEnded: "Turn ended",
  RoundStarted: "Round started",
  RoundEnded: "Round ended",
  BattleStarted: "Battle started",
  BattleEnded: "Battle ended",
  EncounterStarted: "Encounter started",
  EncounterWaveStarted: "Wave started",
  EncounterWaveCleared: "Wave cleared",
  EncounterCompleted: "Encounter completed",
  OpeningInitiative: "Initiative adjusted",
  FormationSelected: "Formation selected",
  ReinforcementsQueued: "Reinforcements queued",
  Log: "Combat message",
};
function eventSummary(ev) {
  const label =
      eventLabels[ev.type] || ev.type.replace(/([a-z])([A-Z])/g, "$1 $2"),
    who =
      ev.actorId || ev.sourceId || ev.targetId || ev.incomingId || ev.ownerId;
  let summary = [];
  if (ev.skillKey) summary.push(`skill ${ev.skillKey}`);
  if (ev.targetId) summary.push(`target ${ev.targetId}`);
  if (ev.hpLoss !== undefined) summary.push(`${ev.hpLoss} HP loss`);
  if (ev.healed !== undefined) summary.push(`${ev.healed} healed`);
  if (ev.absorbedAmount !== undefined && ev.absorbedAmount > 0)
    summary.push(`${ev.absorbedAmount} shield absorbed`);
  if (ev.statusId) summary.push(`status ${ev.statusId}`);
  if (ev.reason) summary.push(ev.reason);
  if (ev.result) summary.push(ev.result);
  if (ev.strategy) summary.push(`${ev.strategy} targeting`);
  if (Array.isArray(ev.candidates) && ev.candidates.length)
    summary.push(
      ev.candidates
        .slice(0, 3)
        .map((c) => `${unitName(c.id)} ${c.chance}%`)
        .join(" / "),
    );
  return {
    label,
    who,
    summary: summary.join(" · "),
    category: eventCategory[ev.type] || "other",
  };
}
function renderEventInspector(events) {
  const filter = $("event-filter").value,
    filtered = (events || []).filter(
      (ev) =>
        filter === "all" || (eventCategory[ev.type] || "other") === filter,
    );
  const signature = JSON.stringify([
    filter,
    filtered.map((e) => e.seq),
    selectedEventSeq,
  ]);
  if (signature === lastEventSignature) return;
  lastEventSignature = signature;
  $("event-count").textContent = `${filtered.length} EVENTS`;
  if (!filtered.length) {
    $("event-timeline").innerHTML =
      '<div class="inspector-empty">No events in this filter.</div>';
    return;
  }
  if (
    selectedEventSeq === null ||
    !filtered.some((e) => e.seq === selectedEventSeq)
  )
    selectedEventSeq = filtered[filtered.length - 1].seq;
  $("event-timeline").innerHTML = filtered
    .slice()
    .reverse()
    .map((ev) => {
      const sm = eventSummary(ev),
        chosen = selectedEventSeq === ev.seq;
      return `<button class="event-row ${chosen ? "selected" : ""} ${sm.category}" data-event-seq="${ev.seq}" type="button"><span class="event-meta"><span class="event-type">${esc(sm.label)}</span><span class="event-seq">#${ev.seq}${ev.round !== undefined ? ` · R${ev.round}` : ""}</span></span><span class="event-summary">${esc(sm.who || "—")}${sm.summary ? ` · ${esc(sm.summary)}` : ""}</span></button>${chosen ? `<div class="event-detail"><pre>${esc(JSON.stringify(ev, null, 2))}</pre></div>` : ""}`;
    })
    .join("");
  document.querySelectorAll("[data-event-seq]").forEach((node) =>
    node.addEventListener("click", () => {
      selectedEventSeq = Number(node.dataset.eventSeq);
      lastEventSignature = "";
      renderEventInspector(events);
    }),
  );
}
function renderActions(data) {
  const p = data.pending;
  if (!p) {
    currentPendingKey = null;
    selectedAction = null;
  } else {
    const pendingKey = `${p.actor.id}:${p.round}`;
    if (pendingKey !== currentPendingKey) {
      currentPendingKey = pendingKey;
      selectedAction = null;
    }
  }
  const nextSignature = JSON.stringify({
    phase: data.phase,
    actor: p?.actor?.id || null,
    round: p?.round || null,
    actions: p?.actions || [],
    selected: selectedAction
      ? {
          key: selectedAction.key,
          mode: selectedAction.mode || null,
          targeting: selectedAction.targeting || null,
        }
      : null,
  });
  // Keep button nodes (and hover/focus state) between polls unless action state changes.
  if (nextSignature === lastActionSignature) return;
  lastActionSignature = nextSignature;
  if (!p) {
    $("turn-title").textContent =
      data.phase === "finished"
        ? "Encounter resolved"
        : "Resolving enemy action…";
    $("action-area").innerHTML =
      `<div class="waiting">${data.phase === "finished" ? "The battle has ended." : "The engine is resolving combat…"}`;
    $("command-prompt").textContent = "WAITING FOR THE ENGINE";
    $("target-area").classList.add("hidden");
    return;
  }
  $("turn-title").textContent = `${p.actor.name} · YOUR TURN`;
  $("command-prompt").textContent = selectedAction
    ? `SELECT A ${selectedAction.targeting?.toUpperCase() || "TARGET"} · ESC TO CANCEL`
    : "CLICK AN ENEMY TO BASIC ATTACK";
  const skills = p.actions.filter((a) => a.type === "skill");
  let html = skills
    .map(
      (a) =>
        `<button class="skill-chip ${a.usable ? "" : "unavailable"} ${selectedAction?.key === a.key ? "chosen" : ""}" data-skill="${esc(a.key)}" ${a.usable ? "" : "disabled"} title="${esc(a.description || a.name)}"><span class="skill-name">${esc(a.name)}</span><span class="skill-cost">${a.cost || 0} MP${a.cooldown ? ` · CD ${a.cooldown}` : ""}</span></button>`,
    )
    .join("");
  const sw = p.actions.find((a) => a.type === "switch");
  if (sw?.reserves?.some((x) => x.alive))
    html += `<button class="skill-chip switch-chip" id="switch-action"><span class="skill-name">Switch</span><span class="skill-cost">Reserve</span></button>`;
  $("action-area").innerHTML =
    html ||
    `<div class="waiting">No skills available. Click an enemy for a basic attack.</div>`;
  document
    .querySelectorAll("[data-skill]")
    .forEach((b) =>
      b.addEventListener("click", () => chooseSkill(b.dataset.skill, p)),
    );
  $("switch-action")?.addEventListener("click", () => chooseSwitch(sw));
  if (!selectedAction) $("target-area").classList.add("hidden");
}
function showChoice(title, items, onChoose) {
  const area = $("target-area");
  area.classList.remove("hidden");
  area.innerHTML = `<div class="choice-head"><strong>${esc(title)}</strong><button id="cancel-choice" class="mini-button">CANCEL</button></div><div class="target-buttons">${items.map((t) => `<button class="target-button" data-choice="${esc(t.id)}">${esc(t.label || t.name)}</button>`).join("")}</div>`;
  $("cancel-choice").addEventListener("click", () => {
    selectedAction = null;
    area.classList.add("hidden");
    $("command-prompt").textContent = "CLICK AN ENEMY TO BASIC ATTACK";
    renderActions(current);
  });
  area
    .querySelectorAll("[data-choice]")
    .forEach((b) =>
      b.addEventListener("click", () => onChoose(b.dataset.choice)),
    );
}
function chooseSkill(key, p) {
  const action = p.actions.find((a) => a.type === "skill" && a.key === key);
  if (!action || !action.usable) return;
  selectedAction = action;
  if (action.targeting === "mode") {
    showChoice(
      `${action.name} · CHOOSE MODE`,
      action.modes.map((m) => ({ id: m.id, label: m.label })),
      (modeId) => {
        const mode = action.modes.find((m) => m.id === modeId);
        selectedAction = {
          ...action,
          mode: mode.id,
          targeting: mode.targeting,
          targets: mode.targets,
        };
        if (mode.targeting === "none")
          sendDecision({ type: "skill", skillKey: action.key, mode: mode.id });
        else
          $("command-prompt").textContent =
            `${mode.label.toUpperCase()} · CLICK A TARGET`;
      },
    );
    return;
  }
  if (action.targeting === "none") {
    sendDecision({ type: "skill", skillKey: action.key });
    return;
  }
  $("command-prompt").textContent =
    `${action.name.toUpperCase()} · CLICK A ${action.targeting.toUpperCase()}`;
  $("target-area").classList.add("hidden");
  renderActions(current);
}
function chooseSwitch(action) {
  selectedAction = null;
  const reserves = action.reserves.filter((x) => x.alive),
    active = action.active.filter((x) => x.alive);
  showChoice(
    "DEPLOY A RESERVE",
    reserves.map((x) => ({ id: x.id, name: x.name })),
    (reserveId) =>
      showChoice(
        "REPLACE AN ACTIVE HERO",
        active.map((x) => ({ id: x.id, name: x.name })),
        (activeId) => sendDecision({ type: "switch", reserveId, activeId }),
      ),
  );
}
function onUnitClick(id, side) {
  if (busy || !current?.pending) return;
  const p = current.pending;
  if (selectedAction) {
    const action = selectedAction;
    if (action.type !== "skill") return;
    const valid = (action.targets || []).includes(id);
    if (!valid) {
      toast("That skill cannot target this unit.");
      return;
    }
    sendDecision({
      type: "skill",
      skillKey: action.key,
      ...(action.mode ? { mode: action.mode } : {}),
      targetId: id,
    });
    return;
  }
  if (side === "enemy") {
    const basic = p.actions.find((a) => a.type === "basic");
    if (basic?.targets?.includes(id))
      sendDecision({ type: "basic", targetId: id });
  }
}
async function sendDecision(decision) {
  if (busy) return;
  busy = true;
  selectedAction = null;
  $("command-prompt").textContent = "ACTION RESOLVING…";
  document.querySelectorAll(".unit-card").forEach((x) => (x.disabled = true));
  $("action-area")
    .querySelectorAll("button")
    .forEach((x) => (x.disabled = true));
  $("target-area").classList.add("hidden");
  try {
    await api("/api/action", { decision });
  } catch (e) {
    toast(e.message);
    busy = false;
    poll();
  }
}
async function poll() {
  if (polling) return;
  if (pollTimer !== null) {
    clearTimeout(pollTimer);
    pollTimer = null;
  }
  polling = true;
  try {
    const data = await api("/api/state");
    $("connection").textContent = "ENGINE ONLINE";
    if (data.phase !== "lobby") {
      renderBattle(data);
      if (data.pending) busy = false;
      else if (data.phase === "finished" || data.phase === "error")
        busy = false;
    }
  } catch (e) {
    $("connection").textContent = "OFFLINE";
  } finally {
    polling = false;
    if (pollingActive) pollTimer = setTimeout(poll, 350);
  }
}
function startPolling() {
  pollingActive = true;
  if (polling) return;
  if (pollTimer !== null) clearTimeout(pollTimer);
  pollTimer = setTimeout(poll, 350);
}
function stopPolling() {
  pollingActive = false;
  if (pollTimer !== null) {
    clearTimeout(pollTimer);
    pollTimer = null;
  }
}
async function resetBattle() {
  stopPolling();
  await api("/api/reset", {});
  current = null;
  selected = [];
  lastLog = [];
  lastUnits.clear();
  renderPreviousUnits.clear();
  lastFxSeq = null;
  fxQueue.length = 0;
  fxPending.clear();
  ((lastCombatantSignature = ""), (lastActionSignature = ""));
  currentPendingKey = null;
  selectedAction = null;
  busy = false;
  $("battle").classList.add("hidden");
  $("lobby").classList.remove("hidden");
  renderRoster();
}
async function populateProfile(profileData) {
  const select = $("profile-select");
  const active = profileData.active;
  select.innerHTML = (profileData.available || [])
    .map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`)
    .join("");
  select.value = active.id;
  $("profile-description").textContent = active.description || "";
  $("profile-select").disabled = (profileData.available || []).length < 2;
  document
    .querySelectorAll(".profile-name")
    .forEach((el) => (el.textContent = active.name));
  document
    .querySelectorAll("[data-profile-label]")
    .forEach((el) => (el.textContent = active.name.toUpperCase()));
}
let compositionCandidates = new Set();
let latestBatchReport = null,
  latestCompositionReport = null,
  importedExperiment = null;
function renderCompositionPool() {
  const pool = $("composition-pool");
  if (!pool) return;
  pool.innerHTML = characters
    .map(
      (c) =>
        `<label class="composition-option"><input type="checkbox" value="${esc(c.id)}" ${compositionCandidates.has(c.id) ? "checked" : ""}><span><strong>${esc(c.name)}</strong><small>${esc(c.role || c.faction || "Character")}</small></span></label>`,
    )
    .join("");
  pool.querySelectorAll("input[type=checkbox]").forEach((input) =>
    input.addEventListener("change", () => {
      if (input.checked) {
        if (compositionCandidates.size >= 10) {
          input.checked = false;
          toast("Candidate pool is limited to 10 characters.");
          return;
        }
        compositionCandidates.add(input.value);
      } else compositionCandidates.delete(input.value);
      updateCompositionSelection();
    }),
  );
  updateCompositionSelection();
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
        toast(
          `Experiment exported as ${button.dataset.expExport.toUpperCase()}.`,
        );
      } catch (error) {
        toast(error.message);
      } finally {
        button.disabled = false;
      }
    }),
  );
}
function updateImportCompareButton() {
  const button = $("compare-imported");
  if (button)
    button.disabled =
      !importedExperiment ||
      !(importedExperiment.kind === "batch"
        ? latestBatchReport
        : latestCompositionReport);
}
function updateCompositionSelection() {
  const count = compositionCandidates.size;
  const label = $("composition-selected-count");
  if (label) label.textContent = `${count} selected`;
  const size = $("composition-team-size");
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
      return `<article class="composition-result"><div class="composition-rank">#${team.rank}</div><div class="composition-team"><strong>${team.names.map(esc).join(" + ")}</strong><small>${team.roles.map(esc).join(" · ") || "Roles unavailable"}</small>${coverage ? `<small class="role-coverage">Coverage ${coverage.coverageCount}/${coverage.coverageMax}: ${coverage.present.map(esc).join(" · ") || "None"}${coverage.missing.length ? ` · Missing ${coverage.missing.map(esc).join(", ")}` : ""}</small>` : ""}<small class="statistics-note">95% CI ${ci(stats.winRate?.confidence95)}${stats.comparison?.adjustedPValue != null ? ` · adjusted p ${stats.comparison.adjustedPValue.toFixed(3)}` : ""}${significant ? ` · statistically flagged` : ` · not significant`}</small><small class="statistics-note">Enemy AI valid decisions ${team.aiValidDecisionRate == null ? "n/a" : `${Math.round(team.aiValidDecisionRate * 100)}%`} · no observed effect ${team.aiNoObservedEffectRate == null ? "n/a" : `${Math.round(team.aiNoObservedEffectRate * 100)}%`}</small></div><div class="composition-stat"><span>WIN RATE</span><b>${Math.round(team.winRate * 100)}%</b></div><div class="composition-stat"><span>SURVIVAL</span><b>${Math.round(team.averageSurvival * 100)}%</b></div><div class="composition-stat"><span>AVG ROUNDS</span><b>${Number(team.averageRounds || 0).toFixed(1)}</b></div><div class="composition-stat"><span>DIFFICULTY / 100</span><b>${team.averageDifficultyScore == null ? "n/a" : Number(team.averageDifficultyScore).toFixed(1)}</b></div></article>`;
    })
    .join("");
  const best = report.summary?.best;
  const coverage = report.roleCoverage?.roleBuckets || [];

  const roleRows = coverage
    .map(
      (r) =>
        `<div class="role-category"><span>${esc(r.label)}</span><b>${r.teamsWithRole} team(s)</b></div>`,
    )
    .join("");
  const pooled = report.summary?.pooledWinRateConfidence95;
  return `<div class="composition-overview"><div class="batch-metric"><span>Teams tested</span><strong>${report.config.testedCompositions}/${report.config.totalCombinations}</strong></div><div class="batch-metric"><span>Battles per team</span><strong>${report.config.battlesPerTeam}</strong></div><div class="batch-metric"><span>Average team win rate</span><strong>${Math.round(report.summary.averageWinRate * 100)}%</strong></div><div class="batch-metric"><span>Top team win rate</span><strong>${best ? Math.round(best.winRate * 100) : 0}%</strong></div></div>${pooled ? `<p class="composition-note">Pooled win rate: ${Math.round(report.summary.pooledWinRate * 100)}% · 95% CI ${ci(pooled)} (${report.summary.pooledWins}/${report.summary.pooledTrials} wins)</p>` : ""}<p class="composition-note">${esc(report.statisticalNote || "These results are observational and should not be interpreted as causal evidence.")}</p>${report.config.truncated ? `<p class="composition-note">Combination count exceeds the 40-team analysis cap. Results show a deterministic sample of 40 combinations from the full candidate pool.</p>` : ""}<h4>Team ranking <small>sorted by win rate, survival, then average rounds</small></h4>${rows || '<div class="inspector-empty">No compositions analyzed.</div>'}<section class="role-coverage-analysis"><h4>Role coverage <small>heuristic role buckets</small></h4><div class="role-coverage-grid">${roleRows}</div><p class="composition-note">${esc(report.roleCoverage?.interpretation || "Role coverage is heuristic and not a performance score.")}</p></section>`;
}
async function loadRosterForActiveProfile(profileData) {
  await populateProfile(profileData);
  characters = profileData.characters || (await api("/api/characters"));
  selected = [];
  compositionCandidates = new Set();
  renderCompositionPool();
  const filter = $("faction-filter");
  filter.innerHTML = '<option value="all">All factions</option>';
  const factions = [
    ...new Set(characters.map((c) => c.faction).filter(Boolean)),
  ].sort();
  factions.forEach((f) => {
    const o = document.createElement("option");
    o.value = f;
    o.textContent = f;
    filter.appendChild(o);
  });
  $("roster-count").textContent = characters.length;
  renderRoster();
}
async function init() {
  initWorkspaceTabs();
  initArenaFullscreen();
  initEffectsDock();
  try {
    const profileData = await api("/api/profile");
    await loadRosterForActiveProfile(profileData);
    $("connection").textContent = "ENGINE ONLINE";
    const state = await api("/api/state");
    if (state.phase && state.phase !== "lobby") {
      selected = state.player?.active?.map((x) => x.id) || [];
      lastLog = [];
      lastUnits.clear();
      renderPreviousUnits.clear();
      lastCombatantSignature = "";
      lastActionSignature = "";
      currentPendingKey = null;
      busy = !state.pending;
      renderBattle(state);
      startPolling();
    }
  } catch (e) {
    $("connection").textContent = "SERVER OFFLINE";
    toast(e.message);
  }
}
$("profile-select").addEventListener("change", async (e) => {
  try {
    const response = await api("/api/profile", { id: e.target.value });
    await loadRosterForActiveProfile(response);
    toast(`Loaded ${response.active.name} profile`);
  } catch (err) {
    toast(err.message);
    const currentProfile = await api("/api/profile");
    await populateProfile(currentProfile);
  }
});

$("faction-filter").addEventListener("change", renderRoster);
$("active-slots").addEventListener("change", () => {
  if (activeSlots() + reserveSlots() > 5) {
    $("reserve-slots").value = String(Math.max(0, 5 - activeSlots()));
  }
  if (selected.length > totalSlots())
    selected = selected.slice(0, totalSlots());
  renderRoster();
});
$("reserve-slots").addEventListener("change", () => {
  if (activeSlots() + reserveSlots() > 5) {
    $("reserve-slots").value = String(Math.max(0, 5 - activeSlots()));
    toast("Total deployment slots are capped at five.");
  }
  if (selected.length > totalSlots())
    selected = selected.slice(0, totalSlots());
  renderRoster();
});
$("start-battle").addEventListener("click", async () => {
  try {
    lastUnits.clear();
    lastActionSignature = "";
    const data = await api("/api/start", {
      party: selected,
      activeCount: activeSlots(),
      reserveCount: reserveSlots(),
      seed: $("seed").value,
    });
    renderBattle(data);
    startPolling();
  } catch (e) {
    toast(e.message);
  }
});
$("back-to-roster").addEventListener("click", resetBattle);
function renderLineup() {
  if (!current) return;
  const rosterUnit = (unit) => characters.find((c) => c.id === unit.id) || {};
  const statsMarkup = (unit) => {
    const source = rosterUnit(unit), stats = { ...(source.stats || {}), ...(unit.stats || {}) };
    const entries = [["HP", unit.maxHp ?? stats.HP], ["MP", unit.maxMp ?? stats.MP], ...Object.entries(stats).filter(([key]) => !["HP", "MP"].includes(key))];
    const statRows = entries.filter(([, value]) => value !== undefined && value !== null).map(([key, value]) => `<span><b>${esc(key)}</b> ${esc(Math.round(Number(value)))}</span>`).join("");
    const skills = source.skills || source.skillSet || source.abilities || unit.skills || unit.skillSet || unit.abilities || [];
    const skillList = Array.isArray(skills) ? skills : Object.entries(skills).map(([name, detail]) => ({ name, ...(typeof detail === "object" ? detail : { description: detail }) }));
    const skillMarkup = skillList.length ? skillList.map((skill) => `<article class="lineup-ability"><strong>${esc(skill.name || skill.label || skill.id || "Ability")}</strong><p>${esc(skill.description || skill.desc || skill.details || "Description unavailable in battle data.")}</p></article>`).join("") : '<p class="lineup-muted">Skill descriptions are not exposed in this battle snapshot.</p>';
    const passive = source.passiveDescription || source.passive || source.signatureAbility || unit.passiveDescription || unit.passive;
    return `<div class="lineup-stats">${statRows}</div><div class="lineup-abilities"><h5>Skills</h5>${skillMarkup}<h5>Passive</h5><p>${esc(passive || "No passive description available.")}</p></div>`;
  };
  const renderTeam = (title, units, side) => `<section class="lineup-team ${side}"><h3>${title}</h3>${units.map((unit) => `<article class="lineup-unit"><img src="${portrait(unit.id)}" alt="" onerror="this.onerror=null;this.src='${PORTRAIT_FALLBACK}'"><div class="lineup-unit-body"><header><strong>${esc(unit.name || unit.id)}</strong><small>${esc(unit.role || (unit.summon ? "Summon" : "Combatant"))} · ${unit.reserve ? "Reserve" : unit.incapacitated || !unit.alive ? "Incapacitated" : "Active"}</small></header>${statsMarkup(unit)}</div></article>`).join("") || '<p class="lineup-muted">No units in this lineup.</p>'}</section>`;
  const allies = [...(current.player?.active || []), ...(current.player?.reserve || [])];
  const enemies = [...(current.enemies || []), ...(current.summons || []).filter((u) => u.side === "enemy")];
  $("lineup-content").innerHTML = renderTeam("Ally lineup", allies, "ally") + renderTeam("Enemy lineup", enemies, "enemy");
}
function openLineup() { renderLineup(); $("lineup-modal").hidden = false; $("lineup-close").focus(); }
function closeLineup() { $("lineup-modal").hidden = true; $("lineup-toggle").focus(); }
$("lineup-toggle").addEventListener("click", openLineup);
$("lineup-close").addEventListener("click", closeLineup);
$("lineup-modal").addEventListener("click", (event) => { if (event.target === $("lineup-modal")) closeLineup(); });

function setLogOpen(open) {
  const panel = $("combat-log-panel"),
    toggle = $("log-toggle");
  panel.classList.toggle("open", open);
  panel.classList.toggle("collapsed", !open);
  toggle.setAttribute("aria-expanded", String(open));
  toggle.setAttribute(
    "aria-label",
    open ? "Hide battle log" : "Show battle log",
  );
  toggle.querySelector(".log-toggle-label").textContent = "BATTLE LOG";
  toggle.querySelector(".log-toggle-icon").textContent = open ? "−" : "＋";
}
$("log-toggle").addEventListener("click", () =>
  setLogOpen($("combat-log-panel").classList.contains("collapsed")),
);
$("event-filter").addEventListener("change", () => {
  lastEventSignature = "";
  if (current) renderEventInspector(current.events || []);
});
document.addEventListener("pointerdown", (e) => {
  const panel = $("combat-log-panel"),
    toggle = $("log-toggle");
  if (
    panel.classList.contains("open") &&
    !panel.contains(e.target) &&
    !toggle.contains(e.target)
  )
    setLogOpen(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (!$("lineup-modal").hidden) closeLineup();
    if (selectedAction) {
      selectedAction = null;
      $("target-area").classList.add("hidden");
      lastActionSignature = "";
      if (current) renderActions(current);
    }
    if ($("combat-log-panel").classList.contains("open")) setLogOpen(false);
  }
});
$("run-compositions").addEventListener("click", async () => {
  const button = $("run-compositions"),
    status = $("composition-status"),
    results = $("composition-results"),
    characterIds = [...compositionCandidates],
    teamSize = Number($("composition-team-size").value),
    battlesPerTeam = Number($("composition-battles").value),
    startSeed = Number($("composition-seed").value),
    policy = $("composition-policy").value;
  if (characterIds.length < 3 || characterIds.length > 10) {
    toast("Select 3–10 candidate characters.");
    return;
  }
  if (
    !Number.isInteger(teamSize) ||
    teamSize < 2 ||
    teamSize > 5 ||
    teamSize > characterIds.length
  ) {
    toast("Choose a valid team size for the selected pool.");
    return;
  }
  if (
    !Number.isInteger(battlesPerTeam) ||
    battlesPerTeam < 1 ||
    battlesPerTeam > 10 ||
    !Number.isInteger(startSeed)
  ) {
    toast("Check battles per team and starting seed.");
    return;
  }
  const total = (() => {
    let n = 1;
    for (let i = 0; i < teamSize; i++)
      n = (n * (characterIds.length - i)) / (i + 1);
    return Math.round(n);
  })();
  status.textContent = `Testing up to ${Math.min(total, 40)} teams · ${battlesPerTeam} battle(s) each · shared seeds ${startSeed}–${startSeed + battlesPerTeam - 1}`;
  button.disabled = true;
  button.textContent = "ANALYZING…";
  results.innerHTML = "";
  try {
    const report = await api("/api/compositions", {
      characterIds,
      teamSize,
      battlesPerTeam,
      startSeed,
      policy,
    });
    latestCompositionReport = report;
    results.innerHTML =
      renderCompositionResults(report) + exportControls(report);
    wireExportControls(results, report);
    updateImportCompareButton();
    status.textContent = `Analysis complete · ${report.config.testedCompositions} teams tested · ${report.config.totalCombinations} possible combinations`;
  } catch (error) {
    status.textContent = `Analysis failed: ${error.message}`;
    toast(error.message);
  } finally {
    button.disabled = false;
    button.innerHTML = "ANALYZE TEAMS <span>→</span>";
  }
});
$("run-batch").addEventListener("click", async () => {
  const button = $("run-batch"),
    status = $("batch-status"),
    results = $("batch-results"),
    battles = Number($("batch-count").value),
    startSeed = Number($("batch-seed").value),
    policy = $("batch-policy").value;
  if (!Number.isInteger(battles) || battles < 1 || battles > 250) {
    toast("Choose 1–250 battles for a batch.");
    return;
  }
  if (!Number.isInteger(startSeed)) {
    toast("Start seed must be an integer.");
    return;
  }
  button.disabled = true;
  button.innerHTML = "RUNNING… <span>⟳</span>";
  status.textContent = `Running ${battles} battles from seed ${startSeed}…`;
  results.innerHTML = "";
  try {
    const report = await api("/api/batch", { battles, startSeed, policy });
    latestBatchReport = report;
    results.innerHTML = renderBatchReport(report) + exportControls(report);
    wireExportControls(results, report);
    updateImportCompareButton();
    status.textContent = `Batch complete · ${report.summary.completed} completed · ${report.summary.failed} failed · seeds ${report.config.startSeed}–${report.config.endSeed}`;
  } catch (error) {
    status.textContent = `Batch failed: ${error.message}`;
    toast(error.message);
  } finally {
    button.disabled = false;
    button.innerHTML = "RUN BATCH <span>→</span>";
  }
});
$("experiment-import-file").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  const status = $("experiment-import-status"),
    output = $("experiment-compare-results");
  status.textContent = "Validating imported experiment…";
  output.textContent = "";
  try {
    const raw = JSON.parse(await file.text());
    const validation = await api("/api/experiments/import", raw);
    importedExperiment = {
      schema: raw.schema,
      kind: raw.kind,
      label: raw.label || file.name,
      createdAt: raw.createdAt,
      profile: raw.profile,
      report: raw.report,
    };
    status.textContent = `Imported ${validation.kind} experiment · ${validation.profile.name || validation.profile.id} · ${validation.createdAt || "date unavailable"}`;
    updateImportCompareButton();
  } catch (error) {
    importedExperiment = null;
    status.textContent = `Import rejected: ${error.message}`;
    updateImportCompareButton();
  }
});
$("compare-imported").addEventListener("click", async () => {
  if (!importedExperiment) return;
  const latest =
    importedExperiment.kind === "batch"
      ? latestBatchReport
      : latestCompositionReport;
  if (!latest) return;
  const button = $("compare-imported"),
    status = $("experiment-import-status"),
    output = $("experiment-compare-results");
  button.disabled = true;
  status.textContent = "Comparing imported experiment with latest session run…";
  try {
    const candidate = {
      schema: importedExperiment.schema,
      kind: importedExperiment.kind,
      label: "Latest session run",
      createdAt: new Date().toISOString(),
      profile: latest.profile,
      report: latest,
    };
    const comparison = await api("/api/experiments/compare", {
      baseline: importedExperiment,
      candidate,
    });
    output.textContent = JSON.stringify(comparison, null, 2);
    status.textContent =
      "Comparison complete. Review configuration and profile warnings before interpreting differences.";
  } catch (error) {
    status.textContent = `Comparison failed: ${error.message}`;
    output.textContent = "";
    toast(error.message);
  } finally {
    updateImportCompareButton();
  }
});
init();
