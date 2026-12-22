// Playable character skill-data registry, keyed by skillSet id (usually the character id).
// Declarative data interpreted by core/skillInterpreter.js; validated by core/skillDataValidation.js.
// Add content with: require("./characters/skillData").register("id", data) before createBattle.
module.exports = require("../../combat-core/core/registry.js").createRegistry("Character skill set");
