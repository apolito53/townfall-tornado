// Run from any directory with node route53/tools/test-chaser.cjs.
'use strict';
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInThisContext}=require('node:vm');
const source=['world','sim','chase-track','intercept','truck'].map(name=>
  readFileSync(join(__dirname,'..','src',name+'.js'),'utf8')).join('\n');
const {makeTown,StormSim,Intercept,truckView,drawRig}=runInThisContext(
  '(function(){'+source+';return {makeTown,StormSim,Intercept,truckView,drawRig};})()');
const town=makeTown(53);
const make=()=>new Intercept(new StormSim(town),town);
const tick=(a,...input)=>{a.tick(...input);a.s.events.length=0};
function pose(a){
  const {s,x,z,health,speed,peak,probes,result}=a;
  return [s.time,s.x,s.z,s.level,s.stats,x,z,health,speed,peak,probes,result];
}
const a=make(),inputs=[];
const seen=new Set();
let crosswind=0;
while(!a.result&&inputs.length<5400){
  const deploy=a.ready&&a.distance<22&&!a.probes.length;
  const cmd=[0,1,false,deploy];
  inputs.push(cmd);tick(a,...cmd);
  seen.add(a.s.level);crosswind=Math.max(crosswind,Math.abs(a.cross));
  if(a.data&&!a.result)assert.ok(a.air.d<245);
}
assert.equal(a.result,'clear');
assert.ok(a.air.d>=245&&a.health>0&&a.remaining===2&&a.peak>120&&a.winner.sample>=120);
assert.ok(crosswind>25&&Math.abs(a.x+38.12)>.25);
assert.ok(a.s.stats.buildings>0&&a.s.stats.cars>0);
const b=make();
for(const [i,input] of inputs.entries()){
  if(i%41===0){
    const cam=truckView(b,i%2===0,i%3===0,Math.sin(i)*3,false,i%5===0,i%4<2?1.25:-.95);
    assert.ok(cam.eye.concat(cam.aim).every(Number.isFinite));
    assert.ok(cam.eye[1]>0,'Free look stays above ground');
    drawRig((shape,...part)=>assert.ok(part.slice(0,11).every(Number.isFinite)),b,i%2===0);
    b.wiping=!b.wiping;
  }
  tick(b,...input);
}
assert.deepEqual(pose(a),pose(b),'Replay must survive independent camera and wiper controls');
const failed=make();
for(let i=0;i<5400&&!failed.result;i++){
  tick(failed,0,0,false,i===0||i===4||i===61||i===121||i===188);
  seen.add(failed.s.level);
  if(i===10)assert.equal(failed.remaining,2);
}
assert.equal(failed.remaining,0);assert.equal(failed.result,'timeout');
assert.equal(failed.data,false);assert.equal(failed.ticks,5400);
assert.deepEqual([...seen].sort(),[2,3,4]);
const wreck=make();
for(let i=0;i<2400&&!wreck.result;i++)tick(wreck,0,i>330?1:0);
assert.equal(wreck.result,'lost');assert.equal(wreck.health,0);
const turn=make();
for(let i=0;i<166;i++)tick(turn,1,1);
assert.ok(turn.heading>.7&&turn.x>-34&&turn.offroad);
for(let i=0;i<120;i++)tick(turn,0,0,true);
assert.ok(Math.abs(turn.speed)<.15);
for(let i=0;i<60;i++)tick(turn,0,-1);
assert.ok(turn.speed<0);
// Identical highway inputs, 200 ms of steering followed by 1.5 s hands off.
// A tap trims the lane, a held turn can still take us off the road.
function nudge(assist,dir=1,frames=12){
  const m=make();m.speed=31;
  for(let i=0;i<frames+90;i++)tick(m,i<frames?dir:0,1,false,false,assist);
  return m;
}
for(const dir of [-1,1]){
  const trim=nudge(true,dir),travel=(trim.x+38.12)*dir;
  assert.ok(travel>.2&&travel<.9&&Math.abs(trim.heading)<.001,'Tap and settle in lane');
  assert.ok(Math.abs(nudge(false,dir).heading)>.02,'Manual steering preserves heading');
}
assert.ok(nudge(true,1,60).offroad,'A held turn overrides road assist');
const field=make();
field.x=32;field.speed=20;field.heading=.075;
for(let i=0;i<20;i++)tick(field);
assert.ok(field.offroad&&Math.abs(field.heading-.075)<1e-6,'No straightening in fields');
const junction=make();
junction.x=-40;junction.z=409;junction.heading=Math.PI/2+.04;junction.speed=10;
for(let i=0;i<20;i++)tick(junction);
assert.ok(Math.abs(junction.heading-Math.PI/2)<.02,'Follow the east-west axis through a junction');
const stopping=make();stopping.speed=30;
for(let i=0;i<160&&stopping.speed>.05;i++)tick(stopping,0,-1);
for(let i=0;i<14;i++)tick(stopping,0,-1);
assert.ok(Math.abs(stopping.speed)<.05,'Braking has a pause at rest');
for(let i=0;i<28;i++)tick(stopping,0,-1);
assert.ok(stopping.speed<-1,'Holding the brake selects reverse');
const backing=make();
for(let i=0;i<8;i++)tick(backing,-1,-1);
assert.ok(backing.speed<-.4&&backing.heading>0,'Backing up from rest is immediate');
const collision=make();
const obstacle=collision.solids.find(o=>o.kind==='barn'&&o.z===449);
collision.x=obstacle.x;collision.z=obstacle.z+obstacle.r*.94+1.3;collision.speed=27;
tick(collision,0,1);
assert.ok(collision.health<90&&collision.speed<0,'Truck must rebound from the live barn');
const debris=make();
Object.assign(debris.s.pool[0],{alive:true,ttl:4,x:debris.x,y:1,z:debris.z,type:1,radius:1.5});
tick(debris);
assert.ok(debris.health<75,'Airborne car must damage the pickup');
const intercept=make();
const centre=Intercept.wind(intercept.s,intercept.s.x,intercept.s.z);
assert.ok(centre.wind>120&&Number.isFinite(centre.x+centre.z));
assert.equal(new StormSim(town).objects.filter(o=>o.traffic&&o.destroyed).length,0);
console.log('Chaser passed:',inputs.length,'ticks,',a.peak,'mph,',Math.round(a.air.d),'m clear. Replay, timeout, lost truck, wind, steering, traffic isolation and impacts passed.');
