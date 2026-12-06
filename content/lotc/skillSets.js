
"use strict";

const source = require("./characterLotcData.json");
const ROSTER_KEY = "lotc"; // key in the site-facing data file

const D = (target, power, element = "Physical", scalingStat = "ATK", extra = {}) =>
  ({ action: "damage", target, power, element, scalingStat, ...extra });
const S = (target, id, data, extra = {}) => ({ action: "status", target, id, data, ...extra });
const B = (target, id, stat, amount, turns, extra = {}) =>
  ({ action: "buff", target, id, data: { stat, amount, turns, ...extra } });
const SH = (target, percentHP, turns, extra = {}) => ({ action: "shield", target, percentHP, turns, ...extra });
const H = (target, percentHP, extra = {}) => ({ action: "heal", target, percentHP, ...extra });
const C = (target, extra = {}) => ({ action: "cleanse", target, ...extra });
const DOT = (target, id, element, power, turns, scalingStat = "MPow") =>
  ({ action: "dot", target, id, element, power, turns, scalingStat });
const skill = (targeting, steps, tags = ["damaging"]) => ({ targeting, tags, effects: [{ type: "sharedAction", steps }] });

const mechanics = {
  ren: [
    skill("none", [
      D("allEnemies", .85),
      D("allEnemies", .20, "Fire", "MPow", { whenFlag: "bloodheat" }),
    ]),
    skill("enemy", [D("target", 1.50), SH("self", 10, 1)]),
    skill("none", [
      S("self", "broadsoul_stance", { turns: 2, basicCleave: true, physicalDamageBonus: 15 }),
    ], ["stance"]),
    skill("none", [
      B("self", "bloodheat_atk", "ATK", 25, 3),
      S("self", "bloodheat", { turns: 3 }),
      S("self", "bloodheat_stagger_resist", { turns: 3, staggerResistance: 15 }),
      { action: "flag", id: "bloodheat", value: true },
    ], ["form"]),
  ],
  rayza: [
    skill("enemy", [D("target", .45, "Physical", "ATK", { hits: 3, bonusHitFlag: "bloodrage", onCritStatus: { id: "rayza_evasion", data: { stat: "Evasion", amount: 1, turns: 1, stackable: true, maxStacks: 3 } }, consumeRayzaCrit: true })]),
    skill("none", [
      S("self", "silent_step_evasion", { stat: "Evasion", amount: 20, turns: 2 }),
      B("self", "silent_step_speed", "SPD", 20, 2),
      S("self", "silent_step_next", { nextAttackDamagePercent: 25, turns: 2 }),
    ], ["setup"]),
    skill("none", [
      D("allEnemies", .95, "Wind", "ATK"),
      S("allEnemies", "slow", { stat: "SPD", amount: -20, turns: 2, debuff: true }),
    ]),
    skill("none", [
      B("self", "blood_rage_atk", "ATK", 30, 3),
      B("self", "blood_rage_spd", "SPD", 20, 3),
      S("self", "blood_rage", { turns: 3 }),
      { action: "flag", id: "bloodrage", value: true },
    ], ["form"]),
  ],
  molag: [
    skill("none", [
      { action: "damageReduction", target: "self", id: "ironroot_guard", percent: 35, turns: 2, requiresSourceAlive: true },
      { action: "damageReduction", target: "allAllies", id: "ironroot_aura", percent: 10, turns: 2, requiresSourceAlive: true },
    ], ["guard"]),
    skill("enemy", [
      D("targetAndTwo", 1.10, "Earth", "ATK"),
      D("targetAndTwo", .55, "Earth", "ATK", { bonusPercent: 0, whenFlag: "never" }),
      S("target", "stagger", { turns: 1, skipTurn: true, debuff: true }, { chance: 30 }),
    ]),
    skill("ally", [
      SH("self", 12, 2, { basedOnActor: true }),
      SH("oneAlly", 12, 2, { basedOnActor: true }),
      S("self", "forgeguard_reflect", { turns: 2, damageReflectionPercent: 15, reflectOnlyWhileShielded: true }),
    ], ["guard"]),
    skill("none", [
      D("allEnemies", 1.80, "Earth", "ATK"),
      S("allEnemies", "weakened_atk", { stat: "ATK", amount: -10, turns: 2, debuff: true }),
      B("allAllies", "mountain_defense", "DEF", 10, 2),
    ]),
  ],
  feya: [
    skill("none", [
      D("allEnemies", .90, "Fire", "MPow"),
      DOT("allEnemies", "burn", "Fire", .18, 2),
    ]),
    skill("enemy", [
      D("target", 1.30, "Fire", "MPow"),
      S("self", "spirit_rush_evasion", { stat: "Evasion", amount: 15, turns: 1 }),
    ]),
    skill("enemy", [
      D("target", 1.65, "Radiant-Fire", "MPow"),
      S("target", "radiant_res_shred", { stat: "RES", amount: -15, turns: 2, debuff: true }),
    ]),
    skill("none", [
      B("self", "vulpine_mpow", "MPow", 25, 3),
      B("self", "vulpine_spd", "SPD", 15, 3),
      S("self", "vulpine_ascended", { turns: 3 }),
      { action: "flag", id: "feyaAscended", value: true },
    ], ["form"]),
  ],
  hexxana: [
    {
      targeting: "mode",
      tags: ["utility"],
      modes: [
        { id: "blade", label: "Blade", targeting: "enemy", description: "Deal Dark damage to one enemy.", effects: [{ type: "sharedAction", steps: [D("target", 1.20, "Dark", "MPow")] }] },
        { id: "cloak", label: "Cloak", targeting: "none", description: "Gain Evasion for 1 turn.", effects: [{ type: "sharedAction", steps: [S("self", "darkcraft_cloak", { stat: "Evasion", amount: 25, turns: 1 })] }] },
        { id: "illusion", label: "Illusion", targeting: "enemy", description: "Lower one enemy's accuracy for 2 turns.", effects: [{ type: "sharedAction", steps: [S("target", "illusion_blind", { accuracyPenalty: 20, turns: 2, debuff: true })] }] },
      ],
    },
    skill("none", [
      D("allEnemies", 1.00, "Dark", "MPow"),
      S("allEnemies", "slow", { stat: "SPD", amount: -20, turns: 1, debuff: true }),
      C("self"),
    ]),
    skill("enemy", [
      D("target", 1.75, "Dark", "MPow"),
      { action: "healFromDamage", percent: 20 },
    ]),
    skill("none", [
      B("self", "oblivion_mpow", "MPow", 25, 3),
      B("self", "oblivion_spd", "SPD", 15, 3),
      S("self", "oblivion_form", { turns: 3 }),
      { action: "flag", id: "oblivionForm", value: true },
    ], ["form"]),
  ],
  evany: [
    skill("enemy", [
      D("target", 1.15, "Dark", "MPow"),
      S("target", "silence", { turns: 1, debuff: true }),
    ]),
    skill("none", [
      D("allEnemies", .80, "Dark", "MPow"),
      S("allEnemies", "bind", { turns: 1, skipTurn: true, debuff: true }),
      C("self"),
    ]),
    skill("none", [
      D("allEnemies", .95, "Dark", "MPow"),
      DOT("allEnemies", "decay", "Dark", .12, 2),
      { action: "buffByStatusCount", target: "self", id: "hollow_bloom_speed", statusId: "decay", stat: "SPD", perTargetAmount: 5, maxAmount: 15, turns: 2 },
    ]),
    skill("none", [
      D("allEnemies", 1.90, "Dark", "MPow", { bonusPerDebuffedEnemy: 10, maxBonusPercent: 30 }),
    ]),
  ],
  zion: [
    skill("enemy", [
      D("target", 1.40, "Dark", "ATK", { bonusPercent: 20, bonusWhenTargetStatus: "debuffed" }),
    ]),
    skill("enemy", [
      D("target", 1.05, "Dark", "MPow"),
      { action: "healFromDamage", percent: 15 },
      S("target", "weakened_atk", { stat: "ATK", amount: -10, turns: 1, debuff: true }),
    ]),
    skill("none", [
      SH("self", 15, 2),
      S("self", "zion_eclipse_guard", { turns: 2 }),
    ], ["guard"]),
    skill("none", [
      D("allEnemies", 1.75, "Dark", "MPow", { bonusPercent: 25, bonusWhenTargetStatus: "zion_shadow_mark" }),
    ]),
  ],
  lunara: [
    skill("none", [
      D("allEnemies", .85, "Dark", "MPow", { bonusPercent: 20, bonusWhenTargetStatus: "lunara_cursed", consumeTargetStatus: "lunara_cursed" }),
      S("allEnemies", "root", { turns: 1, skipTurn: true, debuff: true }),
      DOT("allEnemies", "bleeding", "Dark", .10, 2),
    ], ["damaging", "blood"]),
    skill("enemy", [
      D("target", 1.50, "Dark", "MPow"),
      S("target", "lunara_cursed", { turns: 2, debuff: true }),
    ], ["damaging", "blood"]),
    skill("none", [
      D("allEnemies", .90, "Dark", "MPow", { bonusPercent: 20, bonusWhenTargetStatus: "lunara_cursed", consumeTargetStatus: "lunara_cursed" }),
      { action: "healFromDamage", percent: 15 },
      S("allEnemies", "lunara_mark", { turns: 2, debuff: true }),
      B("self", "scarlet_blood_skill_power", "MPow", 20, 3),
      S("self", "scarlet_phantom_form", { turns: 3 }),
    ], ["damaging", "blood", "form"]),
    skill("none", [
      D("allEnemies", 2.00, "Dark", "MPow", {
        bonusPercent: 25, bonusWhenTargetStatus: "lunara_mark",
        consumeTargetStatus: "lunara_cursed",
      }),
      { action: "healFromDamage", percent: 20 },
    ], ["damaging", "blood"]),
  ],
  blessica: [
    skill("ally", [
      SH("oneAlly", 18, 2, { stat: "MPow", multiplier: .18, breakDamageStat: "MPow", breakDamageMultiplier: .40, breakDamageType: "Radiant" }),
      S("oneAlly", "celestial_aegis_reflect", { turns: 2, reflectOnlyWhileShielded: true }),
    ], ["guard"]),
    skill("enemy", [
      D("target", 1.50, "Radiant", "MPow", { bonusPercent: 20, bonusWhenTargetStatus: "corruption" }),
    ]),
    skill("none", [
      { action: "damageReduction", target: "allAllies", id: "dawnbreaker_ward", percent: 15, turns: 2 },
      { action: "hot", target: "allAllies", id: "dawnbreaker_regen", percent: 5, turns: 2 },
    ], ["support"]),
    skill("none", [
      H("allAllies", 25),
      C("allAllies", { all: false, count: 1 }),
      SH("allAllies", 10, 2, { onlyBelowHpPercent: 25 }),
    ], ["support"]),
  ],
  liliana: [
    skill("ally", [
      SH("oneAlly", 18, 2, { stat: "MPow", multiplier: .18 }),
      { action: "damageReduction", target: "oneAlly", id: "frostguard_reduction", percent: 15, turns: 2 },
      S("oneAlly", "frostguard_halo", { turns: 2 }),
    ], ["guard"]),
    skill("none", [
      D("allEnemies", 1.30, "Radiant", "MPow"),
      S("allEnemies", "blind", { accuracyPenalty: 20, turns: 1, debuff: true }),
    ]),
    skill("none", [
      H("allAllies", 22),
      C("allAllies", { count: 1 }),
      SH("allAllies", 12, 2, { onlyBelowHpPercent: 30 }),
    ], ["support"]),
    skill("none", [
      D("allEnemies", 1.80, "Radiant", "MPow"),
      C("allEnemies", { all: true }),
      H("allAllies", 30),
      { action: "damageReduction", target: "allAllies", id: "worldcleansing_ward", percent: 15, turns: 2 },
    ], ["damaging", "support"]),
  ],
  zenyxia: [
    skill("enemy", [
      D("target", 1.20, "Fire", "MPow", { dynamicElementFlag: "elementalAttunement", weaknessBonusPercent: 15 }),
    ]),
    skill("enemy", [
      D("target", 1.50, "Fire", "MPow", { dynamicElementFlag: "elementalAttunement", weaknessBonusPercent: 15 }),
      D("adjacentEnemies", .70, "Water", "MPow"),
      S("targetAndTwo", "elemental_convergence_slow", { stat: "SPD", amount: -10, turns: 1, debuff: true }),
    ]),
    skill("none", [
      { action: "special", id: "cycleElement" },
      B("self", "arcane_transmutation_mpow", "MPow", 20, 2),
      { action: "flag", id: "nextElementPenetration", value: true },
    ], ["setup"]),
    skill("none", [
      D("allEnemies", .37, "Fire", "MPow", { weaknessBonusPercent: 15 }),
      D("allEnemies", .37, "Water", "MPow", { weaknessBonusPercent: 15 }),
      D("allEnemies", .37, "Air", "MPow", { weaknessBonusPercent: 15 }),
      D("allEnemies", .37, "Earth", "MPow", { weaknessBonusPercent: 15 }),
      D("allEnemies", .37, "Lightning", "MPow", { weaknessBonusPercent: 15 }),
      D("allEnemies", .37, "Radiant", "MPow", { weaknessBonusPercent: 15 }),
    ]),
  ],
  arzhelune: [
    skill("enemy", [
      D("target", 1.25, "Nature", "ATK", { focusCritFlag: "focus", focusCritBonus: 20, consumeFocus: true }),
    ]),
    skill("none", [
      D("allEnemies", 1.10, "Physical", "ATK", { bonusPercent: 15, bonusWhenTargetStatus: "arzhelune_mark" }),
      S("allEnemies", "piercing_volley_armor", { stat: "DEF", amount: -10, turns: 2, debuff: true }),
    ]),
    skill("enemy", [
      S("target", "arzhelune_mark", { accuracyPenalty: 20, turns: 2, debuff: true }),
    ], ["setup"]),
    skill("enemy", [
      D("target", 1.20, "Nature", "ATK", { bonusPercent: 15, bonusWhenTargetStatus: "arzhelune_mark" }),
      S("target", "root", { turns: 1, skipTurn: true, debuff: true }),
    ]),
  ],
  floribeth: [
    skill("none", [
      SH("allAllies", 10, 2),
      S("allAllies", "thornwall_reflect", {
        turns: 2, meleeRetaliationMultiplier: .35, meleeRetaliationElement: "Nature",
        meleeRetaliationStat: "MPow",
      }),
    ], ["guard"]),
    skill("none", [{ action: "summonTreant", turns: 2, power: .65 }], ["summon"]),
    skill("none", [
      { action: "hot", target: "allAllies", id: "sanctuary_bloom_hot", percent: 7, turns: 2 },
      B("allAllies", "sanctuary_resistance", "RES", 10, 2),
    ], ["support"]),
    skill("none", [
      H("allAllies", 20),
      { action: "hot", target: "allAllies", id: "blooming_regeneration", percent: 8, turns: 2 },
      S("self", "blooming_heal_bonus", { turns: 2, healingDealtPercent: 25 }),
    ], ["support"]),
  ],
  shelain: [
    skill("enemy", [
      D("target", 1.25, "Water", "ATK"),
      B("self", "tidal_dash_def", "DEF", 10, 1),
    ], ["damaging", "water"]),
    skill("enemy", [
      D("targetAndTwo", 1.20, "Water", "ATK"),
      S("targetAndTwo", "deep_pierce_def", { stat: "DEF", amount: -15, turns: 2, debuff: true }),
    ], ["damaging", "water"]),
    skill("enemy", [
      D("target", 1.10, "Lightning", "MPow", { bonusWhenTideStacks: 2, bonusPercent: 15 }),
      D("adjacentEnemies", .65, "Lightning", "MPow", { bonusWhenTideStacks: 2, bonusPercent: 15 }),
      S("targetAndTwo", "shock", { turns: 1, skipTurn: true, debuff: true }, { whenTideStacks: 2 }),
    ], ["damaging", "lightning"]),
    skill("none", [
      D("allEnemies", 1.50, "Water", "MPow", { bonusPercent: 20, bonusWhenTargetStatus: "shock" }),
      S("allEnemies", "slow", { stat: "SPD", amount: -20, turns: 2, debuff: true }),
    ], ["damaging", "water"]),
  ],
};

function toPassive(id, sourcePassive) {
  const events = {};
  const add = (event, action, extra = {}) => {
    (events[event] ||= []).push({ handler: "sharedPassive", action, ...extra });
  };
  switch (id) {
    case "ren":
      add("damageTaken", "belowHpShield", { flag: "renResilience", threshold: 50, shieldPercent: 0, buffStat: "DEF", buffPercent: 15, turns: 2 });
      add("unitDefeated", "bloodheatKillHeal");
      add("turnStart", "syncFormFlag", { flag: "bloodheat", statusId: "bloodheat" });
      break;
    case "rayza":
      add("turnStart", "rayzaTempo");
      add("turnStart", "syncFormFlag", { flag: "bloodrage", statusId: "blood_rage" });
      break;
    case "molag":
      add("damageTaken", "belowHpShield", { flag: "molagFortitude", threshold: 40, shieldPercent: 18, turns: 1 });
      break;
    case "feya":
      add("turnStart", "syncFormFlag", { flag: "feyaAscended", statusId: "vulpine_ascended" });
      add("skillUsed", "restoreMpOnBurn");
      add("turnStart", "tickFeyaBurn");
      add("damageTaken", "belowHpShield", { flag: "feyaShield", threshold: 50, shieldPercent: 8, turns: 1 });
      break;
    case "hexxana":
      add("turnStart", "syncFormFlag", { flag: "oblivionForm", statusId: "oblivion_form" });
      add("battleStart", "startVeil");
      add("turnStart", "rechargeVeil");
      add("skillUsed", "consumeVeilAfterSkill");
      break;
    case "evany":
      add("skillUsed", "mischiefOnDebuff");
      break;
    case "zion":
      add("skillUsed", "reduceDamageOnDebuff");
      add("damageTaken", "markAttackerOnShield", { turns: 2, defPercent: 10 });
      break;
    case "lunara":
      add("skillUsed", "bloodSkillCost");
      break;
    case "blessica":
      add("turnEnd", "healLowest", { percent: 4, lowPercent: 8, threshold: 35 });
      break;
    case "liliana":
      add("turnEnd", "healLowest", { percent: 4, cleanse: true });
      add("turnEnd", "lilianaRadiantAura");
      break;
    case "zenyxia":
      add("battleStart", "zenyxiaAttune");
      break;
    case "arzhelune":
      add("turnEnd", "focusIfNoDamage");
      add("skillUsed", "arzuFocusConsume");
      break;
    case "floribeth":
      add("roundStart", "roundShieldLowest", { percent: 4, turns: 1 });
      break;
    case "shelain":
      add("skillUsed", "shelainTide");
      break;
  }
  const passive = { name: sourcePassive.title, description: sourcePassive.description, events };
  if (id === "arzhelune") {
    passive.conditionalDamageMods = [
      { damageType: "Physical", targetStatus: "arzhelune_mark", percent: 15 },
      { damageType: "Nature", targetStatus: "arzhelune_mark", percent: 15 },
    ];
  }
  return passive;
}

function buildLotcSkillSets() {
  return Object.entries(source.charactersInfo).map(([id, character]) => {
    const skills = mechanics[id];
    if (!skills || skills.length !== 4) throw new Error(`Missing four active-skill mechanics for ${id}`);
    return {
      id,
      character,
      definition: {
        characterId: id,
        passive: toPassive(id, character.passiveSkill),
        skills: skills.map((mechanic, index) => {
          const sourceSkill = [character.skill1, character.skill2, character.skill3, character.ultimate][index];
          return {
            key: ["skill1", "skill2", "skill3", "ultimate"][index],
            name: sourceSkill.title.replace(/^(Skill \d+: |Skill : |Ultimate: )/, ""),
            description: sourceSkill.description,
            category: index === 3 ? "Ultimate" : `Skill ${index + 1}`,
            cost: sourceSkill.mpCost,
            cooldown: sourceSkill.cooldown,
            targeting: mechanic.targeting,
            tags: mechanic.tags || [],
            message: "Technique executed.",
            ...(mechanic.modes ? { modes: mechanic.modes.map((mode) => ({ ...mode, message: mode.message || "Mode executed." })) } : {}),
            ...(mechanic.effects ? { effects: mechanic.effects } : []),
          };
        }),
      },
    };
  });
}

module.exports = { source, ROSTER_KEY, buildLotcSkillSets };
