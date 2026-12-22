// Enemy skill-data registry, keyed by skillSet id (declarative data, see core/skillDataValidation.js).
// Add content with: require("./data/enemySkills").register("id", data)
module.exports = require("../../combat-core/core/registry.js").createRegistry("Enemy skill set");
