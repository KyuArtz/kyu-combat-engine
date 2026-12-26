"use strict";

const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "../..");
const env = { ...process.env };
for (const key of Object.keys(env)) {
  if (key.toLowerCase().startsWith("npm_")) delete env[key];
}

function run(label, args) {
  console.log(`\n[verify] ${label}`);
  const result = spawnSync(process.execPath, args, {
    cwd: root,
    env,
    stdio: "inherit",
  });
  if (result.error) {
    console.error(`[verify] ${label} could not start: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(`[verify] ${label} failed${result.signal ? ` (${result.signal})` : ` with exit code ${result.status}`}.`);
    process.exit(result.status || 1);
  }
}

run("JavaScript syntax", ["tooling/scripts/verify.js", "--syntax-only"]);
run("Regression tests", ["--test", "--test-concurrency=1", "--test-reporter=spec"]);
run("Profile validation", ["tooling/simulator/profileValidationCli.js"]);
console.log("\n[verify] All verification stages passed.");
