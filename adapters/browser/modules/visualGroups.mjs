import { assetIconList } from "./contentAssets.mjs";
import { roleBadges } from "./roleIcons.mjs";

export function visualGroups(unit, profileId, esc) {
  const groups = [
    ["Roles", unit.roles?.length ? unit.roles : unit.role, "roles"],
    ["Factions", unit.factions?.length ? unit.factions : unit.faction, "factions"],
    ["Masteries", unit.masteries, "masteries"],
  ].map(([label, values, category]) => {
    const names = [...new Set([].concat(values || []).flatMap((value) => String(value).split(/[,/]/))
      .map((value) => value.trim()).filter(Boolean))];
    const icons = category === "roles" ? roleBadges(names, esc, profileId)
      : assetIconList(names, category, profileId, esc);
    return [label, icons];
  }).filter(([, icons]) => icons);
  return groups.length ? `<div class="visual-groups">${groups.map(([label, icons]) =>
    `<section class="visual-group"><h5>${label}</h5>${icons}</section>`
  ).join("")}</div>` : "";
}
