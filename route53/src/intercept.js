// Chaser runs on the storm clock. Input belongs to the truck. The cell has
// its own track, and continues to produce StormSim's live damage and debris.
const Intercept = (() => {
  const dt=1/60, mph=2.23694;
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  const sat=x=>clamp(x,0,1);
  const mix=(x,y,t)=>x+(y-x)*t;
  const length=Math.hypot;
  // Forecast waypoints in seconds, metres east, metres south, EF class.
  const track=[[0,86,483,2.8],[10,47,410,2.52],[25,-40,324,3.2],
               [37,-169,230,3.6],[48,-220,96,3.12],[58,-164,-29,2.53],
               [70,-40,-172,3.54],[81,90,-256,4.06],[90,224,-318,2.09]];
  const crossings=[{x:-40,z:324,t:25,name:'Maple Grove'},
    {x:-220,z:96,t:48,name:'West junction'},{x:-40,z:-172,t:70,name:'Downtown'},
    {x:86,z:-253,t:81,name:'North road'}];
  function forecast(time){
    let i=0;
    while(i<track.length-2 && time>track[i+1][0])i++;
    const a=track[Math.max(i-1,0)],b=track[i],c=track[i+1],d=track[Math.min(i+2,track.length-1)];
    const span=c[0]-b[0],u=sat((time-b[0])/span),v=1-u;
    // Cubic Hermite segments with shared derivatives at each waypoint.
    const coord=k=>mix(b[k],c[k],u*u*(3-2*u))+span*u*v*(
      v*(c[k]-a[k])/(c[0]-a[0])-u*(d[k]-b[k])/(d[0]-b[0]));
    return {x:coord(1),z:coord(2),ef:coord(3)};
  }
  function roadAt(roads,x,z,heading){
    let road;
    for(const r of roads){
      const along=r.ew?x:z;
      if(along<r.min||along>r.max||Math.abs((r.ew?z:x)-r.at)>r.w/2+.6)continue;
      // At a junction use the road we're following, in either direction.
      if(!road||r.ew===(Math.abs(Math.sin(heading))>.707))road=r;
    }
    return road;
  }
  // Same spatial profile as the structural wind field, sampled at a point.
  function wind(s,x,z){
    const dx=x-s.x,dz=z-s.z,d=length(dx,dz)||.001;
    const f=sat((s.reach-d)/(s.reach-s.radius*.72));
    const peak=s.mph*f*f*(3-2*f)*(1.04+.055*Math.sin(4*s.time)+.06*dz/d);
    const wind=peak+10+19*sat(1-d/320)**2;
    return {d,peak,wind,x:(.86*dz-.45*dx)/d*wind,z:(-.86*dx-.45*dz)/d*wind};
  }
  function forceCell(s,f){
    const n=Math.floor(f.ef),a=f.ef-n;
    // Drive the existing simulation with a smoothly varying storm. Disable
    // damage-based growth here so a demolished block cannot move a forecast.
    if(n!==s.level)s.setLevel(n);
    s.mass=s.xp;
    const widths=[10,16,27,45,75,128],speeds=[76,86,111,136,166,201];
    s.targetRadius=s.radius=mix(widths[n],widths[n+1],a);
    s.mph=Math.round(mix(speeds[n],speeds[n+1],a));
    s.reach=s.radius*2.8;
  }
  const field=Array.from({length:181},(_,i)=>forecast(i/2));
  class Mission {
    constructor(s,town){
      this.s=s;this.roads=town.streets;
      this.x=-38.12;this.z=718;this.heading=0;this.steer=0;
      this.rack=0;this.reverseWait=0;
      this.side=0;this.speed=0;this.vx=0;this.vz=0;this.roll=0;this.pitch=0;
      this.health=100;this.offroad=false;this.odometer=0;this.contact=0;
      this.shock=0;this.chassis=0;this.brake=false;this.pedal=0;
      this.probes=[];this.track=[];this.peak=0;this.data=false;this.escape=245;
      this.result='';this.ticks=0;this.cooldown=0;this.call='';this.callTime=0;
      this.cue='';this.spin=0;this.wiper=0;this.dryTime=0;this.wiping=true;
      // The northbound lane is closed for emergency traffic. Leave the other
      // lanes active, including the east-west traffic at the gas station.
      this.solids=[];
      for(const o of s.objects){
        if(o.traffic?.vz<0){o.destroyed=true;continue}
        if(o.structural||['pole','tree','car'].includes(o.kind))this.solids.push(o);
      }
      const f=forecast(0);
      s.x=f.x;s.z=f.z;forceCell(s,f);
      this.air=wind(s,this.x,this.z);
      this.updateGoal();
      this.radio('North on 53. Drop a probe at Maple Grove.',5);
    }
    radio(line,duration=3.2,cue='radio'){
      this.call=line;this.callTime=this.s.time+duration;this.cue=cue;
    }
    get winner(){
      let best=null;
      for(const p of this.probes)if(p.sample>=120&&(!best||p.peak>best.peak))best=p;
      return best;
    }
    get strongest(){
      let best=null;
      for(const p of this.probes)if(!best||p.sample>best.sample||
        (p.sample===best.sample&&p.peak>=best.peak))best=p;
      return best;
    }
    get speedMph(){return Math.round(Math.abs(this.speed)*mph)}
    get remaining(){return 3-this.probes.length}
    get clearance(){return Math.max(0,Math.ceil(this.escape-this.air.d))}
    // Fast drops slide a little before the anchor bites. Speed, heading
    // and lateral slip all affect the actual sampling position.
    drop(){
      if(this.cooldown>0)return;
      if(!this.remaining){this.radio('Rack empty. Watch the telemetry.');return}
      this.cooldown=.65;
      this.probes.push({x:this.x-2.85*Math.sin(this.heading),z:this.z+2.85*Math.cos(this.heading),
        vx:this.vx,vz:this.vz,age:0,sample:0,wind:0,peak:0,id:this.probes.length+1});
      this.radio('Probe 0'+this.probes.length+' away. Clear the circulation.',3,'deploy');
    }
    sample(){
      for(const p of this.probes){
        p.age+=dt;
        if(p.age<.65){
          p.x+=p.vx*dt;p.z+=p.vz*dt;p.vx*=.92;p.vz*=.92;
          continue;
        }
        p.wind=Math.round(wind(this.s,p.x,p.z).wind);
        p.peak=Math.max(p.wind,p.peak);this.peak=Math.max(this.peak,p.peak);
        if(p.wind<75)continue;
        if(!p.sample&&!this.data)this.radio('Probe 0'+p.id+' in the wind field. Receiving.',2,'link');
        p.sample++;
        if(p.sample>=120&&!this.data){
          this.data=true;
          this.radio('Data received. Get 245 m clear!',3,'received');
        }
      }
    }
    // Forecasts supply a visual aid, never a hit test. Any position along
    // the live storm track works, even well away from a marked crossing.
    updateGoal(){
      const t=this.s.time;
      this.goal=crossings.find(p=>p.t>t-1);
      this.pending=false;
      for(const p of this.probes){
        for(let i=Math.floor(t*2);i<field.length;i++){
          const f=field[i];
          if(length(p.x-f.x,p.z-f.z)<(f.ef<3?37:53)+(f.ef%1)*(f.ef<3?16:24)){
            this.pending=true;break;
          }
        }
        if(this.pending)break;
      }
      if(this.goal&&this.goal.t<t+1&&this.lastGoal!==this.goal){
        this.lastGoal=this.goal;
        if(!this.pending&&!this.data)this.radio('Cell crossing now. Watch for debris.',2.5);
      }
    }
    get distance(){return this.goal?length(this.goal.x-this.x,this.goal.z-this.z):Infinity}
    get ready(){return this.distance<=36&&this.remaining>0&&!this.pending&&!this.data}
    hit(loss){
      if(this.contact>0)return;
      this.contact=.62;this.shock=1;this.health=Math.max(0,this.health-loss);
      this.radio('Impact! Truck at '+Math.ceil(this.health)+'%.',1.45,'impact');
    }
    collide(){
      const {s}=this;
      for(const o of this.solids){
        if(o.destroyed)continue;
        const car=o.kind==='car';
        const r=(o.structural?o.r*.94:car?1.75:o.kind==='tree'?.49:.28)+1.16;
        const x=this.x-o.x,z=this.z-o.z;
        if(Math.abs(x)>=r||Math.abs(z)>=r)continue;
        const d=length(x,z);
        if(d>=r)continue;
        const nx=d?x/d:1,nz=d?z/d:0;
        const closing=(this.vx-(o.traffic?.vx||0))*nx+(this.vz-(o.traffic?.vz||0))*nz;
        this.x+=nx*(r-d);this.z+=nz*(r-d);
        if(closing<0){
          if(closing<-4.5)this.hit(Math.min(37,Math.abs(closing)*1.22));
          const impulse=-closing*(o.traffic ? .8 : 1.12);
          const sin=Math.sin(this.heading),cos=Math.cos(this.heading);
          this.speed+=(nx*sin-nz*cos)*impulse;
          this.side+=(nx*cos+nz*sin)*impulse;
        }
      }
      if(this.contact<=0)for(const p of s.pool){
        if(!p.alive||p.type===3||p.landed||p.y>2.2+p.radius||p.radius<.4)continue;
        if((p.x-this.x)**2+(p.z-this.z)**2<(1.3+p.radius)**2){
          this.hit(p.type===1?32:11);break;
        }
      }
      this.x=clamp(this.x,-1098,1098);this.z=clamp(this.z,-1098,1098);
    }
    steerTruck(input,road,grip,assist){
      // A short key / thumb tap is a trim adjustment. Sustained pressure
      // progressively reaches full lock. Unwind faster than we wind on.
      const speed=Math.abs(this.speed),fast=sat((speed-6)/26);
      const unwind=this.rack*input<0||Math.abs(input)<Math.abs(this.rack);
      const step=dt*(unwind?10:mix(4.6,2.85,fast));
      this.rack+=clamp(input-this.rack,-step,step);
      this.steer=this.rack*(.58+.42*Math.abs(this.rack));
      const angle=this.steer*.57/(1+speed*speed*(.0065+.003*fast));
      let turn=clamp(this.speed*Math.tan(angle)/3.35,-1.22,1.22)*Math.sqrt(grip);
      // Straighten a released wheel on a nearly parallel road. Never
      // choose a route, move the pickup sideways, or fight a held turn.
      if(assist&&road&&!input&&!this.rack&&speed>2){
        const axis=road.ew?Math.PI/2:0;
        const error=axis+Math.round((this.heading-axis)/Math.PI)*Math.PI-this.heading;
        const blend=sat((.18-Math.abs(error))/.065);
        turn+=error*blend*mix(2.4,3.25,fast);
      }
      this.heading+=dt*turn;
      return turn;
    }
    drive(steering,pedal,brake,assist){
      const road=roadAt(this.roads,this.x,this.z,this.heading);
      this.offroad=!road;
      // A light headwind can add millimetres per second after braking.
      // Treat that as rest so it cannot keep blocking the opposite gear.
      if(Math.abs(this.speed)<.06&&pedal*this.speed<=0)this.speed=0;
      // S first stops the vehicle. Holding it through a brief standstill
      // selects reverse. Pressing S from rest backs up immediately.
      if(pedal>=0||brake)this.reverseWait=0;
      else if(this.speed>0)this.reverseWait=18;
      else if(this.reverseWait>0){this.reverseWait--;pedal=0}
      this.pedal=brake?0:pedal;
      this.brake=brake||pedal*this.speed<0;
      const grip=this.offroad?.56:1;
      const air=wind(this.s,this.x,this.z);
      const before=this.speed;
      const accel=this.brake?-Math.sign(this.speed)*(brake?17:12)*grip:
        pedal*(pedal<0?5.3:8.2)*grip;
      const drag=.53+Math.abs(before)*(this.offroad?.089:.018)+before**2*(this.offroad?.011:.0048);
      this.speed+=dt*(accel-Math.sign(before)*drag);
      if(before*this.speed<0||(!pedal&&Math.abs(this.speed)<.05))this.speed=0;
      this.speed=clamp(this.speed,-11,35);
      const turn=this.steerTruck(steering,road,grip,assist);
      const sin=Math.sin(this.heading),cos=Math.cos(this.heading);
      this.cross=air.x*cos+air.z*sin;
      const pressure=.00158*air.wind;
      const lateral=this.cross*pressure;
      this.side+=dt*(lateral-turn*this.speed*.24-this.side*grip*(air.wind>95?1.4:4.4));
      this.speed+=dt*(air.x*sin-air.z*cos)*pressure*.42;
      this.vx=sin*this.speed+cos*this.side;
      this.vz=-cos*this.speed+sin*this.side;
      this.x+=this.vx*dt;this.z+=this.vz*dt;
      this.odometer+=Math.abs(this.speed)*dt;
      this.collide();
      this.air=wind(this.s,this.x,this.z);
      this.health=Math.max(0,this.health-dt*Math.max(0,this.air.wind-90)*.58);
      this.roll=mix(this.roll,clamp(.005*(turn*this.speed-lateral),-.09,.09),.095);
      this.pitch=mix(this.pitch,clamp((this.speed-before)*.094,-.05,.03),.14);
      this.chassis=(this.offroad?.043:.007)*Math.sin(this.odometer*1.63)*sat(Math.abs(this.speed)/11);
    }
    tick(steer=0,pedal=0,brake=false,deploy=false,assist=true){
      if(this.result)return;
      const s=this.s,t=++this.ticks*dt;
      const f=forecast(t);
      this.cue=this.ticks===1?'wx':'';this.contact-=dt;this.cooldown-=dt;this.shock*=.932;
      forceCell(s,f);
      const v=23.5+s.level*1.4;
      // Steering uses the same velocity response as the playable tornado.
      s.step(dt,(f.x-s.x)*8/v,(f.z-s.z)*8/v);
      this.spin+=dt*(2+this.air.wind*.187);
      this.drive(clamp(steer,-1,1),clamp(pedal,-1,1),brake,assist);
      if(this.ticks===360&&!this.probes.length)this.radio('Westbound funnel. Watch the crosswind.',3,'windAlert');
      if(deploy)this.drop();
      this.sample();
      if(this.ticks%6===0)this.updateGoal();
      if(this.ticks%12===1)this.track.push([this.x,this.z]);
      this.dryTime=this.wiping?0:this.dryTime+dt;
      if(this.wiping||this.wiper%1>0){
        const next=this.wiper+dt*(.52+.0031*this.air.wind+.004*Math.abs(this.speed));
        this.wiper=this.wiping?next:Math.min(next,Math.ceil(this.wiper));
      }
      if(this.health<=0)this.result='lost';
      else if(this.data&&!this.clearance)this.result='clear';
      else if(this.ticks>=90*60)this.result='timeout';
    }
    static forecast(time){return forecast(time)}
    static wind(s,x,z){return wind(s,x,z)}
  }
  return Mission;
})();
