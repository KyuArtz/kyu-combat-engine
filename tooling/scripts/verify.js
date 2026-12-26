"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const vm = require("node:vm");

const root = path.resolve(__dirname, "../..");
const sourceRoots = [
  "api", "ai", "characters", "content", "combat-core", "core", "data",
  "simulator", "systems", "test", "testkit", "ui", "scripts", "tooling",
  "adapters", "application", "domain", "runtime",
];
const excludedDirs = new Set(["node_modules", ".git"]);

function collectJavaScript(dir) {
  if (!fs.existsSync(dir)) return [];
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!excludedDirs.has(entry.name)) files.push(...collectJavaScript(path.join(dir, entry.name)));
    } else if (entry.isFile() && (entry.name.endsWith(".js") || entry.name.endsWith(".mjs"))) {
      files.push(path.join(dir, entry.name));
    }
  }
  return files;
}

const files = [...new Set(sourceRoots.flatMap((name) => collectJavaScript(path.join(root, name))))];
console.log(`Syntax check: ${files.length} JavaScript files`);
for (const file of files) {
  if (file.endsWith(".mjs")) {
    const result = spawnSync(process.execPath, ["--check", file], { cwd: root, stdio: "inherit" });
    if (result.error) {
      console.error(result.error.message);
      process.exit(1);
    }
    if (result.status !== 0) {
      console.error(`Syntax check failed: ${path.relative(root, file)}`);
      process.exit(1);
    }
    continue;
  }

  try {
    new vm.Script(fs.readFileSync(file, "utf8"), { filename: path.relative(root, file) });
  } catch (error) {
    console.error(`Syntax check failed: ${path.relative(root, file)}`);
    console.error(error.message);
    process.exit(1);
  }
}
console.log("All JavaScript syntax checks passed.");
