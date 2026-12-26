import { statusLabel } from "./statusVisuals.mjs";
// Pure mapping from engine events to queued visual effects, plus the HP/shield
// change each one holds back until its animation lands.
export function toEffect(e) {
  if (e.type === "StatusExpired" && e.actorId && e.statusIds?.length)
    return { target: e.actorId, source: null, type: "status-end", statusIds: e.statusIds,
      label: `${statusLabel(e.statusIds[0])} · expired`, hold: { hp: 0, shield: 0 } };
  if (e.type === "StatusCleansed" && e.targetId && e.statusIds?.length)
    return { target: e.targetId, source: null, type: "status-end", statusIds: e.statusIds,
      label: `${statusLabel(e.statusIds[0])} · removed`, hold: { hp: 0, shield: 0 } };
  if (!e.targetId) return null;
  const base = { target: e.targetId, source: null, amount: 0, absorbed: 0, hold: { hp: 0, shield: 0 } };
  if (e.type === "Healed" && e.healed > 0)
    return { ...base, type: "heal", amount: e.healed, hold: { hp: -e.healed, shield: 0 } };
  if (e.type === "ShieldGained" && e.amount > 0)
    return { ...base, type: "shield", amount: e.amount, hold: { hp: 0, shield: -e.amount } };
  if (e.type === "StatusApplied")
    return { ...base, type: "effect", statusIds: [e.statusId], label: `${statusLabel(e.statusId)}${e.turns != null ? ` · ${e.turns}T` : ""}` };
  if (e.type !== "DamageApplied" || !(e.hpLoss > 0 || e.absorbedAmount > 0)) return null;
  const direct = (e.kind === undefined || e.kind === "direct") && e.sourceId !== e.targetId;
  const amount = e.hpLoss || 0, absorbed = e.absorbedAmount || 0;
  return { ...base, type: "damage", source: direct ? e.sourceId || null : null, amount, absorbed, crit: Boolean(e.crit), hold: { hp: amount, shield: absorbed } };
}
