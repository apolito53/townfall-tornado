// Extended storm, pickup recovery and session lifetime. No browser required.
'use strict';
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const source=['world','sim','chase-track','intercept'].map(name=>
  readFileSync(join(__dirname,'..','src',name+'.js'),'utf8')).join('\n');
const {makeTown,StormSim,Intercept,ChaseTrack}=new Function(source+
  ';return {makeTown,StormSim,Intercept,ChaseTrack}')();
const town=makeTown(53);
const make=variant=>new Intercept(new StormSim(town),town,variant);
function tick(car,...args){
  car.tick(...args);
  car.s.events.length=0;
}
const rig=make('drive');
assert.equal(rig.limit,Infinity);
let last=rig.forecast(0);
for(let n=0;n<60*660;n++){
  const target=rig.forecast((n+1)/60);
  assert.ok(Math.hypot(target.x-last.x,target.z-last.z)<.45,'Forecast should never jump');
  last=target;
  // Plant at Maple Grove, drive clear, then play through the end of the
  // first circuit. Keep cycling the rack after the first sample.
  tick(rig,0,n<1700?1:0,n>=1700,n===842||n>5400&&n%239===0);
  if(n===1800)assert.ok(rig.samples===1&&rig.air.d>245&&rig.peak>120);
  assert.ok(!rig.result&&rig.probes.length<=3&&!rig.track.length);
  assert.ok(Number.isFinite(rig.air.wind+rig.health+rig.x+rig.z));
  assert.ok(Math.hypot(target.x-rig.s.x,target.z-rig.s.z)<8,'Radar matches the moving storm');
  if(!(n%60)){
    assert.ok(rig.goal.t>=rig.s.time-1.1);
    const contact=rig.forecast(rig.goal.t);
    assert.ok(Math.hypot(contact.x-rig.goal.x,contact.z-rig.goal.z)<6);
  }
}
assert.ok(rig.drops>100&&rig.canDrop&&rig.probes.length===3);
assert.ok(ChaseTrack.crossing(621,true).t>621);
const {s,odometer,peak,samples,recoveries}=rig,probes=rig.probes.slice();
rig.health=0;
tick(rig);
assert.equal(rig.health,100);
assert.equal(rig.recoveries,recoveries+1);
assert.ok(!rig.result&&rig.air.d>330&&rig.speed===0&&rig.steer===0);
assert.ok(s===rig.s&&rig.odometer>=odometer&&rig.odometer-odometer<.01);
assert.deepEqual([rig.peak,rig.samples,...rig.probes],[peak,samples,...probes]);
const tour=make('tour');
for(let i=0;i<18000;i++)tick(tour);
assert.equal(tour.ticks,18000);
assert.equal(tour.result,'timeout');
tour.keepDriving();tick(tour);
assert.ok(tour.free&&tour.ticks===18001&&!tour.result&&!tour.track.length&&tour.goal.t>300);
const wreck=make('quick');
for(let i=0;i<2400&&!wreck.result;i++)tick(wreck,0,i>330?1:0);
assert.equal(wreck.result,'lost');
const time=wreck.s.time;
wreck.keepDriving();tick(wreck,0,1);
assert.ok(!wreck.result&&wreck.health===100&&wreck.s.time>time&&wreck.speed>0);
console.log('Free Drive passed: full 620 s circuit plus 40 s,',rig.drops,'drops, recovery, tour timeout and both continuations.');
