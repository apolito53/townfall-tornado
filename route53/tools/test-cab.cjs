// Geometry and contact checks independent of GPU and display resolution.
'use strict';
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {runInThisContext}=require('node:vm');
const source=['coachwork','truck','hands','cabin','dashboard'].map(name=>
  readFileSync(join(__dirname,'..','src',name+'.js'),'utf8')).join('\n');
const {coachwork,truckView,truckFrame,driverPose,STEERING,gripPoint,occupied,builders}=runInThisContext(
  '(function(){'+source+`;return {coachwork,truckView,truckFrame,driverPose,STEERING,gripPoint,occupied:[buildCabin,buildDash,buildJacket],
    builders:[buildCabin,buildDash,buildWiper,buildSteering,buildJacket,buildOccupant,
      ...[0,1,2,3].map(i=>m=>buildSleeve(m,i))]};})()`);
const mesh=coachwork();
for(const build of builders){
  mesh.reset();build(mesh);
  const buffer=mesh.vertices();
  assert.ok(buffer.length&&buffer.length%36===0&&buffer.every(Number.isFinite),build.name+' triangle data');
}
function close(a,b){
  assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b);
}
const car={heading:1.36,roll:.09,pitch:-.047,x:-107,z:864,chassis:.034,shock:0,s:{time:6}};
const frame=truckFrame(car,false),seat=frame.position(-.42,1.875,-.04);
for(const turn of [-Math.PI,-1.57,0,1.57,Math.PI]){
  const {eye}=truckView(car,false,false,turn,false,false,.48);
  assert.deepEqual(eye,seat,'Only the viewing direction changes');
}
const origin=[-.42,1.875,-.04];
const distance=(p,q)=>Math.hypot(...p.map((x,i)=>x-q[i]));
for(const build of occupied){
  mesh.reset();build(mesh);
  const b=mesh.vertices();
  for(let i=0;i<b.length;i+=12)assert.ok(distance(origin,b.subarray(i,i+3))>.11,'Head clearance');
}
for(let i=-100;i<=100;i++){
  const steer=i/100,pose=driverPose(steer),{center,tilt,lock,wrist}=STEERING;
  for(const side of [-1,1]){
    const arm=pose[side+1],upper=pose[side+2];
    const [x,y,z]=gripPoint(side,wrist),a=-steer*lock;
    const v=x*Math.sin(a)+y*Math.cos(a);
    const grip=[center[0]+x*Math.cos(a)-y*Math.sin(a),
      center[1]+v*Math.cos(tilt)-z*Math.sin(tilt),center[2]+v*Math.sin(tilt)+z*Math.cos(tilt)];
    close(distance(arm.offset,grip),0);
    const end=(part,len)=>part.offset.map((v,j)=>v+len*part.joint[6+j]);
    close(distance(end(arm,.319),upper.offset),0);
    close(distance(end(upper,.337),[center[0]+side*.192,1.646,.006]),0);
    for(const {joint} of [arm,upper])for(let j=0;j<9;j+=3)close(Math.hypot(...joint.slice(j,j+3)),1);
  }
}
console.log('Cab passed. Seat, mesh data, clearance and both steering chains at 201 positions.');
