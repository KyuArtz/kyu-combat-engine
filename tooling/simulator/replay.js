"use strict";
const crypto = require("node:crypto");

function stableBattleSnapshot(battle) {
  if (!battle?.state?.actors || !Array.isArray(battle.state.actors) || !battle?.events?.history || !Array.isArray(battle.events.history)) {
    throw new TypeError("A completed battle with actor state and event history is required.");
  }
  return {
    result: battle.result,
    rounds: battle.rounds,
    events: battle.events.history,
    actors: battle.state.actors.map((actor) => ({
      id: actor.id, side: actor.side, hp: actor.hp, mp: actor.mp, alive: actor.alive,
      statuses: actor.statuses, shields: actor.shields, cooldowns: actor.cooldowns,
    })),
    rng: battle.state.rng,
  };
}


function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalize(value[key])]));
  }
  return value;
}


function snapshotHash(snapshot) {
  const canonical = JSON.stringify(canonicalize(snapshot));
  return crypto.createHash("sha256").update(canonical).digest("hex");
}


function createReplayRecord(battle, config = {}) {
  const snapshot = JSON.parse(JSON.stringify(stableBattleSnapshot(battle)));
  return {
    format: "combat-lab-replay",
    formatVersion: 1,
    engineVersion: require("../../package.json").version,
    createdAt: new Date().toISOString(),
    config: { ...config },
    outcome: snapshot.result,
    rounds: snapshot.rounds,
    eventCount: snapshot.events.length,
    eventTrace: snapshot.events,
    finalActors: snapshot.actors,
    finalRng: snapshot.rng,
    snapshotSha256: snapshotHash(snapshot),
  };
}


async function verifyReplayRecord(record, playback) {
  if (!record || record.format !== "combat-lab-replay" || record.formatVersion !== 1) {
    throw new TypeError("Unsupported or invalid replay record.");
  }
  if (typeof playback !== "function") throw new TypeError("playback must be a function that returns a completed battle.");
  const battle = await playback(record.config);
  const actualSnapshot = stableBattleSnapshot(battle);
  const expectedSnapshot = {
    result: record.outcome,
    rounds: record.rounds,
    events: record.eventTrace,
    actors: record.finalActors,
    rng: record.finalRng,
  };
  const expectedHash = snapshotHash(expectedSnapshot);
  const actualHash = snapshotHash(actualSnapshot);
  const mismatches = [];
  if (record.snapshotSha256 !== expectedHash) mismatches.push("Replay record integrity check failed (stored hash does not match its payload).");
  if (actualHash !== record.snapshotSha256) mismatches.push("Playback differs from the recorded battle snapshot.");
  return { verified: mismatches.length === 0, expectedHash, actualHash, mismatches, actual: { outcome: actualSnapshot.result, rounds: actualSnapshot.rounds, eventCount: actualSnapshot.events.length } };
}


module.exports = { stableBattleSnapshot, snapshotHash, createReplayRecord, verifyReplayRecord };
