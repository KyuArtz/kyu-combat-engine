"use strict";

// Application-owned registry of available content profiles. The profile
// definitions themselves remain under content/; this module owns discovery,
// registration and application-level selection.
const profiles = new Map();
const { assertProfileContentContracts } = require("../../content/contracts/index.js");

function registerProfile(profile) {
  if (!profile || typeof profile.id !== "string" || !profile.id.trim() ||
      typeof profile.listCharacters !== "function" ||
      typeof profile.createActor !== "function" ||
      typeof profile.createBattle !== "function" ||
      !Array.isArray(profile.characterIds)) {
    throw new TypeError("A content profile must define id, listCharacters(), characterIds, createActor(), and createBattle().");
  }
  assertProfileContentContracts(profile);
  if (profiles.has(profile.id)) throw new Error(`Content profile already registered: ${profile.id}`);
  profiles.set(profile.id, profile);
  return profile;
}

function getProfile(id) {
  return profiles.get(id) || null;
}

function listProfiles() {
  return [...profiles.values()].map(({ id, name, description }) => ({ id, name, description }));
}

function loadProfile(id) {
  const profile = getProfile(id);
  if (!profile) {
    const available = listProfiles().map((entry) => entry.id).join(", ") || "none";
    throw new Error(`Unknown content profile "${id}". Available profiles: ${available}.`);
  }
  return profile;
}

registerProfile(require("../../content/profiles/lotc.js"));
registerProfile(require("../../content/profiles/fod.js"));

module.exports = { registerProfile, getProfile, listProfiles, loadProfile };
