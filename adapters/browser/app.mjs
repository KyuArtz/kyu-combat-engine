import { FALLBACK_IMAGE_URL, unitIconUrl } from "./modules/contentAssets.mjs";
import { visualGroups } from "./modules/visualGroups.mjs";
import { colorFor } from "./modules/factionColors.mjs";
import { renderInitiative } from "./modules/initiative.mjs";
import { createEventInspector } from "./modules/eventInspector.mjs";
import { createReports } from "./modules/reports.mjs";
import { toEffect } from "./modules/combatFx.mjs";
import { initWorkspaceTabs, initArenaFit, initArenaFullscreen } from "./modules/workspace.mjs";
import { createCombatPresentation } from "./modules/combatPresentation.mjs";
import { createAttackFx } from "./modules/attackFx.mjs";
import { createDeployment } from "./modules/deployment.mjs";
import { createComposition } from "./modules/composition.mjs";
import { groupBatchSections, renderExperimentComparison } from "./modules/experimentComparison.mjs";
const { renderCompositionPool, exportControls, wireExportControls, updateImportCompareButton, renderCompositionResults } = createComposition({
  get $() { return $; },
  get characters() { return characters; },
  get esc() { return esc; },
  get toast() { return toast; },
  get compositionCandidates() { return compositionCandidates; },
  get latestBatchReport() { return latestBatchReport; },
  get latestCompositionReport() { return latestCompositionReport; },
  get importedExperiment() { return importedExperiment; },
  get getProfileId() { return activeProfileId; },
});
const { activeSlots, reserveSlots, totalSlots, renderRoster } = createDeployment({
  get $() { return $; },
  get characters() { return characters; },
  get selected() { return selected; },
  set selected(value) { selected = value; },
  get colorFor() { return colorFor; },
  get portrait() { return portrait; },
  get esc() { return esc; },
  get toast() { return toast; },
  get getProfileId() { return activeProfileId; },
  get openCharacterInfo() { return openCharacterInfo; },
});
const { allUnits, displayUnit, renderCombatants, queueAttackFx, runAttackFx } = createAttackFx({
  get toEffect() { return toEffect; },
  get createCombatPresentation() { return createCombatPresentation; },
  get lastFxSeq() { return lastFxSeq; },
  set lastFxSeq(value) { lastFxSeq = value; },
  get fxQueue() { return fxQueue; },
  get fxPending() { return fxPending; },
  get unitName() { return unitName; },
  get $() { return $; },
  get current() { return current; },
  get lastUnits() { return lastUnits; },
  get lastCombatantSignature() { return lastCombatantSignature; },
  set lastCombatantSignature(value) { lastCombatantSignature = value; },
  get retainedDefeated() { return retainedDefeated; },
  get colorFor() { return colorFor; },
  get PORTRAIT_FALLBACK() { return PORTRAIT_FALLBACK; },
  get portrait() { return portrait; },
  get esc() { return esc; },
  get bar() { return bar; },
  get detectChanges() { return detectChanges; },
  get combatantSnapshot() { return combatantSnapshot; },
  get renderEffects() { return renderEffects; },
  get onUnitClick() { return onUnitClick; },
});
let lastFxSeq = null;
const fxQueue = [],
  fxPending = new Map();
const unitName = (id) => allUnits(current).find((u) => u.id === id)?.name || id;
const $ = (id) => document.getElementById(id);
const ultimateOverlayHome = $("ultimate-cinematic")?.parentNode || null;
const ultimateOverlayHomeNextSibling = $("ultimate-cinematic")?.nextSibling || null;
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
  lastActionSignature = "";
const retainedDefeated = new Map();
let lastUiEventSeq = 0, waveBannerQueue = [], waveBannerActive = false, ultimateHideTimer = null;
let ultimateExitTimer = null, ultimateFrame = null;
let lastDecisionAt = 0;
const MIN_TURN_INPUT_LOCK_MS = 240;
const PORTRAIT_FALLBACK = FALLBACK_IMAGE_URL;
const activeProfileId = () => $("profile-select")?.value || current?.contentProfile?.id || "lotc";
const portrait = (id) => `/assets/profiles/${encodeURIComponent(activeProfileId())}/characters/portraits/${encodeURIComponent(id)}.webp`;
// Use the shared placeholder for failed images after trying shared portrait art.
document.addEventListener(
  "error",
  (event) => {
    const img = event.target;
    if (!(img instanceof HTMLImageElement) || img.id === "ultimate-portrait") return;
    event.stopImmediatePropagation();
    if (
      img.src.includes("/assets/profiles/") &&
      img.src.includes("/characters/portraits/") &&
      img.dataset.profileFallback !== "1"
    ) {
      img.dataset.profileFallback = "1";
      const filename = img.src.slice(img.src.lastIndexOf("/") + 1);
      img.src = `/assets/shared/characters/portraits/${filename}`;
    } else if (img.dataset.fallback !== "1" && !img.src.endsWith(FALLBACK_IMAGE_URL)) {
      img.dataset.fallback = "1";
      img.src = FALLBACK_IMAGE_URL;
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
function bar(value, max, kind = "") {
  const pct = max ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return `<div class="bar-wrap ${kind ? `${kind}-wrap` : ""}"><div class="bar ${kind}" style="width:${pct}%"></div></div>`;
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
      fielded: u.fielded,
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

const { renderDiagnostics, renderBatchReport, renderBattleReport } = createReports({ $, esc });
function setWaveStatus(data) {
  const wave = data.wave;
  $("wave-status").textContent = wave ? `WAVE ${wave.index}${wave.count > 1 ? ` / ${wave.count}` : ""}` : "ENCOUNTER";
}
function playWaveBanner() {
  if (waveBannerActive || !waveBannerQueue.length) return;
  waveBannerActive = true;
  const banner = $("wave-banner"), item = waveBannerQueue.shift();
  $("wave-banner-title").textContent = item.title;
  $("wave-banner-detail").textContent = item.detail || "";
  banner.className = `wave-banner ${item.kind || "next"}`;
  banner.hidden = false;
  requestAnimationFrame(() => banner.classList.add("is-visible"));
  setTimeout(() => {
    banner.classList.remove("is-visible");
    setTimeout(() => { banner.hidden = true; waveBannerActive = false; playWaveBanner(); }, 240);
  }, item.duration || 1900);
}
function queueWaveBanner(title, detail, kind = "next", duration = 1900) {
  waveBannerQueue.push({ title, detail, kind, duration });
  playWaveBanner();
}
function syncUltimateOverlayFullscreenHost() {
  const overlay = $("ultimate-cinematic");
  const stage = $("battle-stage");
  const fullscreenHost = document.fullscreenElement
    || (stage?.classList.contains("fullscreen-fallback") ? stage : null);
  if (fullscreenHost) {
    if (overlay.parentElement !== fullscreenHost) fullscreenHost.append(overlay);
    return;
  }
  if (ultimateOverlayHome && overlay.parentElement !== ultimateOverlayHome) {
    const anchor = ultimateOverlayHomeNextSibling?.parentNode === ultimateOverlayHome
      ? ultimateOverlayHomeNextSibling
      : null;
    ultimateOverlayHome.insertBefore(overlay, anchor);
  }
}
document.addEventListener("fullscreenchange", syncUltimateOverlayFullscreenHost);
$("arena-fullscreen")?.addEventListener("click", () => {
  // The fallback class is toggled by the workspace handler on the same click.
  setTimeout(syncUltimateOverlayFullscreenHost, 0);
});

function showUltimateCinematic(actor, skill = null) {
  if (!actor) return;
  const overlay = $("ultimate-cinematic"), image = $("ultimate-portrait");
  const profileId = activeProfileId();
  const artworkId = actor.side === "enemy" ? (actor.skillSet || actor.id) : actor.id;
  const artwork = `/assets/profiles/${encodeURIComponent(profileId)}/characters/covers/${encodeURIComponent(artworkId)}.webp`;
  const skillName = skill?.name || actor.ultimate?.name || "Ultimate";
  const fallbackSources = actor.side === "enemy"
    ? [`/assets/profiles/${encodeURIComponent(profileId)}/characters/portraits/${encodeURIComponent(artworkId)}.webp`, `/assets/shared/characters/portraits/${encodeURIComponent(artworkId)}.webp`, `/assets/shared/units/icons/${encodeURIComponent(artworkId)}.webp`, PORTRAIT_FALLBACK]
    : [`/assets/profiles/${encodeURIComponent(profileId)}/characters/portraits/${encodeURIComponent(artworkId)}.webp`, `/assets/shared/characters/portraits/${encodeURIComponent(artworkId)}.webp`, PORTRAIT_FALLBACK];
  overlay.classList.remove("is-art-ready");
  image.onload = () => overlay.classList.add("is-art-ready");
  image.onerror = () => {
    const nextSource = fallbackSources.shift();
    if (nextSource) image.src = nextSource;
    else image.onerror = null;
  };
  image.src = artwork;
  image.alt = actor.name || "Ultimate user";
  $("ultimate-title").textContent = String(skillName).replace(/^Ultimate:\s*/i, "");
  overlay.classList.toggle("ultimate-cinematic--enemy", actor.side === "enemy");
  syncUltimateOverlayFullscreenHost();
  overlay.hidden = false;
  overlay.setAttribute("aria-hidden", "false");
  overlay.setAttribute("aria-label", `${actor.name || "Combatant"} — ${skillName}`);
  overlay.classList.remove("is-active");
  clearTimeout(ultimateHideTimer);
  clearTimeout(ultimateExitTimer);
  cancelAnimationFrame(ultimateFrame);
  void overlay.offsetWidth;
  ultimateFrame = requestAnimationFrame(() => overlay.classList.add("is-active"));
  ultimateHideTimer = setTimeout(() => {
    overlay.classList.remove("is-active");
    overlay.setAttribute("aria-hidden", "true");
    ultimateExitTimer = setTimeout(() => { overlay.hidden = true; }, 460);
  }, 2850);
}
function processPresentationEvents(data) {
  for (const event of [...(data.events || [])].sort((x, y) => (x.seq || 0) - (y.seq || 0))) {
    const seq = Number(event.seq) || 0;
    if (!seq || seq <= lastUiEventSeq) continue;
    lastUiEventSeq = seq;
    if (event.type === "EncounterWaveCleared") {
      queueWaveBanner(`WAVE ${event.waveIndex || data.wave?.index || 1} CLEARED`, "Enemy formation defeated.", "cleared", 1600);
    } else if (event.type === "EncounterWaveStarted") {
      const index = event.waveIndex || data.wave?.index || 1;
      queueWaveBanner(index > 1 ? `NEXT WAVE · ${index}` : `WAVE ${index}`, event.name || `Wave ${index}`, "next", 2050);
    } else if (event.type === "SkillUsed") {
      const units = [...(data.player?.active || []), ...(data.player?.reserve || []), ...(data.enemies || []), ...(data.summons || [])];
      const actor = units.find((unit) => unit.id === event.actorId);
      const skill = actor?.skills?.find((entry) => entry.key === event.skillKey);
      const skillKey = String(event.skillKey || "").toLowerCase();
      const skillCategory = String(skill?.category || "").toLowerCase();
      const skillName = String(skill?.name || "").toLowerCase();
      const isUltimate = skillKey === "ultimate"
        || skillKey.includes("ultimate")
        || skillCategory.includes("ultimate")
        || skillName.startsWith("ultimate:")
        || skill?.isUltimate === true
        || actor?.ultimate?.key === event.skillKey;
      if (actor && isUltimate) showUltimateCinematic(actor, skill);
    }
  }
}
function renderBattle(data) {
  current = data;
  setWaveStatus(data);
  processPresentationEvents(data);
  $("lobby").classList.add("hidden");
  $("battle").classList.remove("hidden");
  $("round-number").textContent = data.round || 1;
  $("seed-display").textContent = `SEED ${data.seed ?? "—"}`;
  $("connection").textContent = "ENGINE ONLINE";
  queueAttackFx(data.events);
  renderInitiative(data.initiative, data.initiativeCurrentId);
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
const { renderEventInspector, resetEventInspector } = createEventInspector({ $, esc, eventCategory, eventLabels, unitName });
function skillAssetUrl(characterId, slot) {
  const allowedSlots = ["passive", "skill1", "skill2", "skill3", "ultimate"];
  if (!characterId || !allowedSlots.includes(slot)) return "";
  return "/assets/profiles/" + encodeURIComponent(activeProfileId()) +
    "/skills/" + encodeURIComponent(characterId) + "/" + slot + ".webp";
}
function skillArtUrl(action) {
  const art = action?.skillArt;
  return art ? skillAssetUrl(art.characterId, art.slot) : "";
}
function renderSkillPreview(action) {
  const preview = $("skill-preview");
  if (!preview) return;
  if (!action || action.type !== "skill") {
    preview.innerHTML = "";
    preview.classList.add("hidden");
    return;
  }
  const description = action.description || "No skill description is available.";
  const targetLabel = action.targeting === "mode"
    ? "CHOOSE A MODE"
    : action.targeting === "none"
      ? "NO TARGET REQUIRED"
      : "TARGET · " + String(action.targeting).toUpperCase();
  preview.innerHTML =
    '<div class="skill-preview-copy"><span class="skill-preview-label">SELECTED SKILL</span><strong>' +
    esc(action.name || "Skill") + '</strong><p>' + esc(description) +
    '</p></div><span class="skill-preview-target">' + esc(targetLabel) + '</span>';
  preview.classList.remove("hidden");
}
function renderActions(data) {
  const p = data.pending;
  if (!p) {
    currentPendingKey = null;
    selectedAction = null;
  } else {
    const pendingKey = String(p.actor.id) + ":" + String(p.round);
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
          description: selectedAction.description || null,
        }
      : null,
    inputLocked: busy,
  });
  // Keep button nodes (and hover/focus state) between polls unless action state changes.
  if (nextSignature === lastActionSignature) return;
  lastActionSignature = nextSignature;
  if (!p) {
    renderSkillPreview(null);
    $("turn-title").textContent =
      data.phase === "finished"
        ? "Encounter resolved"
        : "Resolving enemy action…";
    $("action-area").innerHTML =
      '<div class="waiting">' + (data.phase === "finished" ? "The battle has ended." : "The engine is resolving combat…") + '</div>';
    $("command-prompt").textContent = "WAITING FOR THE ENGINE";
    $("target-area").classList.add("hidden");
    return;
  }
  $("turn-title").textContent = p.actor.name + " · YOUR TURN";
  $("command-prompt").textContent = selectedAction
    ? "SELECT A " + String(selectedAction.targeting || "target").toUpperCase() + " · ESC TO CANCEL"
    : "CLICK AN ENEMY TO BASIC ATTACK";
  renderSkillPreview(selectedAction);
  const skills = p.actions.filter((a) => a.type === "skill");
  let html = skills.map((a) => {
    const iconUrl = skillArtUrl(a);
    const isUltimate = a.key === "ultimate" || a.skillArt?.slot === "ultimate";
    const description = a.description || "No skill description is available.";
    const cost = a.cost ?? 0;
    const meta = [
      { label: String(cost) + " MP" },
      ...(a.cooldown ? [{ label: "CD " + a.cooldown }] : []),
      ...(!a.usable ? [{ label: "UNAVAILABLE", kind: "is-unavailable" }] : []),
    ].map((item) => '<span class="skill-meta-item' + (item.kind ? " " + item.kind : "") + '">' + esc(item.label) + '</span>').join("");
    const accessibleLabel = (a.name || "Skill") + ". " + description + ". " +
      String(cost) + " MP" + (a.cooldown ? ". Cooldown " + a.cooldown : "") +
      (a.usable ? "" : ". Unavailable.");
    return '<button class="skill-chip' +
      (a.usable ? "" : " unavailable") +
      (selectedAction?.key === a.key ? " chosen" : "") +
      (isUltimate ? " ultimate-skill" : "") +
      '" data-skill="' + esc(a.key) + '" aria-pressed="' +
      (selectedAction?.key === a.key ? "true" : "false") + '"' +
      (a.usable ? "" : " disabled") +
      ' title="' + esc((a.name || "Skill") + " — " + description) + '" aria-label="' + esc(accessibleLabel) + '">' +
      '<span class="skill-art-wrap' + (iconUrl ? "" : " is-missing") + '" aria-hidden="true">' +
      (iconUrl ? '<img class="skill-art" src="' + esc(iconUrl) + '" alt="" loading="lazy">' : "") +
      '<span class="skill-art-fallback">' + (isUltimate ? "✦" : "◇") + '</span></span>' +
      '<span class="skill-card-body"><span class="skill-title-row"><span class="skill-name">' +
      esc(a.name) + '</span>' + (isUltimate ? '<span class="skill-category-badge">ULTIMATE</span>' : "") +
      '</span><span class="skill-meta">' + meta + '</span></span></button>';
  }).join("");
  const sw = p.actions.find((a) => a.type === "switch");
  if (sw?.reserves?.some((x) => x.alive))
    html += '<button class="skill-chip switch-chip" id="switch-action" aria-label="Switch to a reserve ally">' +
      '<span class="skill-art-wrap switch-art" aria-hidden="true"><span class="skill-art-fallback">⇄</span></span>' +
      '<span class="skill-card-body"><span class="skill-title-row"><span class="skill-name">Switch</span></span>' +
      '<span class="skill-meta"><span class="skill-meta-item">RESERVE</span></span></span></button>';
  $("action-area").innerHTML =
    html ||
    '<div class="waiting">No skills available. Click an enemy for a basic attack.</div>';
  $("action-area").querySelectorAll(".skill-art").forEach((img) => {
    img.addEventListener("error", () => {
      const wrapper = img.closest(".skill-art-wrap");
      img.remove();
      wrapper?.classList.add("is-missing");
    }, { once: true });
  });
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
  renderActions(current);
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
          description: mode.description || action.description,
        };
        renderActions(current);
        if (mode.targeting === "none")
          sendDecision({ type: "skill", skillKey: action.key, mode: mode.id });
        else {
          $("target-area").classList.add("hidden");
          $("command-prompt").textContent =
            `${mode.label.toUpperCase()} · CLICK A TARGET`;
        }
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
  renderSkillPreview(null);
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
function setTurnInputLock(locked) {
  const battle = $("battle");
  const dock = document.querySelector(".command-dock");
  battle?.classList.toggle("turn-input-locked", locked);
  dock?.classList.toggle("is-resolving", locked);
  $("battle-stage")?.setAttribute("aria-busy", String(locked));

  for (const root of [$("action-area"), $("target-area")]) {
    root?.querySelectorAll("button").forEach((button) => {
      if (locked) {
        if (button.dataset.turnLockWasEnabled === undefined) {
          button.dataset.turnLockWasEnabled = String(!button.disabled);
        }
        button.disabled = true;
      } else if (button.dataset.turnLockWasEnabled !== undefined) {
        button.disabled = button.dataset.turnLockWasEnabled !== "true";
        delete button.dataset.turnLockWasEnabled;
      }
    });
  }

  document.querySelectorAll(".unit-card").forEach((card) => {
    card.disabled = locked || !card.classList.contains("targetable");
  });
}
async function sendDecision(decision) {
  if (busy) return;
  busy = true;
  lastDecisionAt = Date.now();
  selectedAction = null;
  renderSkillPreview(null);
  $("command-prompt").textContent = "ACTION RESOLVING…";
  $("target-area").classList.add("hidden");
  setTurnInputLock(true);
  try {
    await api("/api/action", { decision });
    // The buttons and cards were disabled in place, so force both to redraw even
    // when the next turn looks identical (same actor, round and unit values).
    lastActionSignature = "";
    lastCombatantSignature = "";
    poll();
  } catch (e) {
    toast(e.message);
    busy = false;
    lastDecisionAt = 0;
    setTurnInputLock(false);
    lastActionSignature = "";
    lastCombatantSignature = "";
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
    document.body.classList.remove("engine-offline");
    if (data.phase !== "lobby") {
      if (data.pending) {
        busy = Boolean(lastDecisionAt && Date.now() - lastDecisionAt < MIN_TURN_INPUT_LOCK_MS);
      } else if (data.phase === "finished" || data.phase === "error") {
        busy = false;
      } else {
        busy = true;
      }
      renderBattle(data);
      setTurnInputLock(busy);
    }
  } catch (e) {
    $("connection").textContent = "ENGINE OFFLINE";
    document.body.classList.add("engine-offline");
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
  // The arena is about to be hidden; leaving it fullscreen locks page scrolling.
  $("battle-stage").classList.remove("fullscreen-fallback", "is-fullscreen");
  if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
  await api("/api/reset", {});
  current = null;
  selected = [];
  lastLog = [];
  lastUnits.clear();
  renderPreviousUnits.clear();
  lastFxSeq = null;
  fxQueue.length = 0;
  fxPending.clear();
  waveBannerQueue = [];
  waveBannerActive = false;
  clearTimeout(ultimateHideTimer);
  clearTimeout(ultimateExitTimer);
  cancelAnimationFrame(ultimateFrame);
  $("ultimate-cinematic").classList.remove("is-active");
  $("wave-banner").hidden = true;
  $("ultimate-cinematic").hidden = true;
  lastUiEventSeq = 0;
  ((lastCombatantSignature = ""), (lastActionSignature = ""));
  currentPendingKey = null;
  selectedAction = null;
  busy = false;
  lastDecisionAt = 0;
  setTurnInputLock(false);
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
async function loadRosterForActiveProfile(profileData) {
  await populateProfile(profileData);
  $("roster-search").value = "";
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
  initArenaFit();
  initEffectsDock();
  try {
    const profileData = await api("/api/profile");
    await loadRosterForActiveProfile(profileData);
    $("connection").textContent = "ENGINE ONLINE";
    const state = await api("/api/state");
    if (state.phase && state.phase !== "lobby") {
      lastUiEventSeq = Math.max(0, ...(state.events || []).map((event) => Number(event.seq) || 0));
      selected = state.player?.active?.map((x) => x.id) || [];
      lastLog = [];
      lastUnits.clear();
      renderPreviousUnits.clear();
      lastCombatantSignature = "";
      lastActionSignature = "";
      currentPendingKey = null;
      busy = !state.pending;
      renderBattle(state);
      setTurnInputLock(busy);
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
$("roster-search").addEventListener("input", renderRoster);
let characterInfoTrigger = null;
function openCharacterInfo(id, trigger) {
  const character = characters.find((entry) => entry.id === id);
  if (!character) return;
  characterInfoTrigger = trigger;
  $("character-info").style.setProperty("--character-accent", colorFor(character.faction)[1]);
  $("character-info-title").textContent = character.name;
  const stats = Object.entries(character.stats || {}).filter(([, value]) => Number.isFinite(Number(value)))
    .map(([key, value]) => `<span><b>${esc(key)}</b> ${esc(Math.round(Number(value)))}</span>`).join("");
  $("character-info-content").innerHTML = `<div class="character-info-intro" style="--character-accent:${colorFor(character.faction)[1]}"><span class="unit-icon-frame"><img src="${esc(unitIconUrl(id))}" alt=""></span><div><p>${esc(character.codename || character.subtitle || "")}</p>${visualGroups(character, activeProfileId(), esc)}</div></div><h3>Stats</h3><div class="lineup-stats">${stats}</div><h3>Passive</h3><div class="lineup-passive"><div><strong>${esc(character.passive || "Passive")}</strong><p>${esc(character.passiveDescription || "No description available.")}</p></div></div>`;
  $("character-info").showModal();
}
$("character-info-close").addEventListener("click", () => $("character-info").close());
$("character-info").addEventListener("click", (event) => {
  const dialog = $("character-info");
  if (event.target !== dialog) return;
  const bounds = dialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right ||
      event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
});
$("character-info").addEventListener("close", () => {
  characterInfoTrigger?.focus();
  characterInfoTrigger = null;
});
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
    lastUiEventSeq = 0;
    waveBannerQueue = [];
    waveBannerActive = false;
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
    const skills = Array.isArray(unit.skills) && unit.skills.length ? unit.skills : (source.skills || source.abilities || []);
    const skillList = Array.isArray(skills) ? skills : Object.entries(skills).map(([name, detail]) => ({ name, ...(typeof detail === "object" ? detail : { description: detail }) }));
    const characterId = unit.skillSet || source.id || unit.id;
    const lineupArt = (slot, className) => {
      const url = skillAssetUrl(characterId, slot);
      return url ? `<img class="${className}" src="${esc(url)}" alt="" aria-hidden="true" loading="lazy" onerror="this.remove()">` : "";
    };
    function resolveLineupSkillSlot(skill, index) {
      const key = String(skill.key || skill.slot || "").toLowerCase().replace(/[^a-z0-9]/g, "");
      if (["skill1", "skill2", "skill3", "ultimate"].includes(key)) return key;
      const category = String(skill.category || "").toLowerCase();
      if (category.includes("ultimate")) return "ultimate";
      const numbered = category.match(/skill\s*([1-3])/);
      if (numbered) return "skill" + numbered[1];
      return ["skill1", "skill2", "skill3", "ultimate"][index] || "";
    }
    const skillMarkup = skillList.length ? skillList.map((skill, index) => {
      const slot = resolveLineupSkillSlot(skill, index);
      const art = slot ? lineupArt(slot, "lineup-ability-art") : "";
      return `<article class="lineup-ability">${art}<div class="lineup-ability-copy"><strong>${esc(skill.name || skill.label || skill.id || "Ability")}</strong><p>${esc(skill.description || skill.desc || skill.details || "Description not supplied by this content profile.")}</p></div></article>`;
    }).join("") : '<p class="lineup-muted">No active skill descriptions are defined.</p>';
    const passiveData = unit.passiveData || (typeof unit.passive === "object" ? unit.passive : null) || source.passive || null;
    const passiveName = unit.passiveName || passiveData?.name || source.passiveSkill?.title || (typeof unit.passive === "string" ? unit.passive : "");
    const passiveDescription = unit.passiveDescription || passiveData?.description || source.passiveSkill?.description || "";
    const passiveMarkup = passiveName || passiveDescription
      ? `<div class="lineup-passive">${lineupArt("passive", "lineup-passive-art")}<div class="lineup-passive-copy">${passiveName ? `<strong>${esc(passiveName)}</strong>` : ""}<p>${esc(passiveDescription || "No detailed passive description is available.")}</p></div></div>`
      : '<p class="lineup-muted">No passive description is defined for this unit.</p>';
    const groups = visualGroups(unit, activeProfileId(), esc);
    return `${groups}<div class="lineup-stats">${statRows}</div><div class="lineup-abilities"><details class="lineup-details"><summary>Skills <span>${skillList.length}</span></summary>${skillMarkup}</details><details class="lineup-details"><summary>Passive</summary>${passiveMarkup}</details></div>`;
  };
  const renderTeam = (title, units, side) => `<section class="lineup-team ${side}"><h3>${title}</h3>${units.map((unit) => `<article class="lineup-unit" style="--character-accent:${colorFor(unit.faction)[1]}"><span class="unit-icon-frame"><img src="${esc(unitIconUrl(unit.id))}" alt=""></span><div class="lineup-unit-body"><header><strong>${esc(unit.name || unit.id)}</strong><small>${esc(unit.role || (unit.summon ? "Summon" : "Combatant"))} · ${unit.reserve ? "Reserve" : unit.incapacitated || !unit.alive ? "Incapacitated" : "Active"}</small></header>${statsMarkup(unit)}</div></article>`).join("") || '<p class="lineup-muted">No units in this lineup.</p>'}</section>`;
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
  resetEventInspector();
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
    results.innerHTML = groupBatchSections(renderBatchReport(report)) + exportControls(report);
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
    output.innerHTML = renderExperimentComparison(comparison, esc);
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

// Battle polling stops in the lobby, so check the server there too.
setInterval(async () => {
  if (pollingActive) return;
  let online = true;
  try { await api("/api/state"); } catch (_) { online = false; }
  $("connection").textContent = online ? "ENGINE ONLINE" : "ENGINE OFFLINE";
  document.body.classList.toggle("engine-offline", !online);
}, 5000);
