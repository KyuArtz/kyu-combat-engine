// Initiative order bar with keyed icon reuse and FLIP movement between turns.
import { unitIconUrl } from "./contentAssets.mjs";
export function renderInitiative(order = [], currentId = null) {
  const bar = document.getElementById("initiative-bar");
  if (!bar) return;

  const previousRects = new Map(
    [...bar.children].map((token) => [token, token.getBoundingClientRect()]),
  );
  const previous = new Map(
    [...bar.children].map((token) => [token.dataset.turnKey, token]),
  );
  const nextTokens = [];
  const retained = new Set();
  const occurrences = new Map();
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  for (const [index, unit] of order.entries()) {
    const id = String(unit.id);
    const occurrence = occurrences.get(id) || 0;
    occurrences.set(id, occurrence + 1);
    const turnKey = JSON.stringify([id, occurrence]);
    let token = previous.get(turnKey);
    const isNew = !token;
    if (!token) {
      token = document.createElement("span");
      token.className = "turn-token";
      token.dataset.unit = id;
      token.dataset.turnKey = turnKey;
      const image = document.createElement("img");
      image.alt = "";
      token.append(image);
    }
    retained.add(turnKey);
    token.classList.toggle("enemy", unit.side === "enemy");
    token.classList.toggle("ally", unit.side !== "enemy");
    const isCurrent = index === 0 && currentId != null && id === String(currentId);
    token.classList.toggle("now", isCurrent);
    token.title = `${isCurrent ? "Now: " : ""}${unit.name || id}`;
    token.setAttribute("aria-label", token.title);
    const image = token.querySelector("img");
    const source = unitIconUrl(id);
    if (image.getAttribute("src") !== source) image.src = source;
    if (image.alt !== (unit.name || id)) image.alt = unit.name || id;
    if (isNew && !reducedMotion) {
      token.style.opacity = "0";
      token.style.transform = "translateY(8px) scale(.88)";
    }
    nextTokens.push(token);
  }

  for (const [key, token] of previous) {
    if (!retained.has(key)) token.remove();
  }
  // Appending existing nodes reorders them without throwing away loaded portraits.
  for (const token of nextTokens) bar.append(token);

  if (reducedMotion || typeof Element.prototype.animate !== "function") {
    for (const token of nextTokens) {
      token.style.opacity = "";
      token.style.transform = "";
    }
    return;
  }

  requestAnimationFrame(() => {
    for (const token of nextTokens) {
      const before = previousRects.get(token);
      const after = token.getBoundingClientRect();
      if (before) {
        const dx = before.left - after.left;
        const dy = before.top - after.top;
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
          token.animate(
            [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0, 0)" }],
            { duration: 340, easing: "cubic-bezier(.22,.8,.25,1)" },
          );
        }
      } else {
        const animation = token.animate(
          [
            { opacity: 0, transform: "translateY(8px) scale(.88)" },
            { opacity: 1, transform: "translateY(0) scale(1)" },
          ],
          { duration: 260, easing: "cubic-bezier(.2,.75,.25,1)" },
        );
        animation.onfinish = () => {
          token.style.opacity = "";
          token.style.transform = "";
        };
      }
    }
  });
}
