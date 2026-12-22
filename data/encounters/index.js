// Encounter registry, keyed by encounter id.
// Shape: { id, name, description, enemies: [enemyId | { enemy, stats?, instanceId? }] }
// or { id, name, waves: [{ id, name, enemies }], reinforcements?, rewards? }.
// Add content with: require("./data/encounters").register("id", definition)
module.exports = require("../../combat-core/core/registry.js").createRegistry("Encounter");
