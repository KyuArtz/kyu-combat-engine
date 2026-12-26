// Legacy global enemy skill registry for the historical direct-call content adapter.
// Add content with: require("./data/enemySkills").register("id", data)
module.exports = require("../../content/registries/createRegistry.js").createRegistry("Enemy skill set");
