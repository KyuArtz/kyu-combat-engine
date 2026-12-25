// Legacy global encounter registry for the historical direct-call content adapter.
// Shape: { id, name, description, enemies: [enemyId | { enemy, stats?, instanceId? }] }
// or { id, name, waves: [{ id, name, enemies }], reinforcements?, rewards? }.
// Add content with: require("./data/encounters").register("id", definition)
module.exports = require("../../content/registries/createRegistry.js").createRegistry("Encounter");
