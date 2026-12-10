"use strict";

const { createProfileEnemyContent } = require("../../shared/enemyContent");

module.exports = createProfileEnemyContent({
  enemies: {
    lotc_ashguard: {
      id: "lotc_ashguard", name: "Ashen Bulwark", faction: "ashen-host", role: "Vanguard / Guardian",
      roles: ["vanguard", "guardian"], targetSelection: "frontline", aiPolicy: "ashguardTactics", skillSet: "lotc_ashguard",
      stats: { HP: 760, MP: 45, ATK: 68, MPow: 42, DEF: 55, RES: 45, SPD: 62 },
    },
    lotc_hexer: {
      id: "lotc_hexer", name: "Cinder Hexer", faction: "ashen-host", role: "Mage / Support",
      roles: ["mage", "support"], targetSelection: "supportPriority", aiPolicy: "hexerTactics", skillSet: "lotc_hexer",
      stats: { HP: 520, MP: 120, ATK: 42, MPow: 78, DEF: 28, RES: 48, SPD: 94 },
    },
    lotc_hound: {
      id: "lotc_hound", name: "Ember Hound", faction: "ashen-host", role: "Assassin",
      roles: ["assassin"], targetSelection: "weakest", aiPolicy: "houndTactics",
      stats: { HP: 440, MP: 0, ATK: 76, MPow: 25, DEF: 24, RES: 24, SPD: 128 },
    },
  },
  enemySkills: {
    lotc_ashguard: { characterId: "lotc_ashguard", skills: [
      { key: "shield_bash", name: "Shield Bash", cost: 12, cooldown: 2, targeting: "enemy", tags: ["enemy"], message: "Enemy technique resolved.", effects: [{ type: "physicalHit", power: 1.25 }] },
      { key: "iron_stance", name: "Iron Stance", cost: 18, cooldown: 4, targeting: "none", tags: ["enemy"], message: "Enemy technique resolved.", effects: [{ type: "buff", id: "ashguard_iron_stance", to: "self", stat: "DEF", amount: 28, turns: 2 }] },
    ] },
    lotc_hexer: { characterId: "lotc_hexer", skills: [
      { key: "cinder_bolt", name: "Cinder Bolt", cost: 18, cooldown: 2, targeting: "enemy", tags: ["enemy"], message: "Enemy technique resolved.", effects: [{ type: "damage", element: "Flame", power: 1.05, scalingStat: "MPow" }] },
      { key: "withering_brand", name: "Withering Brand", cost: 24, cooldown: 4, targeting: "enemy", tags: ["enemy"], message: "Enemy technique resolved.", effects: [
        { type: "damage", element: "Shadow", power: 0.65, scalingStat: "MPow" },
        { type: "status", id: "hexer_withering_brand", stat: "RES", amount: -16, turns: 2, debuff: true },
      ] },
    ] },
  },
  enemyPolicies: {
    ashguardTactics: { id: "ashguardTactics", rules: [
      { when: [{ type: "skillReady", key: "iron_stance" }, { type: "hpRatioAtMost", value: 0.55 }], action: { type: "skill", key: "iron_stance", target: "current" } },
      { when: [{ type: "skillReady", key: "shield_bash" }], action: { type: "skill", key: "shield_bash", target: "current" } },
    ], fallback: { type: "basic", target: "current" } },
    hexerTactics: { id: "hexerTactics", rules: [
      { when: [{ type: "skillReady", key: "withering_brand" }, { type: "targetMissingStatus", key: "hexer_withering_brand" }], action: { type: "skill", key: "withering_brand", target: "current" } },
      { when: [{ type: "skillReady", key: "cinder_bolt" }], action: { type: "skill", key: "cinder_bolt", target: "current" } },
    ], fallback: { type: "basic", target: "current" } },
    houndTactics: { id: "houndTactics", rules: [], fallback: { type: "basic", target: "current" } },
  },
  encounters: {
    lotc_ashen_border: {
      id: "lotc_ashen_border", name: "Ashen Border Skirmish",
      description: "A vanguard and hexer hold a narrow pass while ember hounds circle the rear.",
      waves: [
        { id: "outer-pass", name: "The Outer Pass", enemies: ["lotc_ashguard"] },
        { id: "hound-flank", name: "The Hound Flank", enemies: ["lotc_hexer", { enemy: "lotc_hound", instanceId: "left" }] },
      ],
      reinforcements: [{ id: "cinder-reinforcements", trigger: { type: "enemyDefeatedCount", atLeast: 3 }, enemies: [{ enemy: "lotc_hound", instanceId: "reinforcement", stats: { HP: 360 } }] }],
      rewards: { encounterPoints: 100 },
    },
    // Optional veteran encounter. Every spawned enemy has a unique instanceId so actor ids never collide across waves.
    lotc_ashen_siege: {
      id: "lotc_ashen_siege", name: "Ashen Siege Line",
      description: "A veteran siege line: a bulwark and hound hold the breach, hexers and hounds press the flanks, and a hardened bulwark anchors the commander's stand.",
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
          { enemy: "lotc_ashguard", instanceId: "commander", stats: { HP: 1120, ATK: 92, DEF: 74 } },
          { enemy: "lotc_hexer", instanceId: "commander", stats: { HP: 640, MPow: 100 } },
        ] },
      ],
      reinforcements: [{ id: "siege-last-hound", trigger: { type: "enemyDefeatedCount", atLeast: 5 }, enemies: [{ enemy: "lotc_hound", instanceId: "last-hound", stats: { HP: 440, ATK: 96 } }] }],
    },
  },
});
