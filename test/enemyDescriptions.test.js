"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const profiles = [
  ["LOTC", require("../content/lotc/enemies/index.js")],
  ["FOD", require("../content/fod/enemies/index.js")],
];
for (const [profileName, content] of profiles) {
  test(`${profileName} enemies expose lineup descriptions`, () => {
    for (const enemy of Object.values(content.enemies)) {
      assert.ok(enemy.passive?.name?.trim(), `${enemy.name} should name its passive`);
      assert.ok(enemy.passive?.description?.trim(), `${enemy.name} should describe its passive`);
      const skillSet = content.enemySkills[enemy.skillSet];
      assert.ok(skillSet?.skills?.length, `${enemy.name} should define at least one skill`);
      for (const skill of skillSet.skills) assert.ok(skill.description?.trim(), `${enemy.name} / ${skill.name} should have a description`);
    }
  });
}