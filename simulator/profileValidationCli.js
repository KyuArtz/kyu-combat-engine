"use strict";
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const target = path.resolve(__dirname, "../tooling/simulator/profileValidationCli.js");
if (require.main === module) { const result = spawnSync(process.execPath, [target, ...process.argv.slice(2)], { stdio: "inherit" }); process.exit(result.status === null ? 1 : result.status); }
module.exports = require(target);
