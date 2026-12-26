"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { listProfiles, loadProfile } = require("../content/profiles/index.js");

function listJavaScriptFiles(directory) {
  const absoluteDirectory = path.join(__dirname, "..", directory);
  return fs.readdirSync(absoluteDirectory, { recursive: true })
    .filter((file) => file.endsWith(".js"))
    .map((file) => path.join(absoluteDirectory, file));
}

test("engine core and systems do not hard-code registered character IDs", () => {
  const characterIds = [...new Set(listProfiles().flatMap(({ id }) =>
    loadProfile(id).characterIds))];
  const escapePattern = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const characterIdLiteral = new RegExp(
    `(["'])(${characterIds.map(escapePattern).join("|")})\\1`,
    "g",
  );
  const files = ["core", "systems"].flatMap(listJavaScriptFiles);
  const violations = [];

  for (const file of files) {
    const source = fs.readFileSync(file, "utf8");
    const matches = [...source.matchAll(characterIdLiteral)].map((match) => match[2]);
    if (matches.length) {
      violations.push(`${path.relative(path.join(__dirname, ".."), file)}: ${[...new Set(matches)].join(", ")}`);
    }
  }

  assert.deepEqual(
    violations,
    [],
    "Character-specific behavior belongs in content profiles and declarative metadata.",
  );
});
