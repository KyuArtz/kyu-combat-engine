"use strict";

const { createProfileEnemyContent } = require("../../shared/enemyContent.js");

module.exports = createProfileEnemyContent({
  enemies: {
    lotc_ashguard: {
      id: "lotc_ashguard", name: "Ashen Bulwark", faction: "ashen-host", role: "Vanguard / Guardian",
      roles: ["vanguard", "guardian"], targetSelection: "frontline", aiPolicy: "ashguardTactics", skillSet: "lotc_ashguard",
      passive: { name: "Cinder Wall", description: "Fortified plating blunts focused attacks.", singleTargetDefensePercent: 12 },
      stats: { HP: 760, MP: 55, ATK: 68, MPow: 42, DEF: 55, RES: 45, SPD: 62 },
    },
    lotc_hexer: {
      id: "lotc_hexer", name: "Cinder Hexer", faction: "ashen-host", role: "Mage / Debuffer",
      roles: ["mage", "debuffer"], targetSelection: "supportPriority", aiPolicy: "hexerTactics", skillSet: "lotc_hexer",
      passive: {
        name: "Searing Insight", description: "Deals increased Flame damage to scorched targets.",
        conditionalDamageMods: [{ damageType: "Flame", targetStatus: "lotc_ash_scorch", percent: 12 }],
      },
      stats: { HP: 520, MP: 115, ATK: 42, MPow: 78, DEF: 28, RES: 48, SPD: 94 },
    },
    lotc_hound: {
      id: "lotc_hound", name: "Ember Hound", faction: "ashen-host", role: "Assassin / Skirmisher",
      roles: ["assassin", "skirmisher"], targetSelection: "weakest", aiPolicy: "houndTactics", skillSet: "lotc_hound",
      passive: {
        name: "Blood Scent", description: "Finds critical openings against exposed targets.",
        critRateVsStatuses: ["lotc_ash_scorch", "lotc_opening"],
      },
      stats: { HP: 440, MP: 42, ATK: 76, MPow: 35, DEF: 24, RES: 24, SPD: 128, CritRate: 16 },
    },
    lotc_ashen_medic: {
      id: "lotc_ashen_medic", name: "Cinder Medic", faction: "ashen-host", role: "Support / Healer",
      roles: ["support", "healer"], targetSelection: "weakest", aiPolicy: "medicTactics", skillSet: "lotc_ashen_medic",
      passive: { name: "Field Discipline", description: "Reduces incoming damage through practiced positioning.", damageTakenPercent: -8 },
      stats: { HP: 490, MP: 110, ATK: 34, MPow: 64, DEF: 30, RES: 52, SPD: 78 },
    },
    lotc_ashen_champion: {
      id: "lotc_ashen_champion", name: "Ashen Champion", faction: "ashen-host", role: "Duelist / Mage",
      roles: ["duelist", "mage"], targetSelection: "supportPriority", aiPolicy: "championTactics", skillSet: "lotc_ashen_champion",
      passive: {
        name: "Executioner's Focus", description: "Exploits exposed targets with precise critical strikes.",
        critRateVsStatuses: ["lotc_champion_exposed"],
        conditionalDamageMods: [{ damageType: "Void", targetStatus: "lotc_champion_exposed", percent: 10 }],
      },
      stats: { HP: 690, MP: 100, ATK: 72, MPow: 76, DEF: 44, RES: 48, SPD: 98, CritRate: 18 },
    },
  },
  enemySkills: {
    lotc_ashguard: { characterId: "lotc_ashguard", skills: [
      { key: "shield_bash", name: "Shield Bash", description: "Slams a shield into one target, dealing Physical damage equal to 125% ATK.", cost: 14, cooldown: 2, targeting: "enemy", tags: ["enemy"], message: "Enemy technique resolved.", effects: [{ type: "physicalHit", power: 1.25 }] },
      { key: "ultimate", name: "Citadel Breaker", category: "Ultimate", isUltimate: true, description: "Unleashes a crushing shockwave that strikes all opposing combatants and weakens their ATK.", cost: 42, cooldown: 5, targeting: "none", tags: ["enemy", "ultimate", "damaging"], message: "Citadel Breaker tears through the formation!", effects: [{ type: "sharedAction", steps: [
        { action: "damage", target: "allEnemies", power: 1.2, element: "Physical", scalingStat: "ATK" },
        { action: "debuff", target: "allEnemies", id: "lotc_citadel_shaken", data: { stat: "ATK", amount: -8, turns: 2 } },
      ] }] },
    ] },
    lotc_hexer: { characterId: "lotc_hexer", skills: [
      { key: "cinder_bolt", name: "Cinder Bolt", description: "Hurls a Flame bolt at one target for 90% MPow and inflicts Ash Scorch for 2 turns.", cost: 20, cooldown: 2, targeting: "enemy", tags: ["enemy"], message: "Enemy technique resolved.", effects: [
        { type: "status", id: "lotc_ash_scorch", turns: 2, debuff: true },
        { type: "masteryHit", element: "Flame", power: 0.9, scalingStat: "MPow", critRateBonus: 5 },
      ] },
    ] },
    lotc_hound: { characterId: "lotc_hound", skills: [
      { key: "ember_lunge", name: "Ember Lunge", description: "Marks one target as Opened for 2 turns, then strikes with Shadow damage equal to 80% MPow.", cost: 16, cooldown: 3, targeting: "enemy", tags: ["enemy"], message: "Enemy technique resolved.", effects: [
        { type: "status", id: "lotc_opening", turns: 2, debuff: true, mark: true },
        { type: "masteryHit", element: "Shadow", power: 0.8, scalingStat: "MPow", critRateBonus: 5 },
      ] },
    ] },
    lotc_ashen_medic: { characterId: "lotc_ashen_medic", skills: [
      { key: "cinder_recovery", name: "Cinder Recovery", description: "Restores 8% Max HP to all allies and cleanses their debuffs.", cost: 28, cooldown: 4, targeting: "none", tags: ["enemy", "support"], message: "Enemy technique resolved.", effects: [
        { type: "healAllies", percentMaxHP: 8 },
        { type: "cleanseAllies" },
      ] },
    ] },
    lotc_ashen_champion: { characterId: "lotc_ashen_champion", skills: [
      { key: "void_verdict", name: "Void Verdict", description: "Deals 105% MPow as Void damage and reduces the target's RES by 10 for 2 turns.", cost: 26, cooldown: 3, targeting: "enemy", tags: ["enemy"], message: "Enemy technique resolved.", effects: [
        { type: "status", id: "lotc_champion_exposed", stat: "RES", amount: -10, turns: 2, debuff: true },
        { type: "masteryHit", element: "Void", power: 1.05, scalingStat: "MPow", critRateBonus: 8 },
      ] },
      { key: "ultimate", name: "Ashen Eclipse", category: "Ultimate", isUltimate: true, description: "Calls down a void eclipse that damages every opposing combatant and tears through their resistance.", cost: 48, cooldown: 5, targeting: "none", tags: ["enemy", "ultimate", "damaging"], message: "Ashen Eclipse engulfs the battlefield!", effects: [{ type: "sharedAction", steps: [
        { action: "damage", target: "allEnemies", power: 1.28, element: "Void", scalingStat: "MPow" },
        { action: "debuff", target: "allEnemies", id: "lotc_ashen_dread", data: { stat: "RES", amount: -10, turns: 2 } },
      ] }] },
    ] },
  },
  enemyPolicies: {
    ashguardTactics: { id: "ashguardTactics", rules: [
      { when: [{ type: "boss" }, { type: "skillReady", key: "ultimate" }], action: { type: "skill", key: "ultimate", target: "current" } },
      { when: [{ type: "skillReady", key: "shield_bash" }], action: { type: "skill", key: "shield_bash", target: "current" } },
    ], fallback: { type: "basic", target: "current" } },
    hexerTactics: { id: "hexerTactics", rules: [
      { when: [{ type: "skillReady", key: "cinder_bolt" }], action: { type: "skill", key: "cinder_bolt", target: "current" } },
    ], fallback: { type: "basic", target: "current" } },
    houndTactics: { id: "houndTactics", rules: [
      { when: [{ type: "skillReady", key: "ember_lunge" }, { type: "targetMissingStatus", key: "lotc_opening" }], action: { type: "skill", key: "ember_lunge", target: "current" } },
    ], fallback: { type: "basic", target: "current" } },
    medicTactics: { id: "medicTactics", rules: [
      { when: [{ type: "skillReady", key: "cinder_recovery" }, { type: "hpRatioAtMost", value: 0.8 }], action: { type: "skill", key: "cinder_recovery", target: "current" } },
    ], fallback: { type: "basic", target: "current" } },
    championTactics: { id: "championTactics", rules: [
      { when: [{ type: "boss" }, { type: "skillReady", key: "ultimate" }], action: { type: "skill", key: "ultimate", target: "current" } },
      { when: [{ type: "skillReady", key: "void_verdict" }], action: { type: "skill", key: "void_verdict", target: "current" } },
    ], fallback: { type: "basic", target: "current" } },
  },
  encounters: {
    lotc_ashen_border: {
      id: "lotc_ashen_border", name: "Ashen Combat Trials",
      description: "A role-balanced three-wave combat test: a full five-role opening formation, a focused four-unit assault, and a three-unit command team led by an empowered Ashen Champion.",
      waves: [
        { id: "outer-pass", name: "Wave 1 — Ashen Vanguard", enemies: [
          { enemy: "lotc_ashguard", instanceId: "outer" },
          { enemy: "lotc_hexer", instanceId: "outer" },
          { enemy: "lotc_hound", instanceId: "outer" },
          { enemy: "lotc_ashen_medic", instanceId: "outer" },
          { enemy: "lotc_ashen_champion", instanceId: "outer" },
        ] },
        { id: "cinder-surge", name: "Wave 2 — Pressure Line", enemies: [
          { enemy: "lotc_ashguard", instanceId: "surge" },
          { enemy: "lotc_hexer", instanceId: "surge" },
          { enemy: "lotc_hound", instanceId: "surge" },
          { enemy: "lotc_ashen_champion", instanceId: "surge", stats: { HP: 760, MP: 112, ATK: 78, MPow: 82, DEF: 48, RES: 50, SPD: 102, CritRate: 20 } },
        ] },
        { id: "ashen-champion", name: "Wave 3 — Champion's Guard", enemies: [
          { enemy: "lotc_ashguard", instanceId: "final" , stats: { HP: 850, MP: 65, DEF: 62, RES: 50 } },
          { enemy: "lotc_hound", instanceId: "final", stats: { HP: 490, MP: 54, ATK: 82, SPD: 134 } },
          { enemy: "lotc_ashen_champion", instanceId: "final", boss: true, stats: { HP: 1080, MP: 130, ATK: 86, MPow: 90, DEF: 56, RES: 54, SPD: 104, CritRate: 22 } },
        ] },
      ],
      rewards: { encounterPoints: 100 },
    },
    lotc_ashen_siege: {
      id: "lotc_ashen_siege", name: "Ashen Siege Line",
      description: "A veteran siege line that escalates from a fortified vanguard to an elite command group.",
      waves: [
        { id: "siege-vanguard", name: "Siege Vanguard", enemies: [
          { enemy: "lotc_ashguard", instanceId: "vanguard", stats: { HP: 980, ATK: 88, DEF: 68 } },
          { enemy: "lotc_hound", instanceId: "vanguard", stats: { HP: 520, ATK: 94 } },
        ] },
        { id: "siege-casters", name: "Siege Casters", enemies: [
          { enemy: "lotc_hexer", instanceId: "casters", stats: { HP: 680, MPow: 104, SPD: 106 } },
          { enemy: "lotc_hound", instanceId: "casters-a", stats: { HP: 520, ATK: 94 } },
          { enemy: "lotc_hound", instanceId: "casters-b", stats: { HP: 470, ATK: 90 } },
        ] },
        { id: "siege-commander", name: "Siege Commander", enemies: [
          { enemy: "lotc_ashguard", instanceId: "commander", boss: true, stats: { HP: 1120, MP: 75, ATK: 92, DEF: 74 } },
          { enemy: "lotc_hexer", instanceId: "commander", stats: { HP: 640, MPow: 100 } },
        ] },
      ],
      reinforcements: [{ id: "siege-last-hound", trigger: { type: "enemyDefeatedCount", atLeast: 5 }, enemies: [{ enemy: "lotc_hound", instanceId: "last-hound", stats: { HP: 440, ATK: 96 } }] }],
    },
  },
});
