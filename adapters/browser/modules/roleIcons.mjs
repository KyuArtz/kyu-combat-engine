import { assetIconList } from "./contentAssets.mjs";

export function roleBadges(roles, esc, profileId = "lotc") {
  const names = [].concat(roles || [])
    .flatMap((role) => String(role).split(/[,/]/))
    .map((role) => role.trim())
    .filter(Boolean);
  if (!names.length) return "";
  return assetIconList(names, "roles", profileId, esc, "unit-role role-badges", "role-badge");
}
