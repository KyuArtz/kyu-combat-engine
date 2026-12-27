export function statusVisual(key, value = {}) {
  const name = String(key || "status").toLowerCase();
  if (/freeze|frozen|stun|bind|bound|sleep|silence|stagger|actiondelay/.test(name))
    return { kind: "control", symbol: /freez|frozen/.test(name) ? "❄" : "✦" };
  if (/shield|barrier|protect/.test(name)) return { kind: "shield", symbol: "⬡" };
  const debuff = value?.debuff === true || Number(value?.amount) < 0 ||
    /burn|poison|bleed|curse|slow|weak|vulner|blind|debuff|fragile|expose|mark/.test(name);
  return debuff ? { kind: "debuff", symbol: "↓" } : { kind: "buff", symbol: "↑" };
}

export function statusLabel(key) {
  return String(key || "status").replaceAll("_", " ");
}

export function renderStatusMarkers(statuses = [], esc) {
  const visible = statuses.slice(0, 4).map(({ key, turns, value }) => {
    const { kind, symbol } = statusVisual(key, value);
    const label = `${statusLabel(key)}${turns != null ? ` · ${turns} turns` : ""}`;
    return `<span class="unit-status-marker ${kind}" title="${esc(label)}" aria-label="${esc(label)}">
      <b aria-hidden="true">${symbol}</b>${turns != null ? `<small aria-hidden="true">${esc(turns)}</small>` : ""}</span>`;
  }).join("");
  if (!visible) return "";
  const extra = statuses.length > 4 ? `<span class="unit-status-more" title="${statuses.length - 4} more statuses">+${statuses.length - 4}</span>` : "";
  return `<div class="unit-status-markers">${visible}${extra}</div>`;
}
