// Small line icons for unit roles, drawn on a 24x24 grid.
const PATHS = {
  warrior: "M5 19L18 6V4h-2L3 17M6 14l4 4",
  assassin: "M12 3l3 9-3 3-3-3zM8 15h8M12 15v6",
  guardian: "M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z",
  mage: "M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z",
  healer: "M9 4h6v5h5v6h-5v5H9v-5H4V9h5z",
  marksman: "M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM12 2v6M12 16v6M2 12h6M16 12h6",
  vanguard: "M5 12l7-7 7 7M5 19l7-7 7 7",
  juggernaut: "M7 4h10l4 8-4 8H7l-4-8z",
  tactician: "M6 21V4h12l-3 4 3 4H6",
  demolitionist: "M10 8a6 6 0 1 0 .1 0M14 10l3-4M18 3v2M21 6h-2",
  stalker: "M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6zM12 10v4",
  support: "M12 20l-7-7a4 4 0 0 1 7-5 4 4 0 0 1 7 5z",
  versatile: "M4 9h13l-3-3M20 15H7l3 3",
  disruptor: "M13 2L5 14h6l-1 8 9-12h-6z",
  skirmisher: "M4 6l6 6-6 6M12 6l6 6-6 6",
  suppression: "M4 6h16M4 12h16M4 18h16",
};
const ALIASES = { "field medic": "healer", "field-medic": "healer", jaggernaut: "juggernaut" };

export function roleBadges(roles, esc) {
  const names = [].concat(roles || []).flatMap((role) => String(role).split("/")).map((role) => role.trim()).filter(Boolean);
  if (!names.length) return "";
  const badges = names.map((name) => {
    const key = name.toLowerCase();
    const path = PATHS[ALIASES[key] || key];
    const art = path ? `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>` : `<b>${esc(name[0].toUpperCase())}</b>`;
    return `<i class="role-badge" role="img" title="${esc(name)}" aria-label="${esc(name)}">${art}</i>`;
  }).join("");
  return `<span class="unit-role">${badges}</span>`;
}
