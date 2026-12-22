// Enemy AI policy registry, keyed by policy id. "basicOnly" is the engine fallback.
// Add content with: require("./data/enemyAI").register("id", policy)
const registry = require("../../combat-core/core/registry.js").createRegistry("Enemy AI policy");
registry.register("basicOnly", require("./basicOnly.js"));
module.exports = registry;
