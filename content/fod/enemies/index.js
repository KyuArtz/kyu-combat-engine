"use strict";

const { createProfileEnemyContent } = require("../../shared/enemyContent");

module.exports = createProfileEnemyContent({
  enemies: {
    fod_security_drone: {
      id: "fod_security_drone", name: "Security Drone", faction: "automated-security", role: "Vanguard / Suppression",
      roles: ["vanguard", "suppression"], targetSelection: "highestThreat", aiPolicy: "droneTactics", skillSet: "fod_security_drone",
      capabilities: ["mechanical", "electronic-systems", "synthetic"],
      stats: { HP: 720, MP: 80, ATK: 66, MPow: 72, DEF: 52, RES: 46, SPD: 82 },
    },
    fod_rogue_synth: {
      id: "fod_rogue_synth", name: "Rogue Synth", faction: "rogue-machines", role: "Assassin / Disruptor",
      roles: ["assassin", "disruptor"], targetSelection: "supportPriority", aiPolicy: "synthTactics", skillSet: "fod_rogue_synth",
      capabilities: ["mechanical", "electronic-systems", "synthetic"],
      stats: { HP: 500, MP: 125, ATK: 50, MPow: 82, DEF: 30, RES: 50, SPD: 116 },
    },
    fod_scrap_hunter: {
      id: "fod_scrap_hunter", name: "Scrap Hunter", faction: "salvage-raiders", role: "Skirmisher",
      roles: ["skirmisher"], targetSelection: "weakest", aiPolicy: "hunterTactics",
      stats: { HP: 430, MP: 20, ATK: 74, MPow: 38, DEF: 25, RES: 26, SPD: 108 },
    },
  },
  enemySkills: {
    fod_security_drone: { characterId: "fod_security_drone", skills: [
      { key: "pulse_burst", name: "Pulse Burst", cost: 16, cooldown: 2, targeting: "enemy", tags: ["enemy"], message: "Enemy technique resolved.", effects: [{ type: "damage", element: "Electromagnetic", power: 1.05, scalingStat: "MPow" }] },
      { key: "defense_grid", name: "Defense Grid", cost: 22, cooldown: 4, targeting: "none", tags: ["enemy"], message: "Enemy technique resolved.", effects: [{ type: "buff", id: "drone_defense_grid", to: "self", stat: "DEF", amount: 25, turns: 2 }] },
    ] },
    fod_rogue_synth: { characterId: "fod_rogue_synth", skills: [
      { key: "system_spike", name: "System Spike", cost: 20, cooldown: 2, targeting: "enemy", tags: ["enemy"], message: "Enemy technique resolved.", effects: [
        { type: "damage", element: "Nanotech", power: 0.9, scalingStat: "MPow" },
        { type: "status", id: "synth_system_spike", stat: "SPD", amount: -12, turns: 2, debuff: true },
      ] },
      { key: "overload_strike", name: "Overload Strike", cost: 34, cooldown: 4, targeting: "enemy", tags: ["enemy"], message: "Enemy technique resolved.", effects: [{ type: "damage", element: "Energy", power: 1.45, scalingStat: "MPow" }] },
    ] },
  },
  enemyPolicies: {
    droneTactics: { id: "droneTactics", rules: [
      { when: [{ type: "skillReady", key: "defense_grid" }, { type: "hpRatioAtMost", value: 0.5 }], action: { type: "skill", key: "defense_grid", target: "current" } },
      { when: [{ type: "skillReady", key: "pulse_burst" }], action: { type: "skill", key: "pulse_burst", target: "current" } },
    ], fallback: { type: "basic", target: "current" } },
    synthTactics: { id: "synthTactics", rules: [
      { when: [{ type: "skillReady", key: "overload_strike" }, { type: "hpRatioAtMost", value: 0.7 }], action: { type: "skill", key: "overload_strike", target: "current" } },
      { when: [{ type: "skillReady", key: "system_spike" }, { type: "targetMissingStatus", key: "synth_system_spike" }], action: { type: "skill", key: "system_spike", target: "current" } },
    ], fallback: { type: "basic", target: "current" } },
    hunterTactics: { id: "hunterTactics", rules: [], fallback: { type: "basic", target: "current" } },
  },
  encounters: {
    fod_salvage_intercept: {
      id: "fod_salvage_intercept", name: "Salvage Yard Intercept",
      description: "Automated security units protect a damaged relay while rogue machines close in.",
      waves: [
        { id: "relay-guard", name: "Relay Guard", enemies: ["fod_security_drone"] },
        { id: "salvage-sweep", name: "Salvage Sweep", enemies: ["fod_rogue_synth", { enemy: "fod_scrap_hunter", instanceId: "one" }] },
      ],
      reinforcements: [{ id: "drone-backup", trigger: { type: "enemyDefeatedCount", atLeast: 3 }, enemies: [{ enemy: "fod_scrap_hunter", instanceId: "backup", stats: { HP: 360 } }] }],
      rewards: { salvageData: 100 },
    },
    // Optional veteran encounter. Every spawned enemy has a unique instanceId so actor ids never collide across waves.
    fod_relay_breach: {
      id: "fod_relay_breach", name: "Relay Breach Protocol",
      description: "A veteran breach: a security drone and scrap hunter screen the relay, rogue synths and hunters disrupt the approach, and an overseer drone anchors the final lockdown.",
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
          { enemy: "fod_security_drone", instanceId: "overseer", stats: { HP: 1100, ATK: 90, MPow: 100, DEF: 74 } },
          { enemy: "fod_rogue_synth", instanceId: "overseer", stats: { HP: 660, MPow: 104 } },
        ] },
      ],
      reinforcements: [{ id: "breach-last-hunter", trigger: { type: "enemyDefeatedCount", atLeast: 5 }, enemies: [{ enemy: "fod_scrap_hunter", instanceId: "last-hunter", stats: { HP: 440, ATK: 96 } }] }],
    },
  },
});
