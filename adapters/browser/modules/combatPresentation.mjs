import { assetIconList } from "./contentAssets.mjs";
import { roleBadges } from "./roleIcons.mjs";
export function createCombatPresentation({ $, esc, colorFor, portrait, bar, displayUnit, getCurrent, detectChanges, renderEffects, onUnitClick, fallbackPortrait, isRetained = () => false }) {
  function summonPill(unit) {
    const hp = Math.max(0, Math.min(100, (unit.hp / Math.max(1, unit.maxHp)) * 100));
    const role = String(unit.role || "").toLowerCase();
    const typeIcon = /drone|machine|robot|synthetic/.test(role) ? "⚙" : /beast|hound|creature|animal/.test(role) ? "♧" : "✧";
    const down = Boolean(unit.incapacitated || !unit.alive);
    return `<div class="summon-pill passive ${down ? "is-down" : "is-alive"}" title="${esc(unit.name)} · ${Math.max(0, unit.hp)}/${unit.maxHp} HP"><span class="summon-type-icon" aria-hidden="true">${typeIcon}</span><strong>${esc(unit.name)}</strong><span class="summon-mini-track"><i style="width:${hp}%"></i></span><small>${Math.max(0, unit.hp)}</small></div>`;
  }

  function unitCard(rawUnit, idx, side, compact = false, attachedSummons = []) {
    const unit = displayUnit(rawUnit);
    const [tint, glow] = colorFor(unit.faction);
    const owner = unit.ownerId ? [...(getCurrent()?.player?.active || []), ...(getCurrent()?.player?.reserve || [])].find((candidate) => candidate.id === unit.ownerId) : null;
    const [ownerTint] = colorFor(owner?.faction);
    const untargetableSummon = Boolean(unit.summon && (unit.passiveSummon || unit.untargetable || unit.targetableByEnemy === false));
    const clickable = Boolean(getCurrent()?.pending && unit.alive && !unit.reserve && !unit.incapacitated && !untargetableSummon);
    const isActive = getCurrent()?.pending?.actor?.id === unit.id;
    const incapacitated = Boolean(unit.incapacitated || !unit.alive);
    const cls = ["unit-card", compact ? "reserve-card" : "", incapacitated ? "down incapacitated" : "", clickable ? "targetable" : "", isActive ? "active-attacker" : "", unit.summon ? "summon-card" : ""].filter(Boolean).join(" ");
    const art = unit.summon ? fallbackPortrait : unit.side === "enemy"
      ? `/assets/shared/units/icons/${encodeURIComponent(unit.skillSet || unit.id)}.webp`
      : portrait(unit.id);
    const shieldValue = Math.max(0, Number(unit.shields) || 0);
    const roleLabel = Array.isArray(unit.roles) && unit.roles.length ? unit.roles.join(" / ") : unit.role || "";
    const profileId = getCurrent()?.contentProfile?.id || "lotc";
    const roleArt = roleBadges(unit.roles?.length ? unit.roles : unit.role, esc, profileId);
    const factionArt = assetIconList(unit.factions?.length ? unit.factions : [unit.faction], "factions", profileId, esc, "unit-faction-icons");
    const masteryArt = assetIconList(unit.masteries, "masteries", profileId, esc, "unit-mastery-icons");
    const card = `<button class="${cls} ${untargetableSummon ? "untargetable-summon" : ""}" data-unit="${esc(unit.id)}" data-side="${side}" style="--unit-glow:${glow};--tint:${tint};--owner-tint:${ownerTint}" ${clickable ? "" : "disabled"} aria-label="${esc(unit.name)} · ${Math.max(0, unit.hp)} HP of ${unit.maxHp} · ${Math.max(0, unit.mp)} MP of ${unit.maxMp}${shieldValue ? ` · Shield ${shieldValue}` : ""}"><div class="unit-portrait ${shieldValue > 0 ? "shielded" : ""}"><img src="${art}" alt="${esc(unit.name)}">${roleArt}<div class="unit-identity"><strong class="unit-name">${esc(unit.name)}</strong>${roleLabel ? `<span class="unit-role-label">${esc(roleLabel)}</span>` : ""}${factionArt || masteryArt ? `<span class="unit-asset-rail">${factionArt}${masteryArt}</span>` : ""}</div>${shieldValue > 0 ? `<span class="shield-aura" aria-label="Shield active"></span>` : ""}</div><div class="hp-stack">${bar(unit.hp, unit.maxHp)}${shieldValue > 0 ? `<i class="hp-shield" style="width:${Math.min(100, (shieldValue / Math.max(1, unit.maxHp)) * 100)}%"></i>` : ""}<span class="bar-text">HP ${Math.max(0, unit.hp)} / ${unit.maxHp}</span></div><div class="mp-stack">${bar(unit.mp, unit.maxMp, "mp")}<span class="bar-text">MP ${Math.max(0, unit.mp)} / ${unit.maxMp}</span></div></button>`;
    return `<div class="unit-card-shell">${attachedSummons.length ? `<div class="owner-summons">${attachedSummons.map(summonPill).join("")}</div>` : ""}${card}</div>`;
  }

  function statusIcons(units, side, reserve = false) {
    return units.map((unit) => {
      const down = Boolean(unit.incapacitated || !unit.alive);
      const stateClass = down ? "is-down" : reserve ? "is-reserve" : "is-alive";
      const stateLabel = down ? "Incapacitated" : reserve ? "Reserve" : "Active";
      const iconPath = `/unit-icons/${encodeURIComponent(unit.id)}.webp`;
      return `<span class="arena-unit-state ${stateClass}" title="${esc(unit.name)} · ${stateLabel}" aria-label="${esc(unit.name)} ${stateLabel.toLowerCase()}"><img src="${iconPath}" alt="" loading="lazy" onerror="this.onerror=null;this.src='${fallbackPortrait}'"><span class="state-tooltip">${esc(unit.name)}</span></span>`;
    }).join("");
  }

  // Enemies currently on screen, kept so a downed one can be shown even after
  // the engine has replaced or removed it.
  const onField = new Map();

  function renderCombatants(data) {
    detectChanges(data);
    const allies = data.player?.active || [];
    const allyReserve = data.player?.reserve || [];
    const enemies = (data.enemies || []).filter((unit) => !unit.summon);
    const enemyReserve = []; // Enemy reserve cards are intentionally withheld until targetable.
    const summons = [...(data.summons || [])];
    const present = new Set([...enemies, ...summons].map((unit) => unit.id));
    for (const unit of onField.values()) {
      if (present.has(unit.id) || !isRetained(unit.id)) continue;
      (unit.summon ? summons : enemies).push({ ...unit, hp: 0, alive: false, incapacitated: true });
    }
    const enemyActive = enemies.filter((unit) => !unit.reserve && ((unit.alive && !unit.incapacitated) || isRetained(unit.id)));
    const isPassive = (unit) => unit.passiveSummon || unit.untargetable || !unit.targetableByEnemy;
    const passiveAllies = summons.filter((unit) => unit.side === "ally" && isPassive(unit) && ((unit.alive && !unit.incapacitated) || isRetained(unit.id)));
    const passiveEnemies = summons.filter((unit) => unit.side === "enemy" && isPassive(unit) && ((unit.alive && !unit.incapacitated) || isRetained(unit.id)));
    const activeSummonsAlly = summons.filter((unit) => unit.side === "ally" && !isPassive(unit) && ((unit.alive && !unit.incapacitated) || isRetained(unit.id))).slice(0, 2);
    const activeSummonsEnemy = summons.filter((unit) => unit.side === "enemy" && !isPassive(unit) && ((unit.alive && !unit.incapacitated) || isRetained(unit.id))).slice(0, 2);
    // While a downed enemy is still being shown, newcomers wait their turn.
    const holding = [...onField.keys()].some(isRetained);
    const arrived = (unit) => !holding || onField.has(unit.id) || isRetained(unit.id);
    const enemyShown = enemyActive.filter(arrived);
    const enemySummonsShown = [...passiveEnemies, ...activeSummonsEnemy].filter(arrived);
    if (!holding) onField.clear();
    for (const unit of [...enemyShown, ...enemySummonsShown]) onField.set(unit.id, unit);
    const allyCards = allies.filter((unit) => (unit.alive && !unit.incapacitated) || isRetained(unit.id)).map((unit, i) => unitCard(unit, i, "ally")).join("");
    const enemyCards = enemyShown.map((unit, i) => unitCard(unit, i, "enemy")).join("");
    // Untargetable summons remain full-sized arena cards; their disabled hitbox prevents targeting.
    $("ally-summon-pills").innerHTML = "";
    $("enemy-summon-pills").innerHTML = "";
    $("ally-side").innerHTML = allyCards + [...passiveAllies, ...activeSummonsAlly].map((unit, i) => unitCard(unit, i, "ally")).join("");
    $("enemy-side").innerHTML = enemyCards + enemySummonsShown.map((unit, i) => unitCard(unit, i, "enemy")).join("");
    // Reserve and incapacitated units are represented only by the icon rail, never by miniature cards.
    const allyActiveStates = [...allies, ...summons.filter((unit) => unit.side === "ally")];
    const enemyActiveStates = [...enemies.filter((unit) => !unit.reserve), ...summons.filter((unit) => unit.side === "enemy")];
    $("ally-reserve-states").innerHTML = statusIcons(allyReserve, "ally", true);
    $("ally-active-states").innerHTML = statusIcons(allyActiveStates, "ally", false);
    $("enemy-active-states").innerHTML = statusIcons(enemyActiveStates, "enemy", false);
    $("enemy-reserve-states").innerHTML = statusIcons(enemies.filter((unit) => unit.reserve && unit.alive && !unit.incapacitated), "enemy", true);

    document.querySelectorAll(".combat-side-wrap .unit-card, .reserve-row .unit-card, .incapacitated-row .unit-card").forEach((card) => card.addEventListener("click", () => onUnitClick(card.dataset.unit, card.dataset.side)));
    renderEffects(data);
  }
  return { unitCard, renderCombatants };
}
