export function setWorkspaceTab(tab, persist = true) {
  const valid = ["roster", "batch", "composition", "import"].includes(tab) ? tab : "roster";
  document.querySelectorAll("[data-tab]").forEach((button) => {
    const active = button.dataset.tab === valid;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", String(active));
    button.tabIndex = active ? 0 : -1;
  });
  document.querySelectorAll("[data-panel]").forEach((panel) => {
    const active = panel.dataset.panel === valid;
    panel.hidden = !active;
    panel.classList.toggle("active", active);
  });
  if (persist) {
    try { localStorage.setItem("combatlab-workspace-tab", valid); } catch (_) {}
  }
}

export function initWorkspaceTabs() {
  let saved = "roster";
  try { saved = localStorage.getItem("combatlab-workspace-tab") || saved; } catch (_) {}
  setWorkspaceTab(saved, false);
  document.querySelectorAll("[data-tab]").forEach((button) => {
    button.addEventListener("click", () => setWorkspaceTab(button.dataset.tab));
    button.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const tabs = [...document.querySelectorAll("[data-tab]")];
      const index = tabs.indexOf(button);
      const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
      tabs[next].focus();
      setWorkspaceTab(tabs[next].dataset.tab);
    });
  });
}

export function initArenaFullscreen() {
  const stage = document.getElementById("battle-stage");
  const button = document.getElementById("arena-fullscreen");
  if (!stage || !button) return;
  const sync = () => {
    const active = document.fullscreenElement === stage;
    stage.classList.toggle("is-fullscreen", active);
    button.setAttribute("aria-pressed", String(active));
    button.setAttribute("aria-label", active ? "Exit fullscreen" : "Enter fullscreen");
    button.title = active ? "Exit fullscreen" : "Enter fullscreen";
    button.textContent = active ? "🗕" : "⛶";
  };
  button.addEventListener("click", async () => {
    try {
      if (document.fullscreenElement === stage) await document.exitFullscreen();
      else if (stage.requestFullscreen) await stage.requestFullscreen();
      else stage.classList.toggle("fullscreen-fallback");
    } catch (_) {
      stage.classList.toggle("fullscreen-fallback");
    }
    sync();
  });
  document.addEventListener("fullscreenchange", sync);
}

// Let the arena use whatever viewport height is left under the battle stage.
export function initArenaFit() {
  const stage = document.getElementById("battle-stage");
  const arena = stage?.querySelector(".compact-arena");
  if (!arena) return;
  const fit = () => {
    arena.style.height = "";
    if (!arena.offsetHeight || document.fullscreenElement || stage.classList.contains("fullscreen-fallback")) return;
    const spare = window.innerHeight - ((document.getElementById("battle") || stage).getBoundingClientRect().bottom + window.scrollY) - 12;
    if (spare > 0) arena.style.height = `${arena.offsetHeight + spare}px`;
  };
  window.addEventListener("resize", fit);
  document.addEventListener("fullscreenchange", fit);
  // Also fires when the battle first appears and when the command dock changes size.
  if (window.ResizeObserver) {
    const observer = new ResizeObserver(() => requestAnimationFrame(fit));
    for (const node of stage.children) if (node !== arena) observer.observe(node);
  }
}
