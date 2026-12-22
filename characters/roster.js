const { getCharacterSkillData } = require("./skills.js");

const { registerFactionId } = require("../domain/affinities/factionAffinities.js");

// Playable factions. Each entry is { id, label, factory({ side }) => actor[] }.
// Add one with registerFaction() before createBattle; the deployment selector and
// battle setup read this list at runtime.
const PLAYABLE_FACTIONS = [];

function registerFaction({ id, label, factory } = {}) {
  if (typeof id !== "string" || !id.trim()) throw new TypeError("Faction id must be a non-empty string.");
  if (typeof label !== "string" || !label.trim()) throw new TypeError(`Faction "${id}" needs a label.`);
  if (typeof factory !== "function") throw new TypeError(`Faction "${id}" needs a factory function.`);
  if (PLAYABLE_FACTIONS.some((entry) => entry.id === id)) throw new Error(`Faction "${id}" is already registered.`);
  registerFactionId(id);
  PLAYABLE_FACTIONS.push(Object.freeze({ id, label, factory }));
}

function createPlayableRoster({ side = "ally" } = {}) {
  if (!["ally", "enemy"].includes(side)) {
    throw new TypeError('Roster side must be "ally" or "enemy".');
  }

  const roster = PLAYABLE_FACTIONS.flatMap(({ factory }) => factory({ side }));
  const ids = roster.map((actor) => actor.id);
  if (new Set(ids).size !== ids.length) {
    throw new Error("Playable roster contains duplicate character IDs.");
  }
  return roster;
}

function getFactionLabel(faction) {
  return PLAYABLE_FACTIONS.find((entry) => entry.id === faction)?.label || String(faction || "Independent");
}

function formatRoleLabel(role) {
  return String(role || "unassigned").split(/[-_]/).map((part) => part ? part[0].toUpperCase() + part.slice(1) : part).join(" ");
}

function getCharacterPreview(actor) {
  const data = getCharacterSkillData(actor.skillSet || actor.id);
  return {
    name: actor.name,
    faction: actor.faction,
    factionLabel: getFactionLabel(actor.faction),
    role: (actor.roles?.length ? actor.roles : (actor.role ? [actor.role] : [])).map(formatRoleLabel).join(" / ") || "Unassigned",
    roles: (actor.roles || (actor.role ? [actor.role] : [])).map(formatRoleLabel),
    stats: {
      HP: actor.stats.HP,
      MP: actor.stats.MP,
      ATK: actor.stats.ATK,
      MPow: actor.stats.MPow,
      DEF: actor.stats.DEF,
      RES: actor.stats.RES,
      SPD: actor.stats.SPD,
      Evasion: actor.stats.Evasion ?? actor.stats.EVA ?? 0,
      CritRate: actor.stats.CritRate ?? 0,
    },
    passive: data?.passive ? structuredClone(data.passive) : null,
    skills: (data?.skills || []).map((skill, index) => {
      const formatPreviewText = (value) => String(value || "")
        .replaceAll("{actor}", actor.name)
        .replaceAll("{target}", "the selected target")
        .replaceAll("{damage}", "calculated damage")
        .replaceAll("{healed}", "the healing amount")
        .replaceAll("{shield}", "the shield amount")
        .replaceAll("{hitsLanded}", "multiple")
        .replaceAll("{cleansedCount}", "harmful effects")
        .replaceAll("{bonusText}", "");
      const modes = (skill.modes || []).map((mode) => ({
        id: mode.id,
        label: mode.label || mode.id,
        targeting: mode.targeting || "none",
        description: formatPreviewText(mode.description || mode.message || "No description available."),
      }));
      return {
        category: skill.category || (index === 3 ? "Ultimate" : `Skill ${index + 1}`),
        name: skill.name,
        description: formatPreviewText(skill.description || skill.message || (modes.length ? "Choose one of the available modes:" : "No description available.")),
        ...(modes.length ? { modes } : {}),
        cost: skill.cost,
        cooldown: skill.cooldown,
        tags: [...(skill.tags || [])],
      };
    }),
  };
}

module.exports = {
  PLAYABLE_FACTIONS,
  registerFaction,
  createPlayableRoster,
  getFactionLabel,
  formatRoleLabel,
  getCharacterPreview,
};
