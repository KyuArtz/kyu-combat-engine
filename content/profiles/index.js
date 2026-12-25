"use strict";

const profiles = new Map();
const { assertProfileContentContracts } = require("../contracts/index.js");
function registerProfile(profile) {
  if (!profile || !profile.id || typeof profile.listCharacters !== "function" ||
      typeof profile.createActor !== "function" || typeof profile.createBattle !== "function" ||
      !Array.isArray(profile.characterIds)) {
    throw new TypeError("A content profile must define id, listCharacters(), characterIds, createActor(), and createBattle().");
  }
  // Reject broken declarative content before it can enter the profile registry.
  assertProfileContentContracts(profile);
  if (profiles.has(profile.id)) throw new Error(`Content profile already registered: ${profile.id}`);
  profiles.set(profile.id, profile);
  return profile;
}
function getProfile(id) { return profiles.get(id) || null; }
function listProfiles() { return [...profiles.values()].map(({ id, name, description }) => ({ id, name, description })); }
function loadProfile(id) {
  const profile = getProfile(id);
  if (!profile) {
    const available = listProfiles().map((entry) => entry.id).join(", ") || "none";
    throw new Error(`Unknown content profile "${id}". Available profiles: ${available}.`);
  }
  return profile;
}

registerProfile(require("./lotc.js"));
registerProfile(require("./fod.js"));
module.exports = { registerProfile, getProfile, listProfiles, loadProfile };
