"use strict";

function formatRoleLabel(role) {
  return String(role || "unassigned")
    .split(/[-_]/)
    .map((part) => part ? part[0].toUpperCase() + part.slice(1) : part)
    .join(" ");
}

function formatPreviewText(value, actorName) {
  return String(value || "")
    .replaceAll("{actor}", actorName)
    .replaceAll("{target}", "the selected target")
    .replaceAll("{damage}", "calculated damage")
    .replaceAll("{healed}", "the healing amount")
    .replaceAll("{shield}", "the shield amount")
    .replaceAll("{hitsLanded}", "multiple")
    .replaceAll("{cleansedCount}", "harmful effects")
    .replaceAll("{bonusText}", "");
}

function createCharacterPreview(actor, skillData, factionLabel = String(actor?.faction || "Independent")) {
  if (!actor || typeof actor !== "object") {
    throw new TypeError("Character preview requires an actor object.");
  }
  const data = skillData && typeof skillData === "object" ? skillData : {};
  const roles = (actor.roles?.length ? actor.roles : (actor.role ? [actor.role] : []))
    .map(formatRoleLabel);
  const stats = actor.stats || {};
  const skills = Array.isArray(data.skills) ? data.skills : [];

  return {
    name: actor.name,
    faction: actor.faction,
    factionLabel,
    role: roles.join(" / ") || "Unassigned",
    roles,
    stats: {
      HP: stats.HP,
      MP: stats.MP,
      ATK: stats.ATK,
      MPow: stats.MPow,
      DEF: stats.DEF,
      RES: stats.RES,
      SPD: stats.SPD,
      Evasion: stats.Evasion ?? stats.EVA ?? 0,
      CritRate: stats.CritRate ?? 0,
    },
    passive: data.passive ? structuredClone(data.passive) : null,
    skills: skills.map((skill, index) => {
      const modes = (skill.modes || []).map((mode) => ({
        id: mode.id,
        label: mode.label || mode.id,
        targeting: mode.targeting || "none",
        description: formatPreviewText(mode.description || mode.message || "No description available.", actor.name),
      }));
      return {
        category: skill.category || (index === 3 ? "Ultimate" : `Skill ${index + 1}`),
        name: skill.name,
        description: formatPreviewText(
          skill.description || skill.message || (modes.length ? "Choose one of the available modes:" : "No description available."),
          actor.name,
        ),
        ...(modes.length ? { modes } : {}),
        cost: skill.cost,
        cooldown: skill.cooldown,
        tags: [...(skill.tags || [])],
      };
    }),
  };
}

module.exports = { createCharacterPreview, formatRoleLabel };
