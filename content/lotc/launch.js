"use strict";

// Legacy executable path. The actual application entry point lives under
// application/launchers so content modules do not own terminal startup.
const { spawnSync } = require("node:child_process");
const path = require("node:path");

const target = path.resolve(__dirname, "../../application/launchers/lotcTerminal.js");

if (require.main === module) {
  const result = spawnSync(process.execPath, [target, ...process.argv.slice(2)], {
    stdio: "inherit",
    env: process.env,
  });
  process.exitCode = result.status === null ? 1 : result.status;
}

module.exports = { target };
