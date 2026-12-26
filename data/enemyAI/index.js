// Legacy global enemy-policy registry. Built-in profiles own their policy catalogs.
// Add content with: require("./data/enemyAI").register("id", policy)
const registry = require("../../content/registries/createRegistry.js").createRegistry("Enemy AI policy");
registry.register("basicOnly", require("./basicOnly.js"));
module.exports = registry;
