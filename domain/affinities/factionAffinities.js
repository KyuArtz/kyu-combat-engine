// Live list of known faction ids. Add one with registerFactionId (characters/roster.js
// does this for you when you register a playable faction).
const FACTIONS = [];
const FACTION_SET = new Set(FACTIONS);

function registerFactionId(id) {
  if (typeof id !== "string" || !id.trim()) throw new TypeError("Faction id must be a non-empty string.");
  if (FACTION_SET.has(id)) return false;
  FACTIONS.push(id);
  FACTION_SET.add(id);
  return true;
}


function cloneEntries(entries) {
  return entries.map((entry) => ({
    ...entry,
    ...(entry.damageTypes ? { damageTypes: [...entry.damageTypes] } : {}),
    ...(entry.effectTags ? { effectTags: [...entry.effectTags] } : {}),
  }));
}


function validateTagList(value, field) {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.some((tag) => typeof tag !== "string" || tag.trim() === "")) {
    throw new TypeError(`${field} must be an array of non-empty strings.`);
  }
  return [...new Set(value)];
}


function validateResistanceEntries(value, field, valueKey, filterKey) {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) throw new TypeError(`${field} must be an array.`);
  return value.map((entry, index) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw new TypeError(`${field}[${index}] must be an object.`);
    }
    const percent = entry[valueKey];
    if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
      throw new RangeError(`${field}[${index}].${valueKey} must be between 0 and 100.`);
    }
    const filter = validateTagList(entry[filterKey], `${field}[${index}].${filterKey}`);
    return { [valueKey]: percent, ...(filter !== undefined ? { [filterKey]: filter } : {}) };
  });
}


function validateAffinityProfile(profile, field = "affinityProfile") {
  if (profile === undefined) return {};
  if (!profile || typeof profile !== "object" || Array.isArray(profile)) {
    throw new TypeError(`${field} must be an object.`);
  }
  const result = {};
  const damageResistance = validateResistanceEntries(profile.damageResistance, `${field}.damageResistance`, "resistancePercent", "damageTypes");
  const effectResistance = validateResistanceEntries(profile.effectResistance, `${field}.effectResistance`, "effectResistancePercent", "effectTags");
  if (damageResistance !== undefined) result.damageResistance = damageResistance;
  if (effectResistance !== undefined) result.effectResistance = effectResistance;
  for (const key of ["controlResistancePercent"]) {
    if (profile[key] !== undefined) {
      if (!Number.isFinite(profile[key]) || profile[key] < 0 || profile[key] > 100) {
        throw new RangeError(`${field}.${key} must be between 0 and 100.`);
      }
      result[key] = profile[key];
    }
  }
  if (profile.controlDurationReduction !== undefined) {
    if (!Number.isInteger(profile.controlDurationReduction) || profile.controlDurationReduction < 0) {
      throw new RangeError(`${field}.controlDurationReduction must be a non-negative integer.`);
    }
    result.controlDurationReduction = profile.controlDurationReduction;
  }
  return result;
}


function validateFactionAffinityConfig(config) {
  if (!config || typeof config !== "object" || Array.isArray(config)) {
    throw new TypeError("Faction affinity config must be an object.");
  }
  const result = {};
  for (const [faction, profile] of Object.entries(config)) {
    if (!FACTION_SET.has(faction)) throw new TypeError(`Unknown faction affinity key: ${faction}.`);
    result[faction] = validateAffinityProfile(profile, `factions.${faction}`);
  }
  return result;
}


function validateActorAffinityOverrides(overrides) {
  return validateAffinityProfile(overrides, "actor.affinityOverrides");
}

function selectorKey(entry, filterKey) {
  const filter = entry[filterKey];
  if (filter === undefined || filter.length === 0) return "*";
  return JSON.stringify([...new Set(filter)].sort());
}

function mergeResistanceEntries(baseline = [], overrides = [], filterKey) {
  const result = cloneEntries(baseline);
  for (const override of overrides) {
    const key = selectorKey(override, filterKey);
    const index = result.findIndex((entry) => selectorKey(entry, filterKey) === key);
    const cloned = cloneEntries([override])[0];
    if (index === -1) result.push(cloned);
    else result[index] = cloned;
  }
  return result;
}


/** Purely resolves faction defaults and actor overrides; does not apply combat effects. */
function resolveAffinityProfile(faction, factionConfig = {}, actorOverrides = {}) {
  if (faction !== undefined && faction !== null && !FACTION_SET.has(faction)) {
    throw new TypeError(`Unknown faction: ${faction}.`);
  }
  const config = validateFactionAffinityConfig(factionConfig || {});
  const baseline = validateAffinityProfile(config[faction] || {}, `factions.${faction || "unknown"}`);
  const overrides = validateActorAffinityOverrides(actorOverrides || {});
  const resolved = { ...baseline, ...overrides };
  if (baseline.damageResistance !== undefined || overrides.damageResistance !== undefined) {
    resolved.damageResistance = mergeResistanceEntries(
      baseline.damageResistance,
      overrides.damageResistance,
      "damageTypes",
    );
  }
  if (baseline.effectResistance !== undefined || overrides.effectResistance !== undefined) {
    resolved.effectResistance = mergeResistanceEntries(
      baseline.effectResistance,
      overrides.effectResistance,
      "effectTags",
    );
  }
  return resolved;
}


module.exports = {
  FACTIONS,
  registerFactionId,
  validateAffinityProfile,
  validateFactionAffinityConfig,
  validateActorAffinityOverrides,
  resolveAffinityProfile,
};
