// Initiative order bar: the acting unit first, then the forecast turns.
export function renderInitiative(order = [], esc) {
  const bar = document.getElementById("initiative-bar");
  if (!bar) return;
  const html = order.map((unit, i) =>
    `<span class="turn-token ${unit.side === "enemy" ? "enemy" : "ally"}${i === 0 ? " now" : ""}" title="${i === 0 ? "Now: " : ""}${esc(unit.name)}"><img src="/unit-icons/${encodeURIComponent(unit.id)}.webp" alt="${esc(unit.name)}"></span>`,
  ).join("");
  // Only touch the DOM on change, so polling does not reload the icons.
  if (bar.dataset.html !== html) bar.innerHTML = bar.dataset.html = html;
}
