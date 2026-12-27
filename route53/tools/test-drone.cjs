// Flight controller tests on the actual county and 60 Hz storm clock.
'use strict';
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const source=['world','sim','chase-track','intercept','drone'].map(name=>
  readFileSync(join(__dirname,'..','src',name+'.js'),'utf8')).join('\n');
const {makeTown,StormSim,Intercept,ScoutDrone}=new Function(source+
  ';return {makeTown,StormSim,Intercept,ScoutDrone}')();
const town=makeTown(53);
const rig=new Intercept(new StormSim(town),town,'drive');
const steps=(d,n,...input)=>{for(let i=0;i<n;i++)d.tick(...input)};
const near=(value,expected,margin=.001)=>assert.ok(Math.abs(value-expected)<margin,
  value+' should be within '+margin+' of '+expected);
function place(x,z,y=2.4,yaw=0){
  const d=new ScoutDrone(rig);
  d.look(yaw-d.yaw,-d.pitch);
  return Object.assign(d,{x,y,z,launching:false});
}
const takeoff=new ScoutDrone(rig);
assert.ok(takeoff.tracking&&takeoff.y>3.6&&takeoff.y<5);
near(takeoff.yaw,Math.atan2(rig.s.x-rig.x,rig.z-rig.s.z));
assert.ok(takeoff.pitch>0&&takeoff.pitch<.25);
steps(takeoff,180);
near(takeoff.y,14,.02);near(takeoff.vy,0);
const {x,z}=takeoff;
rig.x+=100;rig.z+=50;
steps(takeoff,120);
near(takeoff.x,x);near(takeoff.z,z);
rig.x=x;rig.z=z;
const override=new ScoutDrone(rig);
steps(override,160,0,0,-1);
assert.ok(override.y>3.6&&override.y<5,'Descend cancels launch but respects the mast');

takeoff.look(.7,-.35);
const {yaw,pitch}=takeoff;
assert.ok(!takeoff.tracking);
steps(takeoff,240);
assert.deepEqual([takeoff.yaw,takeoff.pitch],[yaw,pitch]);
takeoff.toggleTrack();
takeoff.tick();
assert.ok(takeoff.tracking&&takeoff.yaw<yaw&&takeoff.yaw>yaw-.04&&takeoff.pitch>pitch);
steps(takeoff,120);near(takeoff.yaw,Math.atan2(rig.s.x-x,z-rig.s.z));
takeoff.toggleTrack();assert.ok(!takeoff.tracking);

// Camera-relative planar motion even looking almost straight down.
const turn=place(700,620,40,Math.PI/2);
turn.look(0,-4);
steps(turn,140,0,1);
assert.ok(turn.vx>37&&turn.x>750);near(turn.vz,0);near(turn.y,40);
steps(turn,120,1,0);
assert.ok(turn.vz>37&&Math.abs(turn.vx)<.1);
steps(turn,120,1,1);
near(Math.hypot(turn.vx,turn.vz),38,.1);
const stop=[turn.x,turn.z];
steps(turn,90);
assert.ok(Math.hypot(turn.vx,turn.vz)<.01&&Math.hypot(turn.x-stop[0],turn.z-stop[1])<15);
const trim=place(700,620,14);
steps(trim,8,.3,0);
assert.ok(trim.view(false).roll>0);
steps(trim,90);
assert.ok(trim.x>700&&trim.x<701&&Math.abs(trim.view(false).roll)<.001);

const highway=place(-40,620);
for(let i=0;i<1500;i++){
  highway.tick(0,1,-1);
  near(highway.y,2.4);
}
assert.ok(highway.z<-260,'Low flight down Route 53 through the whole town');
const tower=rig.s.objects.find(o=>o.kind==='tower');
const pass=place(tower.x-11,tower.z,2.4,Math.PI);
steps(pass,180);near(pass.y,2.4);
steps(pass,80,0,1,-1);near(pass.y,2.4);
const over=place(40,tower.z,2.4,Math.PI/2);
for(let i=0;i<350;i++){
  const y=over.y;
  over.tick(0,1,-1);
  assert.ok(Math.abs(over.y-y)<.27,'No altitude jump at a facade');
  if(Math.abs(tower.x-over.x)<tower.r)assert.ok(over.y>tower.height+1);
}
assert.ok(over.x>125&&over.y<tower.height,'Clear the tower then descend');
const remains=place(40,tower.z,2.4,Math.PI/2);
tower.destroyed=true;
steps(remains,150,0,1,-1);
near(remains.y,2.4);assert.ok(remains.x>100);
tower.destroyed=false;

const bounds=place(1010,-1010,100);
steps(bounds,750,1,1,1);
near(bounds.x,1098);near(bounds.z,-1098);near(bounds.y,220);
near(Math.hypot(bounds.vx,bounds.vy,bounds.vz),0);
steps(bounds,1000,0,0,-1);near(bounds.y,2.4);

// Sharp turns and low passes in narrow gaps between downtown buildings.
let seed=53;
const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
for(let run=0;run<16;run++){
  const d=place(-40,-86);
  let steer,forward,lift,pan;
  for(let i=0;i<1000;i++){
    if(i%70===0){
      steer=rand()*2-1;forward=rand()*2-1;lift=rand()<.7?-1:rand();pan=rand()*.14-.07;
    }
    const y=d.y;
    d.look(pan,.015*Math.cos(i*.03));d.tick(steer,forward,lift);
    const v=d.view(false,i%2);
    assert.ok([...v.aim,...v.eye,v.roll,v.fov].every(Number.isFinite));
    assert.ok(Math.abs(v.roll)<.14&&Math.abs(y-d.y)<.27);
    assert.ok(Math.hypot(d.vx,d.vz)<=38.001&&d.y>=2.4&&d.y<=220);
    for(const {o,w,d:depth,roof} of d.obstacles){
      if(Math.abs(d.x-o.x)<w&&Math.abs(d.z-o.z)<depth)assert.ok(d.y>=roof-.01);
    }
  }
}

// The live funnel can pass through the scout. Gimbal shake affects only
// the normal view. Sampling either lens never perturbs the mission or RNG.
const chase=new ScoutDrone(rig);
let closest=Infinity;
for(let i=0;i<630;i++){
  rig.tick(0,0,true);
  rig.s.events.length=0;
  const before=[rig.s.seed,rig.s.time,rig.x,rig.z,rig.health],angle=chase.yaw;
  chase.tick(0,i<500?1:0);
  const dist=Math.hypot(chase.x-rig.s.x,chase.z-rig.s.z);
  closest=Math.min(closest,dist);
  assert.ok(Math.abs(chase.yaw-angle)<.04);
  const quiet=chase.view(true,true),normal=chase.view(false,false);
  assert.deepEqual(quiet.eye,[chase.x,chase.y,chase.z]);
  assert.ok(quiet.roll===0&&quiet.fov>normal.fov);
  assert.deepEqual(chase.view(false,false),normal);
  assert.deepEqual([rig.s.seed,rig.s.time,rig.x,rig.z,rig.health],before);
}
assert.ok(closest<15&&Math.hypot(chase.vx,chase.vz)<.01);
rig.s.x=chase.x;rig.s.z=chase.z;
const still=chase.view(true);
let gust=0;
for(let i=0;i<300;i++){
  rig.s.time+=1/60;
  chase.tick();
  const cam=chase.view(false);
  gust=Math.max(gust,Math.abs(cam.roll));
  assert.ok(Math.abs(cam.eye[1]-chase.y)<.15);
}
assert.ok(gust>.01&&gust<.02);
near(chase.x,still.eye[0]);near(chase.z,still.eye[2]);near(chase.y,still.eye[1]);
console.log('Scout passed: launch, hold, lock, steering, low passes, rooftop clearance, limits, 16,000 stress ticks and live storm flight.');
