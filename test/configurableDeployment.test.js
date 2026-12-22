'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const net = require('node:net');
const path = require('node:path');
const { fetchUiStyles } = require('./helpers/uiStyles.js');
async function freePort(){const probe=net.createServer();await new Promise((resolve,reject)=>probe.listen(0,'127.0.0.1',resolve).once('error',reject));const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));return port;}
async function waitForState(base){for(let i=0;i<60;i++){const state=await(await fetch(`${base}/api/state`)).json();if(state.player&&state.player.active)return state;await new Promise(resolve=>setTimeout(resolve,25));}throw new Error('Battle state did not become available.');}
test('web deployment accepts configurable active and reserve slots up to five total',async(t)=>{
 const port=await freePort(),root=path.resolve(__dirname,'..');const child=spawn(process.execPath,['ui/web/server.js'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});t.after(()=>{if(!child.killed)child.kill('SIGTERM');});const base=`http://127.0.0.1:${port}`;let ready=false;
 for(let i=0;i<60;i++){if(child.exitCode!==null)throw new Error(`Server exited ${child.exitCode}`);try{if((await fetch(`${base}/api/characters`)).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,50));}assert.equal(ready,true);
 const roster=await(await fetch(`${base}/api/characters`)).json();
 async function deploy(count,active,reserve){const response=await fetch(`${base}/api/start`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({party:roster.slice(0,count).map(c=>c.id),activeCount:active,reserveCount:reserve,seed:123})});assert.equal(response.status,200,await response.text());return waitForState(base);}
 let state=await deploy(5,4,1);assert.equal(state.player.active.length,4);assert.equal(state.player.reserve.length,1);
 await fetch(`${base}/api/reset`,{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
 state=await deploy(5,5,0);assert.equal(state.player.active.length,5);assert.equal(state.player.reserve.length,0);
 await fetch(`${base}/api/reset`,{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
 const invalid=await fetch(`${base}/api/start`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({party:roster.slice(0,6).map(c=>c.id),activeCount:3,reserveCount:3,seed:123})});assert.equal(invalid.status,422);
 const html=await(await fetch(`${base}/`)).text(),app=(await(await fetch(`${base}/app.mjs`)).text()+await(await fetch(`${base}/modules/deployment.mjs`)).text()).replace(/ctx\./g,''),css=await fetchUiStyles(base);assert.match(html,/id="active-slots"/);assert.match(html,/id="reserve-slots"/);assert.match(app,/function totalSlots\(\)/);assert.match(app,/activeCount:\s*activeSlots\(\)\s*,\s*reserveCount:\s*reserveSlots\(\)/);assert.match(css,/\.deployment-config\s*\{\s*display:\s*grid/);
});
