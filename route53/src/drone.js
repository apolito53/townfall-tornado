// Stabilized FPV scout. Fly on the same 60 Hz clock as the pickup, without
// writing to the mission, the storm or their random streams.
const ScoutDrone = (() => {
  const dt=1/60,edge=1098,ground=2.4,ceiling=220,cruise=38;
  const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
  // Allow room to brake, then ease through the last few centimetres.
  const safeSpeed=(room,brake)=>Math.sqrt(2*brake*room+(brake*.15)**2)-brake*.15;
  const excess=(v,room,brake)=>room>0?Math.abs(v)-safeSpeed(room,brake):Infinity;

  // A building's damage radius can span half a street or miss a projecting
  // awning. Bound its baked mesh once, including rooftop signs and antennas.
  function obstacle(o){
    let w=0,d=0,h=0;
    for(const p of o.trimmed){
      let x=p[4]/2,y=p[5]/2,z=p[6]/2;
      // Rotate the half extents in the renderer's X, Z, Y order.
      if(p[9]){
        const c=Math.abs(Math.cos(p[9])),s=Math.abs(Math.sin(p[9]));
        [y,z]=[y*c+z*s,y*s+z*c];
      }
      if(p[10]){
        const c=Math.abs(Math.cos(p[10])),s=Math.abs(Math.sin(p[10]));
        [x,y]=[x*c+y*s,x*s+y*c];
      }
      const c=Math.abs(Math.cos(p[8])),s=Math.abs(Math.sin(p[8]));
      w=Math.max(w,Math.abs(p[1]-o.x)+x*c+z*s);
      d=Math.max(d,Math.abs(p[3]-o.z)+x*s+z*c);
      h=Math.max(h,p[2]+y);
    }
    return {o,w:w+1.2,d:d+1.2,roof:h+2.4};
  }

  return class ScoutDrone {
    constructor(rig){
      this.rig=rig;
      this.x=rig.x;this.z=rig.z;this.y=4.4;
      this.vx=this.vy=this.vz=this.bank=this.dip=0;
      this.obstacles=rig.s.objects.filter(o=>o.structural||
        (o.kind==='prop'||o.kind==='car')&&o.height>ground).map(obstacle);
      this.obstacles.push({o:rig,w:3.6,d:3.6,roof:4.4});
      for(const {o,w,d,roof} of this.obstacles){
        if(!o.destroyed&&Math.abs(o.x-rig.x)<=w&&Math.abs(o.z-rig.z)<=d)this.y=Math.max(this.y,roof);
      }
      this.launching=this.y<14;
      this.tracking=true;
      this.track(true);
    }
    track(snap=false){
      const s=this.rig.s,dx=s.x-this.x,dz=s.z-this.z,d=Math.hypot(dx,dz);
      const yaw=Math.atan2(dx,-dz);
      // Frame the debris skirt with some sky above it. Inside the column,
      // hold the last bearing instead of flipping as the axis crosses us.
      const pitch=Math.atan2(Math.min(72,9+d*.15)-this.y,Math.max(32,d));
      if(snap){this.yaw=d?yaw:this.rig.heading;this.pitch=pitch;return}
      const delta=yaw-this.yaw;
      const turn=dt*clamp((d-9)/s.radius,0,2.3);
      this.yaw+=clamp(Math.atan2(Math.sin(delta),Math.cos(delta))*.135,-turn,turn);
      this.pitch+=clamp((pitch-this.pitch)*.115,-1.65*dt,1.65*dt);
    }
    toggleTrack(){this.tracking=!this.tracking}
    look(yawDelta=0,pitchDelta=0){
      if(!yawDelta&&!pitchDelta)return;
      this.tracking=false;
      this.yaw+=yawDelta;
      this.pitch=clamp(this.pitch+pitchDelta,-1.48,1.48);
    }
    tick(right=0,forward=0,lift=0){
      const s=Math.sin(this.yaw),c=Math.cos(this.yaw);
      const scale=cruise/Math.max(1,Math.hypot(right,forward));
      const dx=(right*c+forward*s)*scale-this.vx,dz=(right*s-forward*c)*scale-this.vz;
      // Limit total horizontal thrust even on diagonals. Braking gets more
      // authority than acceleration so a released stick settles quickly.
      const brake=dx*this.vx+dz*this.vz<0;
      const gain=Math.min((brake?10:6)*dt,(brake?52:30)*dt/(Math.hypot(dx,dz)||1));
      let vx=clamp(this.vx+gain*dx,-safeSpeed(edge+this.x,46),safeSpeed(edge-this.x,46));
      let vz=clamp(this.vz+gain*dz,-safeSpeed(edge+this.z,46),safeSpeed(edge-this.z,46));
      const falling=Math.max(0,24*dt-this.vy);
      let limitX=Math.abs(vx),limitZ=Math.abs(vz),floor=ground,target=ground;
      for(const {o,w,d,roof} of this.obstacles){
        if(o.destroyed||this.y>roof+20)continue;
        const x=o.x-this.x,z=o.z-this.z,rx=Math.abs(x)-w,rz=Math.abs(z)-d,ry=this.y-roof;
        if(rx>cruise*3||rz>cruise*3||rx>0&&vx*x<=0||rz>0&&vz*z<=0)continue;
        // Climb only when the projected path actually enters a footprint.
        // Parallel passes and hovering beside a wall preserve low flight.
        const eta=Math.max(rx>0?rx/Math.abs(vx):0,rz>0?rz/Math.abs(vz):0);
        if(eta<=Math.min(3,.85+Math.max(0,-ry)/13)&&
           Math.abs(x-vx*eta)<=w+.001&&Math.abs(z-vz*eta)<=d+.001)target=Math.max(target,roof+.4);
        if(rx<=0&&rz<=0){floor=Math.max(floor,roof);continue}
        // A sudden turn may leave too little time to climb. Brake on the
        // axis needing the smallest speed correction and slide past corners.
        const bx=excess(vx,rx,44),bz=excess(vz,rz,44),by=excess(falling,ry,22);
        const least=Math.min(bx,bz,by);
        if(least<=0)continue;
        if(least===by)floor=Math.max(floor,roof);
        else if(least===bx)limitX=Math.min(limitX,Math.abs(vx)-bx);
        else limitZ=Math.min(limitZ,Math.abs(vz)-bz);
      }
      vx=Math.sign(vx)*limitX;vz=Math.sign(vz)*limitZ;
      if(lift||this.y>=13.99)this.launching=false;
      if(this.launching)target=Math.max(target,14);
      const gap=target-this.y;
      const hold=gap>0?Math.min(this.launching&&target===14?8:16,gap*3):-safeSpeed(-gap,19);
      const climb=Math.min(safeSpeed(ceiling-this.y,19),Math.max(lift*16,hold));
      this.vy+=clamp((climb-this.vy)*10*dt,-24*dt,24*dt);
      this.vy=clamp(this.vy,-safeSpeed(Math.max(0,this.y-floor),22),safeSpeed(ceiling-this.y,22));
      this.y=clamp(this.y+this.vy*dt,floor,ceiling);
      this.x=clamp(this.x+vx*dt,-edge,edge);
      this.z=clamp(this.z+vz*dt,-edge,edge);
      const ax=(vx-this.vx)/dt,az=(vz-this.vz)/dt;
      this.bank+=(clamp((ax*c+az*s)*.0028,-.105,.105)-this.bank)*.115;
      this.dip+=(clamp((az*c-ax*s)*.00125,-.046,.046)-this.dip)*.115;
      this.vx=vx;this.vz=vz;
      if(this.tracking)this.track();
    }
    view(quiet,portrait){
      const {x,y,z,rig:{s}}=this,t=s.time;
      // Residual gimbal motion is bounded, even at the exact centre. The
      // autopilot holds its world position through gusts and during pause.
      const gust=quiet?0:clamp(Intercept.wind(s,x,z).peak/170,0,1);
      const roll=quiet?0:this.bank+gust*(.012*Math.sin(t*7)+.006*Math.sin(t*13));
      const pitch=this.pitch+(quiet?0:this.dip+gust*.007*Math.sin(t*9));
      const yaw=this.yaw+gust*.005*Math.cos(t*6);
      const bob=quiet?0:.035*Math.sin(t*2.1)+gust*.105*Math.sin(t*5.3);
      const eye=[x,clamp(y+bob,ground,ceiling),z],span=90*Math.cos(pitch);
      return {eye,aim:[x+span*Math.sin(yaw),eye[1]+90*Math.sin(pitch),z-span*Math.cos(yaw)],
        fov:portrait?84:66,roll};
    }
  };
})();
