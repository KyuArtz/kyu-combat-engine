import { contentAssetKey } from "./contentAssets.mjs";

const colors = {
  dracona: ["#553c42", "#d47d64"],
  abyssal: ["#433c62", "#a68ed7"],
  bloomforge: ["#354f48", "#8ac29b"],
  forgesteel: ["#555047", "#c2a36b"],
  lightharbingers: ["#51483a", "#e2c47c"],
  magellion: ["#354b57", "#83cbd8"],
  solaraenian: ["#514547", "#e0ad89"],
  tidecallers: ["#304859", "#76b9e5"],
  umbrakith: ["#40384e", "#b095d0"],
  falcon: ["#354b60", "#83b9e2"],
  phantom: ["#433b59", "#ae98df"],
  serpent: ["#354e45", "#83c6a2"],
  gat: ["#514438", "#dfac79"],
  neutral: ["#4b4d5b", "#a8a9bd"],
};
const defaultColors = ["#4c4654", "#c2a2b8"];

export function colorFor(faction) {
  const primary = String(faction || "").split(/[;,]/)[0].trim();
  return colors[contentAssetKey(primary, "factions")] || defaultColors;
}
