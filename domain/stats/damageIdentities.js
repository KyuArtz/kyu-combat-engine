"use strict";

// Physical is the baseline ATK damage identity. Mastery identities are separate
// authored damage channels; this catalog describes known identities without
// preventing profiles from introducing additional mastery types.
const PHYSICAL_DAMAGE_IDENTITY = "Physical";
const KNOWN_MASTERY_DAMAGE_IDENTITIES = Object.freeze([
  "Cryogenic", "Electromagnetic", "Flame", "Nanotech", "Nuclear", "Toxic", "Void",
]);
const KNOWN_DAMAGE_IDENTITIES = Object.freeze([
  PHYSICAL_DAMAGE_IDENTITY,
  ...KNOWN_MASTERY_DAMAGE_IDENTITIES,
]);

function isKnownDamageIdentity(value) {
  return KNOWN_DAMAGE_IDENTITIES.includes(value);
}

module.exports = {
  PHYSICAL_DAMAGE_IDENTITY,
  KNOWN_MASTERY_DAMAGE_IDENTITIES,
  KNOWN_DAMAGE_IDENTITIES,
  isKnownDamageIdentity,
};
