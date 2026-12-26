"use strict";

// Backwards-compatible facade. New composition code should import the focused modules.
module.exports = {
  ...require("./effectHandlers.js"),
  ...require("./passiveHandlers.js"),
  ...require("./summonHandlers.js"),
};
