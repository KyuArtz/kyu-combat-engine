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
  const violations = violationsFor("combat-core", new Set([
    "ui", "simulator", "scripts", "test", "testkit", "adapters", "tooling",
  ]));
  assert.deepEqual(violations, []);
});

test("content definitions do not import adapters or tooling", () => {
  const violations = violationsFor("content", new Set([
    "ui", "simulator", "scripts", "test", "testkit", "adapters", "tooling",
  ]));
  assert.deepEqual(violations, []);
});

test("production source does not import test suites or test fixtures", () => {
  const productionRoots = ["ai", "characters", "content", "combat-core", "data", "ui", "tooling"];
  const violations = productionRoots.flatMap((directory) =>
    violationsFor(directory, new Set(["test", "testkit"])),
  );
  assert.deepEqual(violations, []);
});


test("domain modules depend only on domain modules and runtime primitives", () => {
  const violations = violationsFor("domain", new Set([
    "ai", "characters", "content", "combat-core", "data", "systems", "ui",
    "simulator", "scripts", "test", "testkit", "adapters", "tooling",
  ]));
  assert.deepEqual(violations, []);
});

test("legacy domain module paths re-export canonical implementations", () => {
  assert.strictEqual(
    require("../characters/actorFactory.js"),
    require("../domain/actors/actorFactory.js"),
  );
  assert.strictEqual(
    require("../systems/factionAffinities"),
    require("../domain/affinities/factionAffinities.js"),
  );
});


test("production content composition imports focused handler modules, not the legacy runtime facade", () => {
  const productionFiles = [
    path.join(root, "content", "profiles", "fod.js"),
    path.join(root, "content", "lotc", "index.js"),
  ];
  const legacyFacadeImports = productionFiles.filter((file) =>
    relativeImports(file).some((dependency) => dependency === "content"),
  ).filter((file) => fs.readFileSync(file, "utf8").includes("shared/runtime"));
  assert.deepEqual(legacyFacadeImports, []);
  assert.deepEqual(
    require("../content/shared/runtime.js"),
    {
      ...require("../content/shared/effectHandlers.js"),
      ...require("../content/shared/passiveHandlers.js"),
      ...require("../content/shared/summonHandlers.js"),
    },
  );
});


test("LOTC character passive handlers are profile-owned", () => {
  const lotcPassives = require("../content/lotc/passives.js");
  const legacyPassives = require("../content/shared/passiveHandlers.js");
  assert.deepEqual(Object.keys(lotcPassives), ["createLotcPassiveHandlers"]);
  assert.strictEqual(legacyPassives.createLotcPassiveHandlers, lotcPassives.createLotcPassiveHandlers);
  const sharedSource = fs.readFileSync(path.join(root, "content", "shared", "passiveHandlers.js"), "utf8");
  assert.match(sharedSource, /Backwards-compatible facade/);
  assert.doesNotMatch(sharedSource, /function\s+(?:sharedPassive|createSharedPassiveHandlers)/);
  assert.strictEqual(legacyPassives.createSharedPassiveHandlers, lotcPassives.createLotcPassiveHandlers);
  const lotcComposition = fs.readFileSync(path.join(root, "application", "profiles", "lotc.js"), "utf8");
  assert.match(lotcComposition, /createLotcPassiveHandlers/);
  assert.doesNotMatch(lotcComposition, /createSharedPassiveHandlers/);
});


test("LOTC actor-specific effect rules are profile-owned", () => {
  const sharedSource = fs.readFileSync(path.join(root, "content", "shared", "effectHandlers.js"), "utf8");
  const lotcRulesSource = fs.readFileSync(path.join(root, "content", "lotc", "effectRules.js"), "utf8");
  assert.doesNotMatch(sharedSource, /actor\.id\s*===\s*["'][a-z0-9_-]+["']/i);
  assert.doesNotMatch(sharedSource, /run\.actor\.id\s*===\s*["'][a-z0-9_-]+["']/i);
  for (const id of ["feya", "zion", "shelain", "zenyxia", "evany", "lunara", "floribeth", "elaine", "blessica"]) {
    assert.match(lotcRulesSource, new RegExp(`\\b${id}\\b`));
  }
  const lotcComposition = fs.readFileSync(path.join(root, "application", "profiles", "lotc.js"), "utf8");
  assert.match(lotcComposition, /createLotcEffectRules/);
  assert.match(lotcComposition, /profileEffectRules/);
});


test("summon lifecycle is separated from passive event orchestration", () => {
  const passiveRuntime = fs.readFileSync(path.join(root, "combat-core", "systems", "passives", "runtime.js"), "utf8");
  const summonLifecycle = fs.readFileSync(path.join(root, "combat-core", "systems", "summons", "lifecycle.js"), "utf8");
  assert.match(passiveRuntime, /createSummonLifecycle/);
  assert.doesNotMatch(passiveRuntime, /function\s+(?:advanceOwnedSummons|summonTurn|summonDestroyed|dismissOwnedSummons)\s*\(/);
  for (const method of ["advanceOwnedSummons", "summonTurn", "summonDestroyed", "dismissOwnedSummons"]) {
    assert.match(summonLifecycle, new RegExp(`function\\s+${method}\\s*\\(`));
  }
});

test("LOTC summon handlers are profile-owned with a legacy compatibility facade", () => {
  const lotcSummons = require("../content/lotc/summons.js");
  const legacySummons = require("../content/shared/summonHandlers.js");
  assert.deepEqual(Object.keys(lotcSummons), ["createLotcSummonHandlers"]);
  assert.strictEqual(legacySummons.createSharedSummonHandlers, lotcSummons.createLotcSummonHandlers);
  const sharedSource = fs.readFileSync(path.join(root, "content", "shared", "summonHandlers.js"), "utf8");
  assert.match(sharedSource, /Backwards-compatible alias/);
  assert.doesNotMatch(sharedSource, /lotcTreantStrike\s*\(/);
  const lotcComposition = fs.readFileSync(path.join(root, "application", "profiles", "lotc.js"), "utf8");
  assert.match(lotcComposition, /createLotcSummonHandlers/);
  assert.doesNotMatch(lotcComposition, /createSharedSummonHandlers/);
});

test("systems and AI consume shared runtime contracts without depending on core compatibility paths", () => {
  const violations = ["combat-core/systems", "combat-core/ai"].flatMap((directory) =>
    collectSourceFiles(path.join(root, directory)).flatMap((file) => {
      const relative = path.relative(root, file).split(path.sep).join("/");
      const source = fs.readFileSync(file, "utf8");
      return /require\s*\(\s*["'][^"']*(?:^|\/)core\/(?:combatEvents|skillMessages)["']\s*\)/.test(source)
        ? [relative]
        : [];
    }),
  );
  assert.deepEqual(violations, []);
  assert.strictEqual(require("../core/combatEvents"), require("../runtime/combatEvents.js"));
  assert.strictEqual(require("../core/skillMessages"), require("../runtime/skillMessages.js"));
});

test("AI consumes the runtime decision-view contract instead of importing core", () => {
  const source = fs.readFileSync(path.join(root, "combat-core/ai/enemyAI.js"), "utf8");
  assert.match(source, /runtime\/decisionView/);
  assert.doesNotMatch(source, /(?:^|\/)core\/turnView/);
});

test("canonical tooling and adapter implementations exist outside legacy paths", () => {
  for (const file of [
    "tooling/simulator/profileBatch.js",
    "tooling/simulator/replay.js",
    "tooling/scripts/verify.js",
    "tooling/scripts/portraits.js",
    "adapters/terminal/terminal.js",
    "adapters/browser/server.js",
    "domain/stats/statDefinitions.js",
    "domain/stats/damageIdentities.js",
  ]) assert.equal(fs.existsSync(path.join(root, file)), true, `${file} should exist`);
});

test("systems and AI do not depend on combat orchestration modules", () => {
  const violations = ["combat-core/systems", "combat-core/ai"].flatMap((directory) =>
    collectSourceFiles(path.join(root, directory)).flatMap((file) => {
      const relative = path.relative(root, file).split(path.sep).join("/");
      const source = fs.readFileSync(file, "utf8");
      return /require\s*\(\s*["'][^"']*(?:^|\/)core\//.test(source) ? [relative] : [];
    }),
  );
  assert.deepEqual(violations, []);
});

test("combat core implementations live under combat-core and legacy roots are facades", () => {
  for (const file of ["combat-core/core/battle.js", "combat-core/core/turnEngine.js", "combat-core/systems/damage.js", "combat-core/systems/statusEffects.js", "combat-core/ai/enemyAI.js"]) {
    assert.equal(fs.existsSync(path.join(root, file)), true, `${file} should exist`);
  }
  assert.equal(typeof require("../core/battle.js").createBattle, "function");
  assert.match(fs.readFileSync(path.join(root, "core/battle.js"), "utf8"), /createDefaultBattleContentPort/);
  assert.strictEqual(require("../systems/damage.js"), require("../combat-core/systems/damage.js"));
  assert.strictEqual(require("../ai/enemyAI.js"), require("../combat-core/ai/enemyAI.js"));
});

test("profile battle factories are composed in the application layer", () => {
  const lotcContent = fs.readFileSync(path.join(root, "content/lotc/index.js"), "utf8");
  const fodContent = fs.readFileSync(path.join(root, "content/profiles/fod.js"), "utf8");
  assert.match(lotcContent, /application\/profiles\/lotc/);
  assert.match(fodContent, /application\/profiles\/fod/);
  for (const file of ["application/profiles/lotc.js", "application/profiles/fod.js"]) {
    const source = fs.readFileSync(path.join(root, file), "utf8");
    assert.match(source, /createBattle\(/);
  }
});


test("runtime primitives do not import core orchestration modules", () => {
  const violations = collectSourceFiles(path.join(root, "runtime")).flatMap((file) => {
    const relative = path.relative(root, file).split(path.sep).join("/");
    const source = fs.readFileSync(file, "utf8");
    return /require\s*\(\s*["'][^"']*(?:^|\/)core\//.test(source) ? [relative] : [];
  });
  assert.deepEqual(violations, []);
});


test("generic authored-content registries live under content and legacy paths are facades", () => {
  const canonical = require("../content/registries/createRegistry.js");
  assert.strictEqual(require("../combat-core/core/registry.js"), canonical);
  assert.strictEqual(require("../core/registry.js"), canonical);
  assert.strictEqual(
    require("../data/enemyAI/basicOnly.js"),
    require("../content/shared/enemyPolicies/basicOnly.js"),
  );
  assert.strictEqual(
    require("../data/trainingOpponents.js"),
    require("../content/shared/trainingOpponents.js"),
  );

  for (const file of [
    "data/enemies/index.js",
    "data/enemySkills/index.js",
    "data/enemyAI/index.js",
    "data/encounters/index.js",
    "characters/skillData/index.js",
  ]) {
    assert.doesNotMatch(fs.readFileSync(path.join(root, file), "utf8"), /combat-core\/core\/registry/);
  }
});

test("built-in profile content no longer registers into global legacy skill or faction registries", () => {
  const lotcSource = fs.readFileSync(path.join(root, "content/lotc/index.js"), "utf8");
  const lotcApplication = fs.readFileSync(path.join(root, "application/profiles/lotc.js"), "utf8");
  const fodApplication = fs.readFileSync(path.join(root, "application/profiles/fod.js"), "utf8");
  assert.doesNotMatch(lotcSource, /characters\/skillData/);
  assert.doesNotMatch(lotcApplication, /registerLotcRoster/);
  assert.match(lotcApplication, /characterSkillData:\s*lotc\.skillData/);
  assert.match(lotcApplication, /createPlayableRoster:\s*lotc\.createPlayableRoster/);
  assert.match(fodApplication, /createPlayableRoster:\s*fod\.createPlayableRoster/);
});

test("profile battle composition uses the content skill builder instead of the legacy character registry", () => {
  const source = fs.readFileSync(path.join(root, "application/profiles/lotc.js"), "utf8");
  assert.match(source, /content\/shared\/skillContent/);
  assert.doesNotMatch(source, /characters\/skills/);
  assert.equal(typeof require("../content/shared/skillContent.js").createSkillContent, "function");
});


test("Phase G makes the browser Combat Lab the default and retires terminal battle launchers", () => {
  const packageJson = require("../package.json");
  assert.equal(packageJson.scripts.start, "node adapters/browser/server.js");
  assert.equal(packageJson.scripts.lotc, undefined);
  assert.equal(packageJson.scripts.stress, "node tooling/simulator/cli.js");
  assert.equal(packageJson.scripts["benchmark:encounters"], "node tooling/simulator/encounterBenchmark.js");
  assert.equal(fs.existsSync(path.join(root, "application/launchers/lotcTerminal.js")), false);
  assert.equal(fs.existsSync(path.join(root, "content/lotc/launch.js")), false);
  assert.match(fs.readFileSync(path.join(root, "index.js"), "utf8"), /adapters\/browser\/server\.js/);
  assert.deepEqual(violationsFor("tooling", new Set(["test", "testkit"])), []);
  assert.deepEqual(violationsFor("adapters/terminal", new Set([
    "characters", "content", "data", "application", "simulator", "scripts", "tooling", "test", "testkit",
  ])), []);
});

test("terminal deployment selector consumes injected profile preview data, not global registries", () => {
  const source = fs.readFileSync(path.join(root, "adapters/terminal/deploymentSelection.js"), "utf8");
  assert.doesNotMatch(source, /characters\/roster/);
  const selector = require("../adapters/terminal/deploymentSelection.js");
  assert.equal(typeof selector.createDeploymentSelector, "function");
  const lotc = require("../content/lotc/index.js");
  const actor = lotc.createLotcActor(lotc.lotcCharacterIds[0]);
  const preview = lotc.getCharacterPreview(actor);
  assert.ok(preview.skills.length > 0);
  assert.equal(preview.name, actor.name);

  const fod = require("../content/profiles/fod.js");
  const fodActor = fod.createActor(fod.characterIds[0]);
  const fodPreview = fod.getCharacterPreview(fodActor);
  assert.ok(fodPreview.skills.length > 0);
  assert.equal(fodPreview.name, fodActor.name);
});

test("testkit paths remain test-facing compatibility exports for tooling helpers", () => {
  assert.strictEqual(require("../testkit/headless.js"), require("../tooling/simulator/headless.js"));
  assert.strictEqual(require("../testkit/testActors.js"), require("../tooling/simulator/syntheticActors.js"));
});
