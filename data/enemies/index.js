// Legacy global enemy registry for the historical direct-call content adapter.
// Shape: { id, name, stats, capabilities?, skillSet?, aiPolicy?, passive?, targetSelection? }.
// Add content with: require("./data/enemies").register("id", definition)
module.exports = require("../../content/registries/createRegistry.js").createRegistry("Enemy");
