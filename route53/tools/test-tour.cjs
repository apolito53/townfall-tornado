// Drive the Field Tour from spawn using keyboard inputs at 60 Hz.
'use strict';
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInThisContext}=require('node:vm');
const source=['world','sim','chase-track','intercept'].map(name=>
  readFileSync(join(__dirname,'..','src',name+'.js'),'utf8')).join('\n');
const {makeTown,StormSim,Intercept}=runInThisContext(
  '(function(){'+source+';return {makeTown,StormSim,Intercept};})()');
const town=makeTown(53),inputs=[];
const make=()=>new Intercept(new StormSim(town),town,'tour');
const tick=(rig,cmd)=>{rig.tick(...cmd);rig.s.events.length=0};
const a=make();
function hold(frames,keys,drop=false){
  // Space is the handbrake. Tap E once at the start of a deployment.
  const down=k=>keys.includes(k);
  for(let i=0;i<frames&&!a.result;i++){
    const cmd=[down('D')-down('A'),down('W')-down('S'),down(' '),drop&&i===0,true];
    inputs.push(cmd);tick(a,cmd);
  }
}
assert.equal(a.limit,300);
assert.equal(a.stage,'probe');
// Three bad drops south of town. The fourth should replace the oldest.
for(let i=0;i<3;i++)hold(60,'W',true);
hold(645,'W');
const missed=a.probes.slice();
assert.equal(missed.length,3);
hold(681,'W',true);
assert.deepEqual(a.probes.slice(0,2),missed.slice(1));
assert.equal(a.stage,'relay');
assert.equal(a.first,a.winner);
// Stop downtown, roll forward to interrupt the upload, then park again.
hold(180,' ');
assert.ok(a.upload>0&&a.upload<180);
hold(60,'W');
assert.equal(a.upload,0);
hold(560,' ');
assert.equal(a.stage,'strong');
assert.ok(a.health===100&&a.remaining===3&&!a.probes.length);
// Plant at the next intersection. Three-point turn, then south on 53.
hold(255,'W');hold(105,' ');hold(1,' ',true);
hold(60,'AW');hold(40,'A ');hold(100,'DS');hold(40,'D ');hold(85,'AW');
hold(1250,'W');
assert.equal(a.stage,'home');
assert.ok(a.winner!==a.first&&a.samples===2);
assert.equal(a.result,'clear');
assert.ok(a.health>0&&a.air.d>=245&&Math.hypot(a.x+40,a.z-471)<=32);
function state({ticks,x,z,heading,health,stage,first,probes,track,s,result}){
  return [ticks,x,z,heading,health,stage,first,probes,track,s.stats,result];
}
// Independently count eligible ticks up to each transition on replay.
const b=make(),readings={probe:0,strong:0};
let parked=0;
for(const input of inputs){
  const stage=b.stage;
  tick(b,input);
  if(stage==='relay'){
    parked=Math.hypot(b.x+40,b.z+86)<=32&&Math.abs(b.speed)<=1.8?parked+1:0;
    assert.equal(b.upload,parked);
  }else if(stage==='probe'||stage==='strong'){
    const p=b.probes.at(-1);
    if(p&&p.wind>=(stage==='probe'?75:100))readings[stage]++;
  }
}
assert.equal(parked,180);
assert.deepEqual(readings,{probe:120,strong:120});
assert.deepEqual(state(b),state(a),'Replaying the same tour must reproduce the drive and both readings');
console.log('Field Tour passed:',a.ticks,'ticks,',a.first.peak,'and',a.winner.peak,'mph,',Math.round(a.air.d),'m clear. Rack, relay and replay passed.');
