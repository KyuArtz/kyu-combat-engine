'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { heal } = require('../systems/damageApplication');

test('healing never reduces HP when temporary max-HP bonuses have expired', () => {
  const actor = { alive: true, hp: 1120, stats: { HP: 1000 }, shields: [{ value: 180, turns: 2 }] };
  const healed = heal(actor, 120);
  assert.equal(healed, 0);
  assert.equal(actor.hp, 1120);
  assert.equal(actor.shields[0].value, 180);
});

test('healing restores missing HP without affecting shield values', () => {
  const actor = { alive: true, hp: 700, stats: { HP: 1000 }, shields: [{ value: 180, turns: 2 }] };
  const healed = heal(actor, 200);
  assert.equal(healed, 200);
  assert.equal(actor.hp, 900);
  assert.equal(actor.shields[0].value, 180);
});

test('healing at maximum HP is a no-op', () => {
  const actor = { alive: true, hp: 1000, stats: { HP: 1000 }, shields: [] };
  assert.equal(heal(actor, 200), 0);
  assert.equal(actor.hp, 1000);
});
