// Run with node tools/test-sim.cjs. No browser, transpiler or package install.
'use strict';
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInThisContext} = require('node:vm');

const source = ['world.js', 'sim.js'].map(file =>
  readFileSync(join(__dirname, '..', 'src', file), 'utf8')
).join('\n');
const {makeTown, StormSim} = runInThisContext(
  '(function(){\n' + source + '\nreturn {makeTown, StormSim};})()'
);
const dt = 1/60;

// This detached truck leaves the circulation on a tangent and hits the
// house. The same wind field alone cannot reach the first damage threshold.
function collisionTest(withTruck) {
  const box = (x,y,z,role) => ['box',x,y,z,3,2,3,0x805422,0,0,0,0,role];
  const truck = {kind:'car',label:'Pickup',x:-12,z:462,r:2.5,
    parts:[box(-12,1,462,'body')]};
  const house = {kind:'house',x:34,z:485,r:8,
    parts:[box(34,8,485,'roof'),box(34,4,485,'wall'),box(34,3,485,'frame')]};
  const sim = new StormSim({objects:[truck,house]});
  if (!withTruck) sim.objects[0].destroyed = true;
  sim.x = -6;
  sim.z = 467;
  sim.setLevel(1);
  for (let i=0; i<190; i++) sim.step(dt);
  assert.equal(sim.stats.vehicleHits, withTruck ? 1 : 0);
  assert.ok(withTruck ? sim.objects[1].stage >= 2 : sim.objects[1].stage === 0);
}
collisionTest(false);
collisionTest(true);

// Steering has inertia, redlines at the map edge, and cannot gain speed
// diagonally. Movement alone does not grant wind, income or a combo.
const empty = new StormSim({objects:[]});
empty.step(dt,1,-1,true);
assert.ok(empty.burst > .95 && empty.charge === 0);
for (let i=0; i<60; i++) empty.step(dt,1,-1);
assert.ok(Math.hypot(empty.vx,empty.vz) <= 23.501);
for (let i=0; i<60*110; i++) empty.step(dt,1,-1);
assert.equal(empty.charge,1);
assert.equal(empty.x,1100);
assert.equal(empty.z,-1100);
assert.equal(empty.score+empty.combo+empty.level,0);

const town = makeTown(53);
assert.ok(town.objects.length > 1500);
assert.ok(town.objects.some(o=>o.traffic));
assert.ok(town.landmarks.length >= 4);
const sim = new StormSim(town);
const capacity = sim.pool.length;
const levels = [];
const eventTypes = new Set();
let nDraw = 0;
function put(shape,x,y,z,w,h,d,color,ry=0,rx=0,rz=0,glow=0) {
  assert.ok(Number.isFinite(x+y+z+w+h+d+color+ry+rx+rz+glow),shape);
  assert.ok(w>0 && h>0 && d>0,shape);
  nDraw++;
}

// Run north past the red barn, zigzag through downtown and return to the
// suburbs. This route uses only steering and Burst, with no injected levels.
const route = [[0,-50],[130,-50],[-210,-40],[-215,15],[150,20],[153,-155],
  [-215,-155],[-205,-205],[132,-205],[110,277],[-214,285],[-215,193],
  [130,200],[-210,-23]];
let target=0, frames=0;
while (target<route.length && frames<180*60) {
  const [x,z] = route[target];
  const dx=x-sim.x, dz=z-sim.z, dist=Math.hypot(dx,dz);
  if (dist<2) { target++; continue; }
  const previous=sim.score;
  sim.step(dt,dx/dist,dz/dist,frames>60);
  assert.ok(Number.isSafeInteger(sim.score) && sim.score>=previous);
  assert.ok(sim.progress>=0 && sim.progress<=1 && sim.charge>=0 && sim.charge<=1);
  assert.ok(Math.abs(sim.x)<=1100 && Math.abs(sim.z)<=1100);
  for (const ev of sim.events) {
    eventTypes.add(ev.type);
    assert.ok(Number.isFinite(ev.x+ev.z) && ev.power>=0 && ev.power<=1);
    if (ev.type==='level') levels.push(Math.round(sim.time*10)/10);
  }
  sim.events.length = 0;
  if (frames===180) {
    assert.equal(sim.level,0);
    assert.ok(sim.objects.some(o=>o.kind==='barn' && o.destroyed));
  }
  if (frames%60===0) {
    nDraw=0;
    sim.draw(put);
    assert.ok(nDraw>0 && nDraw<30000);
    assert.equal(sim.pool.length,capacity);
  }
  frames++;
}
assert.equal(target,route.length);
assert.equal(levels.length,5);
assert.ok(levels[0]>=7 && levels[0]<=14 && levels[1]>=24 && levels[1]<=39);
assert.ok(levels[4]>=105 && levels[4]<=160);
assert.ok(sim.stats.vehicleHits>0 && sim.stats.buildings>50);
assert.equal(sim.stats.buildings,sim.objects.filter(o=>o.structural&&o.destroyed).length);
for (const type of ['car','impact','tear','crash','power','tree','level','burst']) {
  assert.ok(eventTypes.has(type),'missing '+type);
}
const reset = new StormSim(town);
assert.ok(reset.objects.every(o=>!o.destroyed && o.damage===0));
assert.equal(reset.score,0);
// Starting fully grown downtown is much harsher than building through a run.
// Exercise the full pool and verify that reuse neither changes capacity nor
// introduces non-finite transforms in the instance stream.
reset.x = reset.z = 0;
reset.setLevel(5);
let peakDebris=0;
for (let frame=0; frame<60*8; frame++) {
  reset.step(dt,Math.sin(frame/150),Math.cos(frame/130),true);
  assert.ok(reset.events.length<=160);
  reset.events.length=0;
  if (frame%15===0) {
    peakDebris=Math.max(peakDebris,reset.pool.filter(p=>p.alive).length);
    assert.equal(reset.pool.length,capacity);
    nDraw=0;
    reset.draw(put);
    assert.ok(nDraw>0 && nDraw<30000);
  }
}
assert.ok(peakDebris>capacity*.75 && reset.stats.buildings>50);
console.log('Simulation passed.', {
  peakDebris,ef1Through5Seconds:levels,runSeconds:Math.round(sim.time),score:sim.score,...sim.stats
});
