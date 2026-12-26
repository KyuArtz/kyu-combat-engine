import { unitIconUrl } from "./contentAssets.mjs";

export function createDeployment(ctx) {
function activeSlots() {
  return Number(ctx.$("active-slots").value || 3);
}
function reserveSlots() {
  return Number(ctx.$("reserve-slots").value || 0);
}
function totalSlots() {
  return activeSlots() + reserveSlots();
}
function renderRoster() {
  const filter = ctx.$("faction-filter").value,
    query = (ctx.$("roster-search")?.value || "").trim().toLowerCase(),
    visible = ctx.characters.filter(
      (c) => (filter === "all" || c.faction === filter) &&
        (!query || [c.name, c.codename, c.subtitle, c.faction, c.role, ...[].concat(c.roles || [], c.masteries || [])]
          .filter(Boolean).join(" ").toLowerCase().includes(query)),
    );
  ctx.$("roster-grid").innerHTML = visible
    .map((c) => {
      const [tint, glow] = ctx.colorFor(c.faction),
        chosen = ctx.selected.includes(c.id);
      return `<div class="hero-card-shell"><button class="hero-card ${chosen ? "selected" : ""}" data-id="${ctx.esc(c.id)}" aria-pressed="${chosen}" style="--tint:${tint};--glow:${glow}"><div class="hero-art"><img src="${ctx.portrait(c.id)}" alt="" loading="lazy"><span class="hero-index">${String(ctx.characters.indexOf(c) + 1).padStart(2, "0")}</span><div class="hero-info"><div class="hero-name">${ctx.esc(c.name)}</div><div class="hero-sub">${ctx.esc(c.codename || c.subtitle || c.faction)}</div></div></div><span class="selected-mark" aria-hidden="true">✓</span></button><button class="hero-info-button" type="button" data-info="${ctx.esc(c.id)}" aria-label="Character info for ${ctx.esc(c.name)}" title="Character info">i</button></div>`;
    })
    .join("") || '<p class="roster-empty">No characters match your search or faction filter.</p>';
  document
    .querySelectorAll(".hero-card")
    .forEach((card) =>
      card.addEventListener("click", () => toggleCharacter(card.dataset.id)),
    );
  document.querySelectorAll("[data-info]").forEach((button) =>
    button.addEventListener("click", () => ctx.openCharacterInfo(button.dataset.info, button))
  );
  renderSelected();
}
function toggleCharacter(id) {
  const focusedCard = document.activeElement?.closest(".hero-card");
  if (ctx.selected.includes(id)) ctx.selected = ctx.selected.filter((x) => x !== id);
  else if (ctx.selected.length < totalSlots()) ctx.selected.push(id);
  else
    ctx.toast(
      `Deployment is full (${totalSlots()} slots). Adjust deployment or remove a character.`,
    );
  renderRoster();
  if (focusedCard) [...document.querySelectorAll(".hero-card")].find((card) => card.dataset.id === id)?.focus();
}
function renderSelected() {
  ctx.$("selected-count").textContent = `${ctx.selected.length} / ${totalSlots()}`;
  const active = activeSlots(),
    reserve = reserveSlots();
  ctx.$("deployment-summary").textContent =
    `${active} active · ${reserve} reserve · ${totalSlots()} total`;
  const nodes = ctx.selected.map((id, i) => {
    const c = ctx.characters.find((x) => x.id === id);
    const slotType = i < active ? "ACTIVE" : "RESERVE";
    return `<div class="selected-slot ${slotType.toLowerCase()}-deployment-slot"><span class="unit-icon-frame deployment-unit-icon"><img src="${ctx.esc(unitIconUrl(id))}" alt=""></span><span>${String(i + 1).padStart(2, "0")}</span><strong>${ctx.esc(c.name)} <small>${slotType}</small></strong><button data-remove="${id}" aria-label="Remove">×</button></div>`;
  });
  while (nodes.length < totalSlots()) {
    const i = nodes.length,
      slotType = i < active ? "ACTIVE" : "RESERVE";
    nodes.push(
      `<div class="empty-slot ${slotType.toLowerCase()}-empty-slot">SELECT ${slotType} <span>${String(i + 1).padStart(2, "0")}</span></div>`,
    );
  }
  ctx.$("selected-list").innerHTML = nodes.map((node, index) =>
    (index === 0 ? '<div class="deployment-group-label">Active</div>' :
      index === active ? '<div class="deployment-group-label reserve-label">Reserve</div>' : "") + node
  ).join("");
  document
    .querySelectorAll("[data-remove]")
    .forEach((b) =>
      b.addEventListener("click", () => toggleCharacter(b.dataset.remove)),
    );
  ctx.$("start-battle").disabled =
    ctx.selected.length < active || ctx.selected.length > totalSlots();
}

  return { activeSlots, reserveSlots, totalSlots, renderRoster };
}
