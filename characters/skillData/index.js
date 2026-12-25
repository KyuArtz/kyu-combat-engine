// Legacy global playable skill registry. Built-in profiles inject their own skill bundles.
// Declarative data interpreted by core/skillInterpreter.js; validated by core/skillDataValidation.js.
// Add content with: require("./characters/skillData").register("id", data) before createBattle.
module.exports = require("../../content/registries/createRegistry.js").createRegistry("Character skill set");
