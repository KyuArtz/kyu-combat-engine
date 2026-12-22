"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { classifyRoles, analyzeRoleCoverage } = require("../simulator/roleCoverage.js");

test("role classifier detects common archetypes from role metadata", () => {
  assert.deepEqual(classifyRoles({ role: "Field Medic / Support" }).sort(), ["healer", "support"]);
  assert.deepEqual(classifyRoles({ roles: ["Guardian", "Warrior"] }).sort(), ["damage", "tank"]);
  assert.deepEqual(classifyRoles({ role: "Archivist" }), ["other"]);
});

test("role coverage reports present, missing and duplicate roles", () => {
  const roster = [{id:"a",name:"A",role:"Field Medic"},{id:"b",name:"B",role:"Guardian"},{id:"c",name:"C",role:"Mage"}];
  const ranking = [
    {rank:1,characterIds:["a","b"],winRate:.75,averageSurvival:.8,completed:4},
    {rank:2,characterIds:["a","c"],winRate:.5,averageSurvival:.6,completed:4},
    {rank:3,characterIds:["b","c"],winRate:.25,averageSurvival:.5,completed:4},
  ];
  const result = analyzeRoleCoverage(ranking,roster,4);
  assert.equal(result.teamRoleCoverage.length,3);
  assert.ok(result.teamRoleCoverage[0].present.includes("Tank"));
  assert.ok(result.teamRoleCoverage[0].missing.includes("Control"));
  assert.ok(result.roleBuckets.some(bucket => bucket.id === "healer" && bucket.teamsWithRole === 2));
  assert.match(result.interpretation,/heuristic/i);
  assert.equal("pairSignals" in result, false);
});

test("role coverage handles empty rankings and unknown character IDs", () => {
  const empty=analyzeRoleCoverage([],[],3);
  assert.equal(empty.teamRoleCoverage.length,0);
  assert.equal(empty.roleBuckets.every(bucket => bucket.teamsWithRole === 0),true);
  const unknown=analyzeRoleCoverage([{rank:1,characterIds:["missing"]}],[],1);
  assert.deepEqual(unknown.teamRoleCoverage[0].roleBuckets,["other"]);
});
