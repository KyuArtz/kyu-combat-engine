// Enemy definition registry, keyed by enemy id.
// Shape: { id, name, stats, capabilities?, skillSet?, aiPolicy?, passive?, targetSelection? }.
// Add content with: require("./data/enemies").register("id", definition)
module.exports = require("../../combat-core/core/registry.js").createRegistry("Enemy");
