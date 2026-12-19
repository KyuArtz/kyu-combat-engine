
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
const DOT = (target, id, element, power, turns, scalingStat = "MPow", extra = {}) =>
  ({ action: "dot", target, id, element, power, turns, scalingStat, ...extra });
const skill = (targeting, steps, tags = ["damaging"], overrides = {}) =>
  ({ targeting, tags, ...overrides, effects: [{ type: "sharedAction", steps }] });

const mechanics = {
  ren: [
    skill("none", [
      D("allEnemies", .80, "Physical", "ATK", { bonusHitsWhenStatus: "bloodheat_ascension", bonusHits: 2 }),
      S("allEnemies", "burn", { turns: 2, debuff: true }, { whenFlag: "dragonbloodState" }),
    ]),
    skill("enemy", [
      D("target", 1.40),
      SH("self", 10, 1, { basedOnActor: true }),
      SH("self", 10, 1, { basedOnActor: true, whenTargetStatus: "burn" }),
    ]),
    skill("none", [
      S("self", "broadsoul_stance", { turns: 2, basicCleave: true, physicalDefensePenetration: 15 }),
    ], ["stance"]),
    skill("none", [
      B("self", "bloodheat_atk", "ATK", 30, 3),
      S("self", "bloodheat_ascension", { turns: 3, staggerResistance: 15 }),
      { action: "flag", id: "bloodheatAscension", value: true },
    ], ["form"]),
  ],
  rayza: [
    skill("enemy", [D("target", .35, "Physical", "ATK", {
      hits: 3, critRateOverride: 25, bonusWhenAnyTargetStatus: ["stun", "root"], bonusPower: .10,
      bonusHitsWhenStatus: "blood_rage", bonusHits: 1, critDamageBonusFromFlag: "rayzaCritDamageBonus",
    })]),
    skill("none", [
      S("self", "silent_step_evasion", { stat: "Evasion", amount: 20, turns: 1 }),
      D("lowestHpEnemy", 1.20, "Physical", "ATK"),
      { action: "cooldown", skillKey: "skill2", turns: 1, whenTargetDefeated: true },
    ], ["damaging", "setup"]),
    skill("none", [
      D("allEnemies", .90, "Wind", "ATK"),
      S("allEnemies", "slow", { stat: "SPD", amount: -10, turns: 1, debuff: true }),
      S("allEnemies", "blood_rage_weakened", { stat: "ATK", amount: -15, turns: 2, debuff: true }, { whenActorStatus: "blood_rage" }),
      { action: "stacks", id: "rayzaZephyr", amount: 1, max: 2, perHitTargets: true },
    ]),
    skill("none", [
      B("self", "blood_rage_crit", "CritRate", 40, 3),
      B("self", "blood_rage_spd", "SPD", 20, 3),
      S("self", "blood_rage", { turns: 3 }),
    ], ["form"]),
  ],
  molag: [
    skill("none", [
      S("self", "ironroot_stance", { turns: 2, taunt: true, damageReductionPercent: 15, damageReflectionPercent: 10, reflectionElement: "Earth" }),
    ], ["guard"]),
    skill("enemy", [
      D("target", 1.10, "Earth", "ATK", { bonusPerStackFlag: "forgeHeat", perStackPercent: 15, maxBonusPercent: 75, consumeStacksFlag: "forgeHeat" }),
      D("adjacentEnemies", .55, "Earth", "ATK"),
      S("targetAndTwo", "stagger", { turns: 1, skipTurn: true, debuff: true }, { chance: 30 }),
    ]),
    skill("ally", [
      SH("self", 15, 2, { basedOnActor: true, status: { id: "forgeguard_reflect", data: { turns: 2, damageReflectionPercent: 20, reflectionElement: "Earth", reflectOnlyWhileShielded: true } } }),
      SH("oneAlly", 15, 2, { basedOnActor: true, status: { id: "forgeguard_reflect", data: { turns: 2, damageReflectionPercent: 20, reflectionElement: "Earth", reflectOnlyWhileShielded: true } } }),
      B("self", "forgeguard_def", "DEF", 10, 2),
    ], ["guard"]),
    skill("none", [
      D("allEnemies", 1.80, "Earth", "ATK"),
      S("allEnemies", "stagger", { turns: 1, skipTurn: true, debuff: true }),
      { action: "stacks", id: "forgeHeat", amount: 3, max: 5 },
      S("self", "ironroot_stance", { turns: 2, taunt: true, damageReductionPercent: 15, damageReflectionPercent: 25, reflectionElement: "Earth" }),
    ]),
  ],
  feya: [
    skill("enemy", [
      D("target", .90, "Fire", "MPow", {
        status: { id: "burn", data: { turns: 2, debuff: true }, whenFlag: "feyaHasEmber" },
      }),
    ]),
    skill("none", [
      D("allEnemies", .70, "Fire", "MPow"),
      S("self", "spirit_rush_evasion", { stat: "Evasion", amount: 15, turns: 1 }),
    ], ["damaging"], {
      costOverrides: [{ when: { flag: "feyaAscended", equals: true }, currentMpPercent: 50 }],
      cooldownOverrides: [{ when: { flag: "feyaAscended", equals: true }, turns: 0, ignoreCurrentCooldown: true }],
    }),
    skill("enemy", [
      D("target", 1.60, "Fire", "MPow"),
      D("target", .20, "Fire", "MPow", { bonusWhenTargetStatus: "burn" }),
    ]),
    skill("none", [
      B("self", "vulpine_mpow", "MPow", 30, 3),
      B("self", "vulpine_spd", "SPD", 15, 3),
      S("self", "vulpine_ascended", { turns: 3 }),
      { action: "flag", id: "feyaAscended", value: true },
    ], ["form"]),
  ],
  hexxana: [
    skill("none", [D("allEnemies", 1.00, "Dark", "MPow", { bonusHitsWhenStatus: "oblivion_form", bonusHits: 1 })]),
    skill("none", [
      D("allEnemies", .85, "Dark", "MPow"),
      S("allEnemies", "umbral_slow", { stat: "SPD", amount: -20, turns: 2, debuff: true }),
      { action: "damageReduction", target: "self", id: "umbral_absorption", percent: 10, turns: 2 },
    ]),
    skill("enemy", [
      D("target", 1.40, "Dark", "MPow", { hits: 3 }),
      { action: "healFromDamage", percent: 15 },
    ]),
    skill("none", [
      B("self", "oblivion_mpow", "MPow", 25, 3),
      B("self", "oblivion_spd", "SPD", 10, 4),
      S("self", "oblivion_form", { turns: 4 }),
      { action: "flag", id: "oblivionForm", value: true },
    ], ["form"]),
  ],
  evany: [
    skill("enemy", [
      D("target", 1.10, "Dark", "MPow", {
        status: { id: "silence", data: { turns: 1, debuff: true } },
      }),
    ]),
    skill("none", [
      D("allEnemies", .80, "Dark", "MPow"),
      S("allEnemies", "bind", { turns: 1, skipTurn: true, debuff: true }),
      C("self", { controlOnly: true }),
    ]),
    skill("none", [
      D("allEnemies", 1.00, "Dark", "MPow"),
      DOT("allEnemies", "decay", "Dark", .05, 2, "MPow", { maxHpPercent: .05 }),
      { action: "buffByStatusCount", target: "self", id: "hollow_bloom_speed", statusId: "decay", stat: "SPD", perTargetAmount: 10, maxAmount: 100, turns: 2 },
    ]),
    skill("none", [
      D("allEnemies", 1.80, "Dark", "MPow", {
        consumeStacksFlag: "mischiefStacks", perStackPercent: 10, maxBonusPercent: 50,
      }),
      S("allEnemies", "uncaged_mischief", {
        turns: 2, skillFailChance: 30, selfDamagePercent: 10, debuff: true,
      }),
    ]),
  ],
  zion: [
    skill("enemy", [
      D("target", 1.40, "Dark", "ATK", { bonusPercent: 30, bonusWhenTargetMarked: true }),
      S("target", "weakened_def", { stat: "DEF", amount: -15, turns: 2, debuff: true }, { whenEachTargetMarked: true }),
    ]),
    skill("enemy", [
      D("allEnemies", .90, "Dark", "MPow"),
      S("allEnemies", "zion_mark", { turns: 2, damageTakenPercent: 10, debuff: true, mark: true }),
    ]),
    skill("none", [
      SH("self", 12, 2, { basedOnActor: true }),
      S("self", "zion_eclipse_guard", { turns: 2, slowAttackerPercent: 10 }),
    ], ["guard"]),
    skill("none", [
      D("allEnemies", 1.60, "Dark", "MPow"),
      S("allEnemies", "zion_mark", { turns: 2, damageTakenPercent: 10, debuff: true, mark: true }),
      S("self", "zion_throne", { turns: 3 }),
    ]),
  ],
  lunara: [
    skill("none", [
      D("allEnemies", .90, "Dark", "MPow"),
      DOT("allEnemies", "bleeding", "Dark", .10, 2),
    ], ["damaging", "blood"]),
    skill("enemy", [
      D("target", 1.40, "Dark", "MPow"),
      S("target", "weakened_def", { stat: "DEF", amount: -15, turns: 2, debuff: true }, { whenTargetStatus: "bleeding" }),
    ], ["damaging", "blood"]),
    skill("none", [
      { action: "damageReduction", target: "allAllies", id: "crimson_ward", percent: 10, turns: 2 },
      { action: "hot", target: "allAllies", id: "crimson_ward_regen", percent: 10, data: { turns: 2 } },
      H("self", 10),
    ], ["support", "light"]),
    skill("none", [
      D("allEnemies", 2.00, "Dark", "MPow"),
      S("allEnemies", "lunara_mark", { turns: 2, debuff: true, mark: true }),
      S("self", "lunara_hollow_state", { turns: 3, stat: "CritRate", amount: 20, noExternalHealing: true, bloodSkillHpCostPercent: 0 }),
    ], ["damaging", "blood", "form"]),
  ],
  blessica: [
    skill("ally", [
      SH("oneAlly", 15, 2, {
        basedOnActor: true, breakDamageStat: "MPow", breakDamageMultiplier: .60,
        breakDamageType: "Radiant", breakStatus: { id: "celestial_aegis_blind", data: { turns: 1, accuracyPenalty: 50, debuff: true } },
      }),
    ], ["guard"]),
    skill("enemy", [
      D("target", 1.40, "Radiant", "MPow", {
        bonusPercent: 20, bonusWhenTargetStatusOrMastery: { status: "corruption", mastery: "Dark" },
      }),
      C("target", {
        removeBuffs: true, whenEachTargetStatusOrMastery: { status: "corruption", mastery: "Dark" },
      }),
    ]),
    skill("none", [
      { action: "damageReduction", target: "allAllies", id: "dawnbreaker_ward", percent: 15, turns: 2 },
      { action: "hot", target: "allAllies", id: "dawnbreaker_regen", percent: 3, data: { turns: 2 } },
      S("self", "dawnbreaker_taunt", { turns: 2, taunt: true }),
    ], ["support"]),
    skill("none", [
      H("allAllies", 30),
      C("allAllies", { all: true }),
      D("allEnemies", 1.50, "Radiant", "MPow"),
      S("self", "final_benediction", { turns: 2 }),
    ], ["support"]),
  ],
  liliana: [
    skill("ally", [
      { action: "damageReduction", target: "oneAlly", id: "frostguard_halo", percent: 10, turns: 2 },
      S("oneAlly", "frostguard_critical_link", { turns: 2, critResistance: 10 }),
    ], ["guard"]),
    skill("none", [
      D("allEnemies", 1.30, "Radiant", "MPow"),
      S("allEnemies", "blind", { turns: 1, skipTurn: true, debuff: true }, { chance: 50 }),
      { action: "restoreMP", amount: 5 },
    ]),
    skill("none", [
      H("allAllies", 18),
      SH("allAllies", 10, 2, { basedOnActor: false, onlyBelowHpPercent: 30 }),
      { action: "stacks", id: "sovereignsGrace", amount: 1, max: 2 },
    ], ["support"]),
    skill("none", [
      D("allEnemies", 2.00, "Radiant", "MPow", { bonusPerStackFlag: "sovereignsGrace", perStackPercent: 15, maxBonusPercent: 30, consumeStacksFlag: "sovereignsGrace" }),
      H("allAllies", 40, { bonusPerStackFlag: "sovereignsGrace", perStackPercent: 15, maxBonusPercent: 30, consumeStacksFlag: "sovereignsGrace" }),
      S("allAllies", "worldcleansing_penetration", { turns: 2, physicalDefensePenetration: 10, resPenetrationPercent: 10 }),
    ], ["damaging", "support"]),
  ],
  zenyxia: [
    skill("enemy", [
      D("target", 1.10, "Fire", "MPow", { dynamicElementFlag: "elementalAttunement" }),
    ]),
    skill("enemy", [
      D("target", .65, "Fire", "MPow", { dynamicElementFlag: "elementalAttunement" }),
      D("target", .65, "Radiant", "MPow"),
      D("adjacentEnemies", .325, "Fire", "MPow", { dynamicElementFlag: "elementalAttunement" }),
      D("adjacentEnemies", .325, "Radiant", "MPow"),
      { action: "cooldown", skillKey: "skill1", turns: 1, whenTargetDefeated: true },
    ]),
    skill("none", [
      { action: "special", id: "cycleElement" },
      B("self", "arcane_transmutation_mpow", "MPow", 15, 2),
      { action: "flag", id: "zenyxiaNextPenetration", value: true },
    ], ["setup"]),
    skill("none", [
      D("allEnemies", .375, "Fire", "MPow"),
      D("allEnemies", .375, "Water", "MPow"),
      D("allEnemies", .375, "Wind", "MPow"),
      D("allEnemies", .375, "Earth", "MPow"),
      S("self", "prismatic_mastery", { turns: 2 }),
      { action: "stacks", id: "prismaticMastery", max: 4, perUniqueElementHits: true },
    ]),
  ],
  arzhelune: [
    skill("enemy", [
      D("target", 1.25, "Nature", "ATK", {
        focusCritFlag: "focus", focusCritBonus: 20, consumeFocus: true,
        status: { id: "bleeding", data: { turns: 2, debuff: true }, whenFlag: "focus" },
      }),
    ]),
    skill("enemy", [
      D("targetAndTwo", 1.10, "Physical", "ATK", {
        focusCritFlag: "focus", focusCritBonus: 20, consumeFocus: true,
      }),
      S("targetAndTwo", "piercing_volley_armor", { stat: "DEF", amount: -10, turns: 2, debuff: true }),
      { action: "stacks", id: "focus", amount: 1, max: 1, whenHitTargetsAtLeast: 2 },
    ]),
    skill("enemy", [
      S("target", "arzhelune_mark", { accuracyPenalty: 20, critDamageBonusAgainstSource: 15, turns: 2, debuff: true }),
    ], ["setup"]),
    skill("none", [
      S("allEnemies", "wildroot_weakened", { stat: "ATK", amount: -10, turns: 2, debuff: true }, { whenFlag: "focus" }),
      D("allEnemies", .50, "Nature", "ATK", {
        hits: 4, focusCritFlag: "focus", focusCritBonus: 20, consumeFocus: true,
        bonusHitsWhenFlag: "focus", bonusHits: 1,
      }),
      { action: "cooldown", skillKey: "ultimate", turns: 1, whenTargetDefeated: true },
    ]),
  ],
  floribeth: [
    skill("none", [
      SH("allAllies", 10, 2, {
        basedOnActor: true,
        status: { id: "thornwall_reflect", data: { turns: 2, meleeRetaliationMultiplier: .40, meleeRetaliationElement: "Nature", meleeRetaliationStat: "MPow" } },
      }),
      SH("allAllies", 10, 2, {
        basedOnActor: true,
        whenActorStatus: "floribeth_ascended",
        status: { id: "thornwall_ascended_reflect", data: { turns: 2, damageReflectionPercent: 10, reflectionElement: "Nature", reflectOnlyWhileShielded: true } },
      }),
    ], ["guard"]),
    skill("none", [{
      action: "summon", handler: "lotcBloomGolem", name: "Bloom Golem", turns: 2,
      hpPercentOfActor: 15, mpowPercentOfActor: 100, taunt: true,
    }], ["summon"]),
    skill("none", [
      { action: "hot", target: "allAllies", id: "sanctuary_bloom_hot", percent: 5, data: { turns: 2 }, turnsWhenActorStatus: 3, whenActorStatus: "floribeth_ascended" },
      B("allAllies", "sanctuary_resistance", "RES", 10, 2),
      { action: "stacks", id: "bloomStacks", amount: 1, max: 3 },
    ], ["support"]),
    skill("none", [
      H("allAllies", 25),
      S("self", "floribeth_ascended", { turns: 3 }),
    ], ["support"]),
  ],
  shelain: [
    skill("enemy", [
      D("target", 1.10, "Physical", "ATK"),
      S("target", "flow_slow", { stat: "SPD", amount: -15, turns: 2, debuff: true }, { whenFlag: "flowState" }),
      S("target", "storm_stun", { turns: 1, skipTurn: true, debuff: true }, { whenFlag: "stormState", chance: 20 }),
    ], ["damaging", "water"]),
    skill("enemy", [
      D("target", 1.20, "Lightning", "MPow"),
      D("adjacentEnemies", .70, "Lightning", "MPow"),
      D("target", .50, "Lightning", "MPow"),
      { action: "cooldown", skillKey: "skill3", turns: 1, whenTargetHit: true },
    ], ["damaging", "lightning"]),
    skill("none", [
      D("allEnemies", 1.00, "Water", "MPow"),
      S("allEnemies", "tempest_knockback", { stat: "SPD", amount: -10, turns: 2, debuff: true }),
      SH("self", 10, 1, { basedOnActor: true }),
    ], ["damaging", "water"]),
    skill("none", [
      D("allEnemies", 1.80, "Water", "MPow"),
      S("allEnemies", "shook", { turns: 1, skipTurn: true, debuff: true }, { chance: 50 }),
      S("self", "raging_tide", { turns: 3 }),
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
      add("damageDealt", "renBloodheat");
      add("damageTaken", "renBloodheat");
      add("skillUsed", "renBloodheat");
      add("turnEnd", "renBroadsoulCooldown");
      add("unitDefeated", "renAscensionExtension");
      add("turnStart", "syncFormFlag", { flag: "bloodheatAscension", statusId: "bloodheat_ascension" });
      break;
    case "rayza":
      add("battleStart", "rayzaZephyrInit");
      add("skillStarted", "rayzaPrepareSkill");
      add("skillUsed", "rayzaFinishSkill");
      break;
    case "molag":
      add("damageTaken", "molagForgeHeat");
      break;
    case "feya":
      add("turnStart", "syncFormFlag", { flag: "feyaAscended", statusId: "vulpine_ascended" });
      add("skillStarted", "feyaPrepare");
      add("skillUsed", "feyaGainEmber");
      break;
    case "hexxana":
      add("turnStart", "syncFormFlag", { flag: "oblivionForm", statusId: "oblivion_form" });
      add("damageDealt", "hexxanaMark");
      add("turnEnd", "hexxanaMarkCooldown");
      break;
    case "evany":
      add("skillStarted", "evanyPrepare");
      add("skillUsed", "mischiefOnDebuff");
      add("skillUsed", "evanyFinish");
      add("enemyLostTurn", "evanyControlStack");
      break;
    case "zion":
      add("skillUsed", "zionBuildShadow");
      add("turnStart", "zionShieldStack");
      add("unitDefeated", "zionDefeatReward");
      break;
    case "lunara":
      add("skillStarted", "lunaraPrepare");
      add("skillUsed", "lunaraResolve");
      break;
    case "blessica":
      add("turnStart", "blessicaPiety");
      add("skillStarted", "blessicaPrepare");
      add("skillUsed", "blessicaFinish");
      break;
    case "liliana":
      add("battleStart", "lilianaCrystalLink");
      add("allySkillUsed", "lilianaLinkMp");
      add("allyDamageTaken", "lilianaHaloCrit");
      add("unitDefeated", "lilianaLinkBroken");
      break;
    case "zenyxia":
      add("battleStart", "zenyxiaAttune");
      add("skillUsed", "zenyxiaConsumePenetration");
      break;
    case "arzhelune":
      add("turnEnd", "focusIfNoDamage");
      add("evade", "focusOnEvade");
      add("attackMissed", "focusOnMarkedMiss");
      break;
    case "floribeth":
      add("roundStart", "floribethBloom");
      add("skillStarted", "floribethPrepare");
      add("skillUsed", "floribethFinish");
      break;
    case "shelain":
      add("battleStart", "shelainStartFlow");
      add("turnStart", "shelainFlowRegen");
      add("skillUsed", "shelainStateShift");
      break;
  }
  const passive = { name: sourcePassive.title, description: sourcePassive.description, events };
  if (id === "blessica") {
    passive.conditionalDamageReduction = {
        percent: 10,
        sourceStatuses: ["corruption"],
        damageTypes: ["Dark"],
        sourceMasteries: ["Dark"],
    };
  }
  if (id === "molag") {
    passive.damageReductionPerStack = [{
      flag: "forgeHeat", percentPerStack: 10, maxPercent: 50, directOnly: true,
    }];
    passive.basicAttackConversion = {
      when: { flag: "forgeHeat", atLeast: 5 },
      consumeFlag: "forgeHeat",
      name: "Smite",
      element: "Earth",
      power: 0.8,
      scalingStat: "ATK",
      onHitStatus: { id: "stagger", data: { turns: 1, skipTurn: true, debuff: true } },
    };
  }
  if (id === "floribeth") passive.healingSharePercent = 20;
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
            ...(mechanic.costOverrides ? { costOverrides: mechanic.costOverrides } : {}),
            ...(mechanic.cooldownOverrides ? { cooldownOverrides: mechanic.cooldownOverrides } : {}),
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
