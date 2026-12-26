"use strict";

// Canonical engine stat vocabulary. Profile-specific extra stats remain extensible,
// while the baseline combat stats keep stable meanings across content profiles.
const CORE_STAT_KEYS = Object.freeze(["HP", "MP", "ATK", "MPow", "DEF", "RES", "SPD"]);
const OPTIONAL_COMBAT_STAT_KEYS = Object.freeze(["CritRate", "Evasion"]);
const ENEMY_STAT_KEYS = Object.freeze([...CORE_STAT_KEYS, ...OPTIONAL_COMBAT_STAT_KEYS]);
const CORE_STAT_KEY_SET = new Set(CORE_STAT_KEYS);
const ENEMY_STAT_KEY_SET = new Set(ENEMY_STAT_KEYS);

module.exports = {
  CORE_STAT_KEYS,
  OPTIONAL_COMBAT_STAT_KEYS,
  ENEMY_STAT_KEYS,
  CORE_STAT_KEY_SET,
  ENEMY_STAT_KEY_SET,
};
