const PROFILE_IDS = new Set(["lotc", "fod"]);
const CATEGORIES = new Set(["factions", "roles", "masteries"]);
const ASSET_ALIASES = {
  factions: {
    lightharbinger: "lightharbingers",
    lightharbingers: "lightharbingers",
    forgesteelconcord: "forgesteel",
    falconcompany: "falcon",
    phantom: "phantom",
    phantoms: "phantom",
    phantomrebellion: "phantom",
    serpent: "serpent",
    serpents: "serpent",
    serpentsyndicate: "serpent",
    gat: "gat",
    abyssalorder: "abyssal",
    bloomforgeorder: "bloomforge",
    formersolaraeniankingdom: "solaraenian",
    tidecallerscovenant: "tidecallers",
    umbrakithdominion: "umbrakith",
  },
  roles: {
    fieldmedic: "field_medic",
  },
  masteries: {},
};

export function contentAssetKey(value, category) {
  if (!CATEGORIES.has(category) || value == null) return "";
  const raw = String(value).trim().replace(/\\/g, "/").split("/").pop().replace(/\.(?:webp|png|jpe?g|avif|svg)$/i, "");
  const compact = raw.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!compact) return "";
  return ASSET_ALIASES[category]?.[compact] || compact;
}

export function contentAssetUrl(profileId, category, value) {
  const profile = PROFILE_IDS.has(String(profileId || "").toLowerCase())
    ? String(profileId).toLowerCase()
    : "";
  const key = contentAssetKey(value, category);
  if (!profile || !key) return "";
  return "/assets/profiles/" + encodeURIComponent(profile) + "/" +
    category + "/" + encodeURIComponent(key) + ".webp";
}

export function assetIconList(values, category, profileId, esc, wrapperClass = "", itemClass = "asset-icon-badge") {
  const entries = [];
  const seen = new Set();
  for (const value of [].concat(values || [])) {
    const key = contentAssetKey(value, category);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const label = String(value).replace(/\\/g, "/").split("/").pop().replace(/\.(?:webp|png|jpe?g|avif|svg)$/i, "");
    entries.push({ key, label });
  }
  if (!entries.length) return "";
  const categoryLabel = category.slice(0, -1);
  const badges = entries.map(({ key, label }) => {
    const url = contentAssetUrl(profileId, category, key);
    const accessible = categoryLabel + " " + label;
    return '<span class="asset-icon-badge ' + esc(itemClass) + '" title="' + esc(accessible) +
      '" aria-label="' + esc(accessible) + '"><img src="' + esc(url) +
      '" alt="" aria-hidden="true" loading="lazy" onerror="this.remove();this.parentNode.classList.add(\'image-missing\')">' +
      '<b aria-hidden="true">' + esc(label.charAt(0).toUpperCase() || "?") + '</b></span>';
  }).join("");
  return '<span class="asset-icon-list ' + esc(wrapperClass) + '" aria-label="' +
    esc(entries.map((entry) => categoryLabel + " " + entry.label).join(", ")) + '">' + badges + "</span>";
}


// Shared character icon used by the arena status rail, initiative bar and Lineup.
export function unitIconUrl(unitId) {
  const id = String(unitId ?? "").trim();
  return id
    ? "/assets/shared/units/icons/" + encodeURIComponent(id) + ".webp"
    : "/assets/shared/characters/portraits/silhouette.webp";
}
