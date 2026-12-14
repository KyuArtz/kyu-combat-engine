export function createCombatPresentation({ $, esc, colorFor, animateDelta, portrait, bar, displayUnit, getCurrent, detectChanges, renderEffects, onUnitClick, fallbackPortrait, isRetained = () => false }) {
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
    const delta = animateDelta(unit);
    const untargetableSummon = Boolean(unit.summon && (unit.passiveSummon || unit.untargetable || unit.targetableByEnemy === false));
    const clickable = Boolean(getCurrent()?.pending && unit.alive && !unit.reserve && !unit.incapacitated && !untargetableSummon);
    const isActive = getCurrent()?.pending?.actor?.id === unit.id;
    const incapacitated = Boolean(unit.incapacitated || !unit.alive);
    const cls = ["unit-card", compact ? "reserve-card" : "", incapacitated ? "down incapacitated" : "", clickable ? "targetable" : "", isActive ? "active-attacker" : "", unit.summon ? "summon-card" : ""].filter(Boolean).join(" ");
    const art = unit.summon ? fallbackPortrait : portrait(unit.id);
    const shieldValue = Math.max(0, Number(unit.shields) || 0);
    const card = `<button class="${cls} ${untargetableSummon ? "untargetable-summon" : ""}" data-unit="${esc(unit.id)}" data-side="${side}" style="--unit-glow:${glow};--tint:${tint};--owner-tint:${ownerTint}" ${clickable ? "" : "disabled"} aria-label="${esc(unit.name)} · HP ${Math.max(0, unit.hp)} of ${unit.maxHp} · MP ${Math.max(0, unit.mp)} of ${unit.maxMp}${shieldValue ? ` · Shield ${shieldValue}` : ""}"><div class="unit-portrait ${shieldValue > 0 ? "shielded" : ""}"><img src="${art}" alt="${esc(unit.name)}"><span class="unit-status">${incapacitated ? "INCAP." : unit.summon ? "SUMMON" : "✦"}</span>${shieldValue > 0 ? `<span class="shield-aura" aria-label="Shield active"></span>` : ""}${delta}</div><div class="unit-name">${esc(unit.name)}</div>${bar(unit.hp, unit.maxHp)}${bar(unit.mp, unit.maxMp, "mp")}${shieldValue > 0 ? `<div class="shield-meter"><span>SHIELD</span><strong>${shieldValue}</strong></div>` : ""}<div class="unit-values"><span>HP ${Math.max(0, unit.hp)} / ${unit.maxHp}</span><span>MP ${Math.max(0, unit.mp)} / ${unit.maxMp}</span></div></button>`;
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

  function renderCombatants(data) {
    const had = detectChanges(data);
    const allies = data.player?.active || [];
    const allyReserve = data.player?.reserve || [];
    const enemies = (data.enemies || []).filter((unit) => !unit.summon);
    const enemyReserve = []; // Enemy reserve cards are intentionally withheld until targetable.
    const enemyActive = enemies.filter((unit) => !unit.reserve && ((unit.alive && !unit.incapacitated) || isRetained(unit.id)));
    const summons = data.summons || [];
    const isPassive = (unit) => unit.passiveSummon || unit.untargetable || !unit.targetableByEnemy;
    const passiveAllies = summons.filter((unit) => unit.side === "ally" && isPassive(unit) && ((unit.alive && !unit.incapacitated) || isRetained(unit.id)));
    const passiveEnemies = summons.filter((unit) => unit.side === "enemy" && isPassive(unit) && ((unit.alive && !unit.incapacitated) || isRetained(unit.id)));
    const activeSummonsAlly = summons.filter((unit) => unit.side === "ally" && !isPassive(unit) && ((unit.alive && !unit.incapacitated) || isRetained(unit.id))).slice(0, 2);
    const activeSummonsEnemy = summons.filter((unit) => unit.side === "enemy" && !isPassive(unit) && ((unit.alive && !unit.incapacitated) || isRetained(unit.id))).slice(0, 2);
    const allyCards = allies.filter((unit) => (unit.alive && !unit.incapacitated) || isRetained(unit.id)).map((unit, i) => unitCard(unit, i, "ally")).join("");
    const enemyCards = enemyActive.map((unit, i) => unitCard(unit, i, "enemy")).join("");
    // Untargetable summons remain full-sized arena cards; their disabled hitbox prevents targeting.
    $("ally-summon-pills").innerHTML = "";
    $("enemy-summon-pills").innerHTML = "";
    $("ally-side").innerHTML = allyCards + [...passiveAllies, ...activeSummonsAlly].map((unit, i) => unitCard(unit, i, "ally")).join("");
    $("enemy-side").innerHTML = enemyCards + [...passiveEnemies, ...activeSummonsEnemy].map((unit, i) => unitCard(unit, i, "enemy")).join("");
    // Reserve and incapacitated units are represented only by the icon rail, never by miniature cards.
    const allyActiveStates = allies;
    const enemyActiveStates = enemies.filter((unit) => !unit.reserve);
    $("ally-reserve-states").innerHTML = statusIcons(allyReserve, "ally", true);
    $("ally-active-states").innerHTML = statusIcons(allyActiveStates, "ally", false);
    $("enemy-active-states").innerHTML = statusIcons(enemyActiveStates, "enemy", false);
    $("enemy-reserve-states").innerHTML = statusIcons(enemies.filter((unit) => unit.reserve && unit.alive && !unit.incapacitated), "enemy", true);
    document.querySelectorAll(".combat-side-wrap .unit-card, .reserve-row .unit-card, .incapacitated-row .unit-card").forEach((card) => card.addEventListener("click", () => onUnitClick(card.dataset.unit, card.dataset.side)));
    renderEffects(data);
    if (had) document.querySelectorAll(".float-number").forEach((node) => node.parentElement.classList.add(node.classList.contains("damage") ? "impact" : "restore"));
  }
  return { unitCard, renderCombatants };
}
