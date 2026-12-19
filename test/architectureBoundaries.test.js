"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const sourceExtensions = new Set([".js", ".mjs"]);

function collectSourceFiles(directory) {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return collectSourceFiles(fullPath);
    return sourceExtensions.has(path.extname(entry.name)) ? [fullPath] : [];
  });
}

function relativeImports(file) {
  const source = fs.readFileSync(file, "utf8");
  const imports = [];
  const pattern = /(?:require\s*\(\s*|from\s*)["']([^"']+)["']/g;
  for (const match of source.matchAll(pattern)) {
    if (!match[1].startsWith(".")) continue;
    const resolved = path.resolve(path.dirname(file), match[1]);
    imports.push(path.relative(root, resolved).split(path.sep)[0]);
  }
  return imports;
}

function violationsFor(directory, forbiddenRoots, { ignoredFiles = [] } = {}) {
  const ignored = new Set(ignoredFiles);
  const violations = [];
  for (const file of collectSourceFiles(path.join(root, directory))) {
    const relative = path.relative(root, file).split(path.sep).join("/");
    if (ignored.has(relative)) continue;
    for (const dependency of relativeImports(file)) {
      if (forbiddenRoots.has(dependency)) violations.push(`${relative} -> ${dependency}/`);
    }
  }
  return violations;
}

test("combat core does not import adapters or tooling", () => {
  const violations = violationsFor("core", new Set([
    "ui", "simulator", "scripts", "test", "testkit",
  ]));
  assert.deepEqual(violations, []);
});

test("content definitions do not import adapters or tooling", () => {
  // The legacy LOTC launcher is an executable entry point misplaced under content/.
  // It is tracked as a migration exception and will move to adapters in a later phase.
  const violations = violationsFor("content", new Set([
    "ui", "simulator", "scripts", "test", "testkit",
  ]), { ignoredFiles: ["content/lotc/launch.js"] });
  assert.deepEqual(violations, []);
});

test("production source does not import test suites or test fixtures", () => {
  const productionRoots = ["ai", "characters", "content", "core", "data", "systems", "ui"];
  const violations = productionRoots.flatMap((directory) =>
    violationsFor(directory, new Set(["test", "testkit"])),
  );
  assert.deepEqual(violations, []);
});


test("domain modules depend only on domain modules and runtime primitives", () => {
  const violations = violationsFor("domain", new Set([
    "ai", "characters", "content", "core", "data", "systems", "ui",
    "simulator", "scripts", "test", "testkit", "adapters", "tooling",
  ]));
  assert.deepEqual(violations, []);
});

test("legacy domain module paths re-export canonical implementations", () => {
  assert.strictEqual(
    require("../characters/actorFactory"),
    require("../domain/actors/actorFactory"),
  );
  assert.strictEqual(
    require("../systems/factionAffinities"),
    require("../domain/affinities/factionAffinities"),
  );
});
