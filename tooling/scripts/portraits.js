"use strict";
// Cross-platform launcher so `npm run portraits` works wherever Python 3 is installed.
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const script = path.join(__dirname, "build_portraits.py");
const candidates = process.platform === "win32"
  ? [["py", ["-3"]], ["python", []], ["python3", []]]
  : [["python3", []], ["python", []]];

for (const [command, prefix] of candidates) {
  const result = spawnSync(command, [...prefix, script, ...process.argv.slice(2)], { stdio: "inherit" });
  if (result.error && result.error.code === "ENOENT") continue;
  process.exit(result.status === null ? 1 : result.status);
}
console.error("Python 3 was not found. Install Python 3, then run: pip install pillow");
process.exit(1);
