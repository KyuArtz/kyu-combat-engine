import { roleBadges } from "./roleIcons.mjs";
import { assetIconList } from "./contentAssets.mjs";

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
    visible = ctx.characters.filter(
      (c) => filter === "all" || c.faction === filter,
    );
  ctx.$("roster-grid").innerHTML = visible
    .map((c) => {
      const [tint, glow] = ctx.colorFor(c.faction),
        chosen = ctx.selected.includes(c.id);
      const stats = c.stats || {};
      const statLine = [["HP", stats.HP], ["ATK", stats.ATK], ["MP", stats.MP], ["SPD", stats.SPD]]
        .filter(([, value]) => Number.isFinite(Number(value)))
        .map(([label, value]) => `<span><b>${label}</b> ${Math.round(Number(value))}</span>`).join("");
      const profileId = ctx.getProfileId?.() || "lotc";
      const roleAssets = roleBadges(c.roles?.length ? c.roles : c.role, ctx.esc, profileId);
      const factionAssets = assetIconList(c.factions?.length ? c.factions : [c.faction], "factions", profileId, ctx.esc, "hero-faction-icons");
      const masteryAssets = assetIconList(c.masteries, "masteries", profileId, ctx.esc, "hero-mastery-icons");
      return `<button class="hero-card ${chosen ? "selected" : ""}" data-id="${ctx.esc(c.id)}" style="--tint:${tint};--glow:${glow}"><div class="hero-art"><img src="${ctx.portrait(c.id)}" alt="${ctx.esc(c.name)} portrait" loading="lazy"><span class="hero-index">${String(ctx.characters.indexOf(c) + 1).padStart(2, "0")}</span><div class="hero-info"><div class="hero-name">${ctx.esc(c.name)}</div><div class="hero-sub">${ctx.esc(c.codename || c.subtitle || c.faction)}</div><div class="hero-asset-rail">${roleAssets}${factionAssets}${masteryAssets}</div><div class="hero-ability" title="${ctx.esc(c.passiveDescription || "")}"><strong>${ctx.esc(c.passive || c.signatureAbility || "Combat kit")}</strong><small>${ctx.esc(c.passiveDescription || "")}</small></div><div class="hero-stats">${statLine || `<span>${ctx.esc(c.faction || "Combatant")}</span>`}</div></div></div><span class="selected-mark">✓</span></button>`;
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
  if (ctx.selected.includes(id)) ctx.selected = ctx.selected.filter((x) => x !== id);
  else if (ctx.selected.length < totalSlots()) ctx.selected.push(id);
  else
    ctx.toast(
      `Deployment is full (${totalSlots()} slots). Adjust deployment or remove a character.`,
    );
  renderRoster();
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
    return `<div class="selected-slot ${slotType.toLowerCase()}-deployment-slot"><img src="${ctx.portrait(id)}" alt=""><span>${String(i + 1).padStart(2, "0")}</span><strong>${ctx.esc(c.name)} <small>${slotType}</small></strong><button data-remove="${id}" aria-label="Remove">×</button></div>`;
  });
  while (nodes.length < totalSlots()) {
    const i = nodes.length,
      slotType = i < active ? "ACTIVE" : "RESERVE";
    nodes.push(
      `<div class="empty-slot ${slotType.toLowerCase()}-empty-slot">SELECT ${slotType} <span>${String(i + 1).padStart(2, "0")}</span></div>`,
    );
  }
  ctx.$("selected-list").innerHTML = nodes.join("");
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
