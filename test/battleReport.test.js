const test = require('node:test');
const assert = require('node:assert/strict');
const { createBattleReport } = require('../core/battleReport');

test('battle report aggregates damage, healing, skill use, KOs and outcome', () => {
  const events=[
    {type:'TurnStarted',actorId:'a',side:'ally',round:1},
    {type:'SkillUsed',actorId:'a',skillKey:'burst',round:1},
    {type:'DamageApplied',sourceId:'a',sourceSide:'ally',targetId:'b',hpLoss:80,absorbedAmount:20,round:1},
    {type:'Healed',targetId:'a',requestedAmount:30,healed:25,round:1},
    {type:'ActorDied',actorId:'b',side:'enemy',round:2},
    {type:'BattleEnded',result:'victory',round:2},
  ];
  const report=createBattleReport(events);
  assert.equal(report.outcome,'victory');assert.equal(report.rounds,2);assert.equal(report.actors.find(x=>x.actorId==='a').damageDealt,100);
  assert.equal(report.actors.find(x=>x.actorId==='a').healingGiven,25);assert.equal(report.actors.find(x=>x.actorId==='a').skillsUsed,1);
  assert.equal(report.actors.find(x=>x.actorId==='b').kOs,1);
});
test('empty report and malformed events are safe',()=>{assert.deepEqual(createBattleReport([]).actors,[]);assert.equal(createBattleReport([null,{}, {type:4}]).eventCount,0);});
test('skill totals are counted and ordered',()=>{const r=createBattleReport([{type:'SkillUsed',actorId:'a',skillKey:'x'},{type:'SkillUsed',actorId:'a',skillKey:'x'},{type:'SkillUsed',actorId:'b',skillKey:'y'}]);assert.equal(r.skills[0].uses,2);});
