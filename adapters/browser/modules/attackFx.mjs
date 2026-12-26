import { statusVisual } from "./statusVisuals.mjs";

export function formatAttackCaption(fx, sourceName, targetName, side) {
  const hasAmount = fx.type !== "effect" && fx.amount != null && Number.isFinite(Number(fx.amount));
  const amount = hasAmount ? Math.max(0, Math.round(Number(fx.amount))).toLocaleString() : "";
  const reason = String(fx.why || "").trim();

  return {
    kicker: "",
    title: `${sourceName} ${side === "enemy" ? "◀" : "▶"} ${targetName}`,
    detail: [amount, reason].filter(Boolean).join(" · "),
  };
}

export function createAttackFx(ctx) {
// --- Attack animation: shows who hits whom. Polling delivers events in batches, so they are queued. ---
// HP bars are held back (fxPending) until each hit lands, so they never drop before the animation.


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

function displayUnit(unit) {
  const pending = ctx.fxPending.get(unit.id);
  if (!pending) return unit;
  return {
    ...unit,
    hp: Math.max(0, Math.min(unit.maxHp, unit.hp + pending.hp)),
    shields: Math.max(0, (unit.shields || 0) + pending.shield),
    alive: unit.alive || pending.hp > 0,
    incapacitated: pending.hp > 0 ? false : unit.incapacitated,
  };
}

// Built on first use: its dependencies do not exist yet when this factory runs.
let presentation;
const present = () => presentation ||= ctx.createCombatPresentation({
  $: ctx.$, esc: ctx.esc, colorFor: ctx.colorFor, portrait: ctx.portrait, bar: ctx.bar, displayUnit,
  getCurrent: () => ctx.current, detectChanges: ctx.detectChanges, renderEffects: ctx.renderEffects,
  isRetained: (id) => ctx.retainedDefeated.has(id),
  onUnitClick: ctx.onUnitClick, fallbackPortrait: ctx.PORTRAIT_FALLBACK,
});
function unitCard(...args) { return present().unitCard(...args); }
function renderCombatants(data) { return present().renderCombatants(data); }
// "−12", "30 blocked" or "−12 · 30 blocked": shielded hits count as attacks too.
const hitText = (fx) =>
  [
    fx.amount > 0 && `−${fx.amount}`,
    fx.absorbed > 0 && `${fx.absorbed} blocked`,
  ]
    .filter(Boolean)
    .join(" · ");
function fxLayer() {
  let layer = ctx.$("fx-layer");
  if (!layer) {
    layer = document.createElement("div");
    layer.id = "fx-layer";
    }
  // Only descendants of the fullscreen element are painted in fullscreen.
  const host = document.fullscreenElement || document.body;
  if (layer.parentElement !== host) host.append(layer);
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
  if (ctx.lastFxSeq === null) {
    ctx.lastFxSeq = latest;
    return;
  }
  const fresh = list.filter((e) => e.seq > ctx.lastFxSeq),
    why = new Map();
  ctx.lastFxSeq = Math.max(ctx.lastFxSeq, latest);
  let previousSource = null;
  for (const e of fresh) {
    if (e.type === "ActorDied" || e.type === "ActorDefeated") {
      const defeatedId = e.actorId || e.targetId || e.unitId;
      if (defeatedId) {
        ctx.retainedDefeated.set(defeatedId, Date.now() + 2100);
        setTimeout(async () => {
          // Keep the downed card mounted until every queued hit/impact animation has finished.
          while (fxRunning || ctx.fxQueue.length) await wait(100);
          await wait(260);
          ctx.retainedDefeated.delete(defeatedId);
          if (ctx.current) { ctx.lastCombatantSignature = ""; renderCombatants(ctx.current); ctx.lastCombatantSignature = ctx.combatantSnapshot(ctx.current); }
        }, 1800);
      }
    }
    if (e.type === "EnemyTargetChosen") why.set(e.actorId, describeWhy(e));
    const fx = ctx.toEffect(e);
    if (!fx) continue;
    fx.follow = fx.source !== null && fx.source === previousSource;
    fx.why = why.get(fx.source) || "";
    if (fx.source) previousSource = fx.source;
    ctx.fxQueue.push(fx);
    const held = ctx.fxPending.get(fx.target) || { hp: 0, shield: 0 };
    held.hp += fx.hold.hp;
    held.shield += fx.hold.shield;
    ctx.fxPending.set(fx.target, held);
  }
}
async function runAttackFx() {
  if (fxRunning) return;
  fxRunning = true;
  try {
    while (ctx.fxQueue.length) await playAttack(ctx.fxQueue.shift());
  } finally {
    fxRunning = false;
  }
}
// Show the hit: release the held-back HP for this attack and redraw only the target card.
function applyImpact(fx) {
  const held = ctx.fxPending.get(fx.target);
  if (held) {
    held.hp -= fx.hold.hp;
    held.shield -= fx.hold.shield;
    if (!held.hp && !held.shield) ctx.fxPending.delete(fx.target);
  }
  const old = unitCardFor(fx.target),
    raw = allUnits(ctx.current).find((u) => u.id === fx.target);
  if (!old || !raw) {
    if (ctx.current) renderCombatants(ctx.current);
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
    ctx.onUnitClick(card.dataset.unit, card.dataset.side),
  );
  old.replaceWith(card);
  if (oldChip?.classList.contains("unit-state-chip") && nextChip) oldChip.replaceWith(nextChip);
  ctx.renderEffects(ctx.current);
  ctx.lastUnits.set(raw.id, { hp: displayUnit(raw).hp });
  const portrait = card.querySelector(".unit-portrait");
  if (portrait) {
    if (fx.type === "heal" || fx.type === "damage")
      portrait.classList.add(fx.type === "heal" ? "restore" : "impact");
    if (["effect", "status-end", "shield", "heal"].includes(fx.type)) {
      const key = fx.statusIds?.[0];
      const value = raw.statuses?.find((entry) => entry.key === key)?.value;
      const kind = fx.type === "heal" ? "heal" : fx.type === "shield" ? "shield" : statusVisual(key, value).kind;
      const ring = document.createElement("span");
      ring.className = `status-feedback-ring ${kind} ${fx.type === "status-end" ? "is-ending" : ""}`;
      ring.setAttribute("aria-hidden", "true");
      portrait.append(ring);
      setTimeout(() => ring.remove(), 700);
    }
    if (fx.absorbed > 0) portrait.classList.add("shield-hit");
    const label = fx.type === "heal" ? `+${fx.amount} HP` : ["effect", "status-end"].includes(fx.type) ? fx.label : fx.type === "shield" ? `+${fx.amount} SHIELD` : `${fx.crit ? "CRIT " : ""}${hitText(fx)}`;
    const kind = fx.type === "heal" ? "heal" : fx.type === "status-end" ? "status-ended" : fx.type === "effect" || fx.type === "shield" ? "effect" : fx.crit ? "crit" : fx.amount > 0 ? "damage" : "absorb";
    const box = card.getBoundingClientRect(),
      float = document.createElement("span");
    float.className = `float-number floating ${kind}`;
    float.textContent = label;
    const stacked = fxLayer().querySelectorAll(`[data-for="${CSS.escape(fx.target)}"]`).length;
    float.dataset.for = fx.target;
    float.style.left = `${box.left + box.width / 2}px`;
    float.style.top = `${box.top + box.height * 0.3 - stacked * 22}px`;
    fxLayer().append(float);
    setTimeout(() => float.remove(), 1250);
  }
  return card;
}
async function playAttack(fx) {
  const from = fx.source ? unitCardFor(fx.source) : null,
    to = unitCardFor(fx.target);
  if (!from || !to) {
    applyImpact(fx);
    // Status labels are secondary, so they follow faster than hits and heals.
    await wait(reducedMotion() ? 0 : ["effect", "status-end"].includes(fx.type) ? 160 : fx.crit ? 420 : 280);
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
  const captionCopy = formatAttackCaption(
    fx,
    ctx.unitName(fx.source),
    ctx.unitName(fx.target),
    side,
  );
  const panel = document.createElement("div");
  panel.className = "fx-caption-panel";
  const title = document.createElement("strong");
  title.className = "fx-caption-title";
  title.textContent = captionCopy.title;
  const detail = document.createElement("small");
  detail.className = "fx-caption-detail";
  detail.textContent = captionCopy.detail;
  detail.hidden = !captionCopy.detail;
  panel.append(title, detail);
  caption.replaceChildren(panel);
  caption.className = `fx-caption ${side}`;
  caption.setAttribute("role", "status");
  caption.setAttribute("aria-live", "polite");
  caption.classList.remove("is-visible");
  void caption.offsetWidth;
  caption.classList.add("is-visible");
  clearTimeout(fxCaptionTimer);
  fxCaptionTimer = setTimeout(() => {
    caption.classList.remove("is-visible");
    setTimeout(() => {
      if (!caption.classList.contains("is-visible")) caption.remove();
    }, 240);
  }, 2200);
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

  return { allUnits, displayUnit, renderCombatants, queueAttackFx, runAttackFx };
}
