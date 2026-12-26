export function createEventInspector({ $, esc, eventCategory, eventLabels, unitName }) {
  let lastEventSignature = "", selectedEventSeq = null;
  const resetEventInspector = () => { lastEventSignature = ""; };
function eventSummary(ev) {
  const label =
      eventLabels[ev.type] || ev.type.replace(/([a-z])([A-Z])/g, "$1 $2"),
    who =
      ev.actorId || ev.sourceId || ev.targetId || ev.incomingId || ev.ownerId;
  let summary = [];
  if (ev.skillKey) summary.push(`skill ${ev.skillKey}`);
  if (ev.targetId) summary.push(`target ${ev.targetId}`);
  if (ev.hpLoss !== undefined) summary.push(`${ev.hpLoss} HP loss`);
  if (ev.healed !== undefined) summary.push(`${ev.healed} healed`);
  if (ev.absorbedAmount !== undefined && ev.absorbedAmount > 0)
    summary.push(`${ev.absorbedAmount} shield absorbed`);
  if (ev.statusId) summary.push(`status ${ev.statusId}`);
  if (ev.reason) summary.push(ev.reason);
  if (ev.result) summary.push(ev.result);
  if (ev.strategy) summary.push(`${ev.strategy} targeting`);
  if (Array.isArray(ev.candidates) && ev.candidates.length)
    summary.push(
      ev.candidates
        .slice(0, 3)
        .map((c) => `${unitName(c.id)} ${c.chance}%`)
        .join(" / "),
    );
  return {
    label,
    who,
    summary: summary.join(" · "),
    category: eventCategory[ev.type] || "other",
  };
}
function renderEventInspector(events) {
  const filter = $("event-filter").value,
    filtered = (events || []).filter(
      (ev) =>
        filter === "all" || (eventCategory[ev.type] || "other") === filter,
    );
  const signature = JSON.stringify([
    filter,
    filtered.map((e) => e.seq),
    selectedEventSeq,
  ]);
  if (signature === lastEventSignature) return;
  lastEventSignature = signature;
  $("event-count").textContent = `${filtered.length} EVENTS`;
  if (!filtered.length) {
    $("event-timeline").innerHTML =
      '<div class="inspector-empty">No events in this filter.</div>';
    return;
  }
  if (
    selectedEventSeq === null ||
    !filtered.some((e) => e.seq === selectedEventSeq)
  )
    selectedEventSeq = filtered[filtered.length - 1].seq;
  $("event-timeline").innerHTML = filtered
    .slice()
    .reverse()
    .map((ev) => {
      const sm = eventSummary(ev),
        chosen = selectedEventSeq === ev.seq;
      return `<button class="event-row ${chosen ? "selected" : ""} ${sm.category}" data-event-seq="${ev.seq}" type="button"><span class="event-meta"><span class="event-type">${esc(sm.label)}</span><span class="event-seq">#${ev.seq}${ev.round !== undefined ? ` · R${ev.round}` : ""}</span></span><span class="event-summary">${esc(sm.who || "—")}${sm.summary ? ` · ${esc(sm.summary)}` : ""}</span></button>${chosen ? `<div class="event-detail"><pre>${esc(JSON.stringify(ev, null, 2))}</pre></div>` : ""}`;
    })
    .join("");
  document.querySelectorAll("[data-event-seq]").forEach((node) =>
    node.addEventListener("click", () => {
      selectedEventSeq = Number(node.dataset.eventSeq);
      lastEventSignature = "";
      renderEventInspector(events);
    }),
  );
}
  return { renderEventInspector, resetEventInspector };
}
