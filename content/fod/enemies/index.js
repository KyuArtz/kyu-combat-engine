"use strict";

const { createProfileEnemyContent } = require("../../shared/enemyContent.js");

module.exports = createProfileEnemyContent({
  enemies: {
    fod_security_drone: {
      id: "fod_security_drone", name: "Security Drone", faction: "automated-security", role: "Vanguard / Suppression",
      roles: ["vanguard", "suppression"], targetSelection: "highestThreat", aiPolicy: "droneTactics", skillSet: "fod_security_drone",
      capabilities: ["mechanical", "electronic-systems", "synthetic"],
      passive: { name: "Armor Lattice", description: "Layered plating resists focused attacks.", singleTargetDefensePercent: 12 },
      stats: { HP: 720, MP: 80, ATK: 66, MPow: 72, DEF: 52, RES: 46, SPD: 82 },
    },
    fod_rogue_synth: {
      id: "fod_rogue_synth", name: "Rogue Synth", faction: "rogue-machines", role: "Mage / Disruptor",
      roles: ["mage", "disruptor"], targetSelection: "supportPriority", aiPolicy: "synthTactics", skillSet: "fod_rogue_synth",
      capabilities: ["mechanical", "electronic-systems", "synthetic"],
      passive: {
        name: "Exploit Routine", description: "Deals bonus Nanotech damage to disrupted targets.",
        conditionalDamageMods: [{ damageType: "Nanotech", targetStatus: "fod_system_disrupted", percent: 12 }],
      },
      stats: { HP: 500, MP: 125, ATK: 50, MPow: 82, DEF: 30, RES: 50, SPD: 116 },
    },
    fod_scrap_hunter: {
      id: "fod_scrap_hunter", name: "Scrap Hunter", faction: "salvage-raiders", role: "Assassin / Skirmisher",
      roles: ["assassin", "skirmisher"], targetSelection: "weakest", aiPolicy: "hunterTactics", skillSet: "fod_scrap_hunter",
      passive: {
        name: "Targeting Cache", description: "Identifies weak points on exposed targets.",
        critRateVsStatuses: ["fod_exposed", "fod_system_disrupted"],
      },
      stats: { HP: 430, MP: 42, ATK: 74, MPow: 42, DEF: 25, RES: 26, SPD: 108, CritRate: 16 },
    },
    fod_field_repairer: {
      id: "fod_field_repairer", name: "Field Repair Unit", faction: "automated-security", role: "Support / Healer",
      roles: ["support", "healer"], targetSelection: "weakest", aiPolicy: "repairerTactics", skillSet: "fod_field_repairer",
      capabilities: ["mechanical", "electronic-systems", "synthetic"],
      passive: { name: "Emergency Plating", description: "Self-sealing armor limits incoming damage.", damageTakenPercent: -8 },
      stats: { HP: 480, MP: 115, ATK: 38, MPow: 66, DEF: 32, RES: 54, SPD: 76 },
    },
    fod_veteran_enforcer: {
      id: "fod_veteran_enforcer", name: "Veteran Enforcer", faction: "rogue-machines", role: "Duelist / Tactician",
      roles: ["duelist", "tactician"], targetSelection: "supportPriority", aiPolicy: "enforcerTactics", skillSet: "fod_veteran_enforcer",
      capabilities: ["mechanical", "electronic-systems", "synthetic"],
      passive: {
        name: "Combat Prediction", description: "Punishes exposed targets with precise critical strikes.",
        critRateVsStatuses: ["fod_enforcer_exposed"],
        conditionalDamageMods: [{ damageType: "Electromagnetic", targetStatus: "fod_enforcer_exposed", percent: 10 }],
      },
      stats: { HP: 700, MP: 105, ATK: 74, MPow: 78, DEF: 46, RES: 50, SPD: 96, CritRate: 18 },
    },
  },
  enemySkills: {
    fod_security_drone: { characterId: "fod_security_drone", skills: [
      { key: "pulse_burst", name: "Pulse Burst", description: "Fires a charged electromagnetic pulse at one target for 100% MPow.", cost: 18, cooldown: 2, targeting: "enemy", tags: ["enemy"], message: "Enemy technique resolved.", effects: [{ type: "masteryHit", element: "Electromagnetic", power: 1.0, scalingStat: "MPow" }] },
      { key: "ultimate", name: "Orbital Lockdown", category: "Ultimate", isUltimate: true, description: "Overloads the combat grid, striking every opposing combatant and disrupting their speed.", cost: 44, cooldown: 5, targeting: "none", tags: ["enemy", "ultimate", "damaging"], message: "Orbital Lockdown begins!", effects: [{ type: "sharedAction", steps: [
        { action: "damage", target: "allEnemies", power: 1.22, element: "Electromagnetic", scalingStat: "MPow" },
        { action: "debuff", target: "allEnemies", id: "fod_orbital_disruption", data: { stat: "SPD", amount: -10, turns: 2 } },
      ] }] },
    ] },
    fod_rogue_synth: { characterId: "fod_rogue_synth", skills: [
      { key: "system_spike", name: "System Spike", description: "Disrupts one target, reducing SPD by 12 for 2 turns, then deals Nanotech damage equal to 90% MPow.", cost: 22, cooldown: 2, targeting: "enemy", tags: ["enemy"], message: "Enemy technique resolved.", effects: [
        { type: "status", id: "fod_system_disrupted", stat: "SPD", amount: -12, turns: 2, debuff: true },
        { type: "masteryHit", element: "Nanotech", power: 0.9, scalingStat: "MPow", critRateBonus: 5 },
      ] },
    ] },
    fod_scrap_hunter: { characterId: "fod_scrap_hunter", skills: [
      { key: "salvage_ambush", name: "Salvage Ambush", description: "Marks one target as Exposed for 2 turns, then strikes with Energy damage equal to 80% ATK.", cost: 16, cooldown: 3, targeting: "enemy", tags: ["enemy"], message: "Enemy technique resolved.", effects: [
        { type: "status", id: "fod_exposed", turns: 2, debuff: true, mark: true },
        { type: "masteryHit", element: "Energy", power: 0.8, scalingStat: "ATK", critRateBonus: 5 },
      ] },
    ] },
    fod_field_repairer: { characterId: "fod_field_repairer", skills: [
      { key: "repair_wave", name: "Repair Wave", description: "Restores 6% Max HP to all allies and cleanses their debuffs.", cost: 30, cooldown: 4, targeting: "none", tags: ["enemy", "support"], message: "Enemy technique resolved.", effects: [
        { type: "healAllies", percentMaxHP: 6 },
        { type: "cleanseAllies" },
      ] },
    ] },
    fod_veteran_enforcer: { characterId: "fod_veteran_enforcer", skills: [
      { key: "electrocuting_verdict", name: "Electrocuting Verdict", description: "Deals 105% MPow as Electromagnetic damage and reduces the target's RES by 10 for 2 turns.", cost: 26, cooldown: 3, targeting: "enemy", tags: ["enemy"], message: "Enemy technique resolved.", effects: [
        { type: "status", id: "fod_enforcer_exposed", stat: "RES", amount: -10, turns: 2, debuff: true },
        { type: "masteryHit", element: "Electromagnetic", power: 1.05, scalingStat: "MPow", critRateBonus: 8 },
      ] },
      { key: "ultimate", name: "Blackout Protocol", category: "Ultimate", isUltimate: true, description: "Crashes the battlefield systems with a full-spectrum electromagnetic burst that damages and slows every opponent.", cost: 48, cooldown: 5, targeting: "none", tags: ["enemy", "ultimate", "damaging"], message: "Blackout Protocol initiated!", effects: [{ type: "sharedAction", steps: [
        { action: "damage", target: "allEnemies", power: 1.28, element: "Electromagnetic", scalingStat: "MPow" },
        { action: "debuff", target: "allEnemies", id: "fod_blackout_protocol", data: { stat: "SPD", amount: -12, turns: 2 } },
      ] }] },
    ] },
  },
  enemyPolicies: {
    droneTactics: { id: "droneTactics", rules: [
      { when: [{ type: "boss" }, { type: "skillReady", key: "ultimate" }], action: { type: "skill", key: "ultimate", target: "current" } },
      { when: [{ type: "skillReady", key: "pulse_burst" }], action: { type: "skill", key: "pulse_burst", target: "current" } },
    ], fallback: { type: "basic", target: "current" } },
    synthTactics: { id: "synthTactics", rules: [
      { when: [{ type: "skillReady", key: "system_spike" }], action: { type: "skill", key: "system_spike", target: "current" } },
    ], fallback: { type: "basic", target: "current" } },
    hunterTactics: { id: "hunterTactics", rules: [
      { when: [{ type: "skillReady", key: "salvage_ambush" }, { type: "targetMissingStatus", key: "fod_exposed" }], action: { type: "skill", key: "salvage_ambush", target: "current" } },
    ], fallback: { type: "basic", target: "current" } },
    repairerTactics: { id: "repairerTactics", rules: [
      { when: [{ type: "skillReady", key: "repair_wave" }, { type: "hpRatioAtMost", value: 0.65 }], action: { type: "skill", key: "repair_wave", target: "current" } },
    ], fallback: { type: "basic", target: "current" } },
    enforcerTactics: { id: "enforcerTactics", rules: [
      { when: [{ type: "boss" }, { type: "skillReady", key: "ultimate" }], action: { type: "skill", key: "ultimate", target: "current" } },
      { when: [{ type: "skillReady", key: "electrocuting_verdict" }], action: { type: "skill", key: "electrocuting_verdict", target: "current" } },
    ], fallback: { type: "basic", target: "current" } },
  },
  encounters: {
    fod_salvage_intercept: {
      id: "fod_salvage_intercept", name: "Relay Combat Trials",
      description: "A role-balanced three-wave combat test: a full five-role opening formation, a focused four-unit assault, and a three-unit command team led by an empowered Veteran Enforcer.",
      waves: [
        { id: "relay-guard", name: "Wave 1 — Security Screen", enemies: [
          { enemy: "fod_security_drone", instanceId: "relay", stats: { HP: 560, MP: 80 } },
          { enemy: "fod_rogue_synth", instanceId: "relay", stats: { HP: 400, MP: 125 } },
          { enemy: "fod_scrap_hunter", instanceId: "relay", stats: { HP: 350, MP: 42 } },
          { enemy: "fod_field_repairer", instanceId: "relay", stats: { HP: 390, MP: 115 } },
          { enemy: "fod_veteran_enforcer", instanceId: "relay", stats: { HP: 560, MP: 105 } },
        ] },
        { id: "salvage-sweep", name: "Wave 2 — Disruption Line", enemies: [
          { enemy: "fod_security_drone", instanceId: "sweep", stats: { HP: 560, MP: 80 } },
          { enemy: "fod_rogue_synth", instanceId: "sweep", stats: { HP: 400, MP: 125 } },
          { enemy: "fod_scrap_hunter", instanceId: "sweep", stats: { HP: 350, MP: 42 } },
          { enemy: "fod_veteran_enforcer", instanceId: "sweep", stats: { HP: 620, MP: 118, ATK: 80, MPow: 84, DEF: 50, RES: 52, SPD: 100, CritRate: 20 } },
        ] },
        { id: "phantom-overseer", name: "Wave 3 — Overseer Command", enemies: [
          { enemy: "fod_security_drone", instanceId: "final", stats: { HP: 650, MP: 92, DEF: 60, RES: 50 } },
          { enemy: "fod_scrap_hunter", instanceId: "final", stats: { HP: 400, MP: 54, ATK: 82, SPD: 116 } },
          { enemy: "fod_veteran_enforcer", instanceId: "final", boss: true, stats: { HP: 900, MP: 130, ATK: 86, MPow: 90, DEF: 56, RES: 54, SPD: 104, CritRate: 22 } },
        ] },
      ],
      rewards: { salvageData: 100 },
    },
    fod_relay_breach: {
      id: "fod_relay_breach", name: "Relay Breach Protocol",
      description: "A veteran breach that escalates from a fortified screen to a hardened command group.",
      waves: [
        { id: "breach-screen", name: "Breach Screen", enemies: [
          { enemy: "fod_security_drone", instanceId: "screen", stats: { HP: 1020, ATK: 86, MPow: 90, DEF: 68 } },
          { enemy: "fod_scrap_hunter", instanceId: "screen", stats: { HP: 520, ATK: 94 } },
        ] },
        { id: "breach-disruptors", name: "Breach Disruptors", enemies: [
          { enemy: "fod_rogue_synth", instanceId: "disruptors", stats: { HP: 700, MPow: 108, SPD: 132 } },
          { enemy: "fod_scrap_hunter", instanceId: "disruptors-a", stats: { HP: 510, ATK: 92 } },
          { enemy: "fod_scrap_hunter", instanceId: "disruptors-b", stats: { HP: 470, ATK: 90 } },
        ] },
        { id: "breach-overseer", name: "Breach Overseer", enemies: [
          { enemy: "fod_security_drone", instanceId: "overseer", boss: true, stats: { HP: 1100, MP: 100, ATK: 90, MPow: 100, DEF: 74 } },
          { enemy: "fod_rogue_synth", instanceId: "overseer", stats: { HP: 660, MPow: 104 } },
        ] },
      ],
      reinforcements: [{ id: "breach-last-hunter", trigger: { type: "enemyDefeatedCount", atLeast: 5 }, enemies: [{ enemy: "fod_scrap_hunter", instanceId: "last-hunter", stats: { HP: 440, ATK: 96 } }] }],
    },
  },
});
