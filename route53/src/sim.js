// Fixed-step storm, staged structural failure and bounded ballistic debris.
// No renderer state here. Positions and speeds are in metres and m/s.
// A component either belongs to a live structure or a fragment, never both.
const StormSim = (() => {
  'use strict';
  const TAU = Math.PI * 2;
  const sat = x => x < 0 ? 0 : x > 1 ? 1 : x;
  const lerp = (a,b,t) => a+(b-a)*t;
  const limit = x => Math.max(-1100, Math.min(x,1100));
  const XP = [0, 72, 274, 710, 1460, 2580, 4780];
  const SPIN_UP = [10,21,26,31,38,32];
  const MPH = [76, 86, 111, 136, 166, 201, 270];
  const WIDTH = [10, 16, 27, 45, 75, 128, 150];
  // Wind rating, seconds under nominal wind, damage dollars, growth.
  const materials = {
    prop:   [29, .13,    420,  1],
    fence:  [31, .13,    800,  1.2],
    tree:   [63, .25,   1850,  1.65],
    pole:   [79, .24,  12400,  3.2],
    car:    [78, .23,  28500,  5.5],
    barn:   [68, .65,  78000, 13],
    house:  [98, .77, 243000, 17],
    shop:   [110,.88, 451000, 21],
    silo:   [122, .9, 167000, 15],
    tower:  [155,1.1, 828000, 32],
    office: [166,1.4,2240000, 45]
  };
  const structures = new Set(['house','shop','barn','silo','tower','office']);
  const threshold = [.12,.37,.71,1];
  const portion = [.10,.25,.30,.35];
  const releaseAt = {base:5, trim:1, roof:2, body:3, wall:3, frame:4};
  const CELL = 48, GRID = 64, ORIGIN = 1536;
  const cell = x => Math.floor((x+ORIGIN)/CELL);
  const CHIPS = 1280, BODIES = 520;
  const CHUNK = 0, VEHICLE = 1, UPROOTED = 2, CHIP = 3;
  // Allocate once. The hot path reuses these slots even in a dense EF5 pass.
  function pieceSlot(){
    return {alive:false, type:0, ttl:0, age:0, source:null, parts:null,
      shape:'box', color:0, glow:0, w:0,h:0,d:0,x:0,y:0,z:0, ry:0,rx:0,rz:0,
      vx:0,vy:0,vz:0, wx:0,wy:0,wz:0, capture:0, radius:0, hits:0, landed:false};
  }
  class Sim {
    constructor(town,seed=53) {
      this.x=0; this.z=485; this.vx=this.vz=this.time=this.score=0;
      this.burst=0; this.charge=1; this.bonusCharge=0; this.combo=this.chainLeft=0;
      this.events=[]; this.stats={buildings:0,cars:0,trees:0,impacts:0,vehicleHits:0,peakCombo:0};
      this.seed=seed>>>0;
      this.cellList=Array(GRID*GRID).fill(null);
      this.pool=Array.from({length:CHIPS+BODIES},pieceSlot);
      this.nextChip=this.nextBody=0;
      this.setLevel(0);
      this.objects=town.objects.map(src=>{
        const type=src.kind, structural=structures.has(type);
        let height=0;
        const components=src.parts.map(p=>{
          height=Math.max(height,p[2]+p[5]*.5);
          return structural ? (releaseAt[p[12]] || 3) : (p[12]==='base' ? 5 : 1);
        });
        // Bake the vehicle in its own axes. Traffic may be driving east,
        // but the headlights must stay on the bonnet when it tumbles.
        const yaw=type==='car' ? (src.parts[0][8]||0) : 0;
        const profile=materials[type] || materials.prop;
        const o={kind:type,x:src.x,z:src.z,r:src.r,label:src.label,
          x0:src.x,z0:src.z,traffic:src.traffic,parts:src.parts,components,height,
          structural,yaw,cy:Math.cos(yaw),sy:Math.sin(yaw),destroyed:false,dark:false,damage:0,stage:0,leanX:0,leanZ:0,
          resistance:profile[0]*(.94+.12*this.noise()),profile,
          value:Math.round(profile[2]*(.86+.28*this.noise())/10)*10,
          phase:this.noise()*TAU};
        // Trim has no mass or hitbox. Keep the original physical component
        // list and RNG stream unchanged across all rendering distances.
        o.trimmed=src.detail?.length ? src.parts.concat(src.detail) : src.parts;
        o.stages=o.trimmed===src.parts ? components : components.concat(src.detail.map(p=>
          structural ? releaseAt[p[12]]||3 : p[12]==='base' ? 5 : 1));
        o.contacts=src.contacts; o.utilityNext=src.utilityNext;
        // Only stationary buildings need a broad phase. A fast car scans
        // exactly the grid cell around its centre on each physics step.
        if(structural){
          const d=o.r+5;
          for(let a=cell(o.x-d);a<=cell(o.x+d);a++)
            for(let b=cell(o.z-d);b<=cell(o.z+d);b++){
              const k=a+b*GRID;
              if(!this.cellList[k]) this.cellList[k]=[];
              this.cellList[k].push(o);
            }
        }
        return o;
      });
    }
    noise(){
      this.seed=(Math.imul(1664525,this.seed)+1013904223)>>>0;
      return this.seed/4294967296;
    }
    emit(type,x,z,power,label){
      if(this.events.length<128 || (this.events.length<160 && (type==='level'||label))){
        this.events.push({type,x,z,power:sat(power),label});
      }
    }
    setLevel(n){
      this.level=Math.max(0,Math.min(5,n|0));
      this.mass=this.xp=XP[this.level];
      this.progress=0;
      this.targetRadius=this.radius=WIDTH[this.level];
      this.reach=this.radius*2.8;
      this.mph=MPH[this.level];
    }
    award(o,fraction,finished) {
      if(finished){
        this.combo++;
        this.chainLeft=4.5;
        this.stats.peakCombo=Math.max(this.stats.peakCombo,this.combo);
        if(o.structural) this.stats.buildings++;
        else if(o.kind==='tree') this.stats.trees++;
        else if(o.kind==='car') this.stats.cars++;
      }
      const xp=o.profile[3]*fraction;
      this.score+=Math.round(o.value*fraction*(1+.015*Math.min(40,Math.max(0,this.combo-1))));
      this.mass=Math.min(XP[6],this.mass+xp);
      if(this.charge<1){
        const credit=Math.max(0,Math.min(.38-this.bonusCharge,xp*.004));
        this.bonusCharge+=credit;
        this.charge=sat(this.charge+credit);
      }
    }
    // A dense block can release enough mass for a whole category in one pass.
    // Integrate that reserve into the wind field as circulation catches up,
    // keeping score immediate and preserving control over the next approach.
    strengthen(dt) {
      if(this.mass<=this.xp) return;
      const level=this.level;
      const travel=sat(Math.sqrt(this.vx*this.vx+this.vz*this.vz)/23);
      const gain=(.42+.5*travel+.1*sat(this.combo/10))*(1+this.burst*.24)*dt;
      this.xp=Math.min(this.mass,this.xp+gain*(XP[level+1]-XP[level])/SPIN_UP[level]);
      while(this.level<5 && this.xp>=XP[this.level+1]){
        this.level++;
        this.emit('level',this.x,this.z,1);
      }
      const n=this.level;
      this.progress=sat((this.xp-XP[n])/(XP[n+1]-XP[n]));
      this.mph=Math.floor(lerp(MPH[n],MPH[n+1],this.progress));
      this.targetRadius=lerp(WIDTH[n],WIDTH[n+1],this.progress);
    }
    step(dt,ax=0,az=0,burst=false) {
      if(!(dt>0)) return;
      this.time+=dt;
      if((this.chainLeft-=dt)<=0){ this.combo=0; this.chainLeft=0; }
      if(burst && this.charge>=1 && !this.burst){
        this.burst=1; this.charge=0; this.bonusCharge=0;
        this.emit('burst',this.x,this.z,1);
      }
      this.burst=Math.max(0,this.burst-dt/1.55);
      if(!this.burst) this.charge=sat(this.charge+dt/11.5);
      const speed=(23.5+this.level*1.4)/Math.max(1,Math.sqrt(ax*ax+az*az));
      const drive=1-Math.exp(-dt*(ax||az ? 9.2 : 12));
      this.vx+=(ax*speed-this.vx)*drive;
      this.vz+=(az*speed-this.vz)*drive;
      this.x=limit(this.x+this.vx*dt);this.z=limit(this.z+this.vz*dt);
      if(this.x*this.vx>0 && Math.abs(this.x)===1100) this.vx=0;
      if(this.z*this.vz>0 && Math.abs(this.z)===1100) this.vz=0;
      this.strengthen(dt);
      this.radius+=(this.targetRadius-this.radius)*(1-Math.exp(-dt*2));
      const pulse=Math.sin(Math.PI*this.burst);
      this.reach=this.radius*(2.8+.85*pulse);
      const maxWind=this.mph*(1+.67*pulse);
      for(let i=0;i<this.objects.length;i++){
        const o=this.objects[i];
        if(o.destroyed) continue;
        if(o.traffic){
          const t=o.traffic;
          if(t.vx) {
            o.x+=t.vx*dt;
            if(o.x<t.min) o.x=t.max;
            else if(o.x>t.max) o.x=t.min;
          }
          if(t.vz) {
            o.z+=t.vz*dt;
            if(o.z<t.min) o.z=t.max;
            else if(o.z>t.max) o.z=t.min;
          }
        }
        const dx=o.x-this.x, dz=o.z-this.z, rr=dx*dx+dz*dz, max=this.reach+o.r;
        if(rr>max*max){
          if(o.leanX || o.leanZ){
            o.leanX*=.87; o.leanZ*=.87;
            if(Math.abs(o.leanX)+Math.abs(o.leanZ)<.001) o.leanX=o.leanZ=0;
          }
          continue;
        }
        // Eye retains suction. Peak winds wrap the lip, and then decay
        // continuously into an outer band that only moves light objects.
        const d=Math.sqrt(rr)+.001;
        const falloff=sat((max-d)/(this.reach-this.radius*.72+o.r*.42));
        const intensity=falloff*falloff*(3-2*falloff);
        const wind=maxWind*intensity*(1.04+.085*Math.sin(this.time*4+o.phase)+.06*dz/d);
        const force=wind/o.resistance;
        const flex=o.structural ? .015+o.damage*.04 : o.kind==='tree' ? .32 : .12;
        const bend=flex*Math.min(force,1.3)/d;
        const relax=Math.min(1,dt*10);
        o.leanX+=((dz*.85-dx*.45)*bend-o.leanX)*relax;
        o.leanZ+=((-dx*.85-dz*.45)*bend-o.leanZ)*relax;
        if(force<=.44) continue;
        // The eaves can fail even if foundations and framing survive the pass.
        const cap=o.structural ? force<.65 ? .31 : force<.86 ? .64 : 1 : force<.78 ? .75 : 1;
        if(o.damage<cap){
          const dose=(force-.44)/.56;
          const rate=dose*(.62+.48*dose)/o.profile[1];
          const next=Math.min(cap, o.damage+dt*Math.min(rate,o.structural ? 2.75 : 12));
          this.damage(o,next,dx/d,dz/d);
        }
      }
      this.fly(dt,pulse);
    }
    damage(o,damage,dx,dz) {
      o.damage=damage;
      if(!o.structural){
        if(damage<1) return;
        o.destroyed=true; o.failedAt=this.time;
        o.stage=1;
        this.award(o,1,true);
        const kind=o.kind;
        if(kind==='car'){
          this.launch(o,null,dx,dz,VEHICLE);
          this.emit('car',o.x,o.z,.76);
        }else if(kind==='tree'){
          this.launch(o,null,dx,dz,UPROOTED);
          this.emit('tree',o.x,o.z,.49);
        }else{
          for(let j=0;j<o.parts.length;j++){
            if(o.components[j]===1) this.launch(o,o.parts[j],dx,dz,CHUNK);
          }
          if(kind==='pole'){
            // Local feeder outage. Headlights have their own power source.
            for(const b of this.objects)if(b.structural && (b.x-o.x)**2+(b.z-o.z)**2<115**2)b.dark=true;
            this.emit('power',o.x,o.z,.88);
            this.spray(o,o.x,o.height-.5,o.z,0xcdfcff,dx,dz,19,true);
          } else if(this.noise()<.32) this.emit('tear',o.x,o.z,.29);
        }
        this.spray(o,o.x,1,o.z,kind==='tree' ? 0xa4ae54 : 0xb79567,dx,dz,6,false);
        return;
      }
      while(o.stage<4 && damage>=threshold[o.stage]){
        const stage=++o.stage;
        const color=stage===1 ? 0xb5d7df : stage===2 ? 0x6a5243 : 0xc3a778;
        for(let i=0;i<o.parts.length;i++){
          if(o.components[i]!==stage) continue;
          const p=o.parts[i];
          // Release thin trim as chips, but let large signs and glass go intact.
          if(stage===1 && (p[4]*p[5]*p[6]<.65 || o.kind==='office')){
            this.spray(o,p[1],p[2],p[3],p[7],dx,dz,3,false);
          }else{
            // Shear tall office skins into panels. Breaking an entire
            // sixty-metre facade loose as one projectile hides the street.
            const slices=Math.max(1,Math.ceil(p[5]/13));
            const px=p[1]-this.x,pz=p[3]-this.z;
            const dist=Math.sqrt(px*px+pz*pz)+.001;
            for(let k=0;k<slices;k++)this.launch(o,p,px/dist,pz/dist,CHUNK,k,slices);
          }
        }
        if(stage===3 && o.kind==='tower') this.rupture(o);
        this.spray(o,o.x,o.height*(stage===2 ? .94 : .33),o.z,color,dx,dz,stage*5,false);
        o.destroyed=stage===4;
        this.award(o,portion[stage-1],o.destroyed);
        if(o.destroyed){
          this.emit('crash',o.x,o.z,Math.min(1,.71+o.r*.018),o.label);
        }else this.emit('tear',o.x,o.z,.30+.15*stage);
      }
    }
    // Non-interacting particles and interactive whole bodies have separate
    // capacities. Splinters cannot retire a car while it's hitting a house.
    lease(type){
      let index;
      if(type===CHIP){
        index=BODIES+(this.nextChip++%CHIPS);
      }else{
        // Prefer a free slot, then an older piece, with priority for vehicles.
        index=this.nextBody;
        for(let t=0;t<12;t++){
          const i=this.nextBody++%BODIES;
          const candidate=this.pool[i];
          if(!candidate.alive){index=i;break;}
          if(t===0 || (candidate.type!==VEHICLE && (this.pool[index].type===VEHICLE || candidate.age>this.pool[index].age))) index=i;
        }
      }
      const p=this.pool[index];
      p.type=type; p.alive=true; p.age=p.hits=0;
      p.landed=false; p.material=0;
      return p;
    }
    launch(o,part,dx,dz,type,slice=0,slices=1){
      const p=this.lease(type);
      const car=type===VEHICLE, tree=type===UPROOTED;
      p.source=o;
      p.parts=part ? null : o.parts;
      if(part){
        p.material=part[13]||0; p.shape=part[0];p.x=part[1];p.y=part[2];p.z=part[3];
        p.w=part[4];p.h=part[5]/slices;p.d=part[6];p.color=part[7];
        p.y+=((slice+.5)/slices-.5)*part[5];
        if(o.kind==='office' || o.kind==='shop'){
          p.w=Math.min(p.w,14);
          p.d=Math.min(p.d,14);
        }
        p.ry=part[8]||0;p.rx=part[9]||0;p.rz=part[10]||0;p.glow=p.material===6?-.25:0;
        p.radius=Math.min(3.5,Math.max(.14,Math.sqrt(p.w*p.w+p.h*p.h+p.d*p.d)*.27));
      }else{
        p.x=o.x;p.y=o.height*.5;p.z=o.z;p.ry=p.rx=p.rz=p.glow=0;
        p.radius=car ? 1.5 : Math.min(o.height*.27,2.2);
      }
      const jet=(this.mph*.27+this.noise()*9)*(car ? .8 : 1);
      const inward=jet*(.30+this.noise()*.53);
      p.vx=dz*jet-dx*inward+this.vx*.24+(o.traffic?.vx||0)*.45;
      p.vz=-dx*jet-dz*inward+this.vz*.24+(o.traffic?.vz||0)*.45;
      p.vy=(car ? 3 : tree ? 4 : 6)+this.noise()*6;
      const spin=car ? 2.3 : tree ? 1.65 : 3.4;
      p.wx=(this.noise()*2-1)*spin;p.wz=(this.noise()*2-1)*spin;
      p.wy=(this.noise()+.33)*spin;
      p.capture=car ? .58+this.noise()*1.8 : tree ? .72+this.noise()*.95 : .5+this.noise()*2.45;
      p.ttl=p.capture+(car ? 5.5 : tree ? 3.6 : 4.5);
      if(part && part[12]==='frame'){
        // Last release begins in the compressed pose of the failing frame.
        p.y*=.44; p.h*=.44;
        if(o.kind==='office' || o.kind==='silo'){
          p.capture=0; p.vy=-4; p.vx*=.23; p.vz*=.23;
          p.wx*=.35; p.wy*=.35; p.wz*=.35;
        }
      }
    }
    rupture(o){
      // Concentric sheets of spray fall from the tank when its walls tear.
      for(let i=0;i<185;i++){
        const p=this.lease(CHIP), a=i*2.4, speed=6+this.noise()*16;
        p.source=o; p.parts=null; p.shape='rock'; p.glow=.23;
        p.color=i%3 ? 0x91c7d6 : 0xe6f5fd;
        p.x=o.x+Math.cos(a)*5; p.z=o.z+Math.sin(a)*5;
        p.y=o.height*(.61+this.noise()*.18);
        p.w=p.d=.25+this.noise()*.58; p.h=p.w*2.1;
        p.radius=.2; p.vx=Math.cos(a)*speed; p.vz=Math.sin(a)*speed;
        p.vy=this.noise()*14-3;
        p.rx=.58; p.ry=Math.PI/2-a; p.rz=0;
        p.wx=-.58; p.wy=p.wz=0;
        p.ttl=3.4; p.capture=0;
      }
    }
    spray(o,x,y,z,color,dx,dz,n,hot){
      for(let i=0;i<n;i++){
        const p=this.lease(CHIP);
        const spread=hot ? .55 : Math.min(o.r*.32,4);
        p.source=o;p.parts=null;p.shape='box';p.color=color;
        p.glow=hot ? 1 : 0;
        p.x=x+(this.noise()*2-1)*spread;
        p.y=y+this.noise()*1.2;
        p.z=z+(this.noise()*2-1)*spread;
        const size=(hot ? .1 : .13)+this.noise()*(hot ? .1 : .3);
        p.w=size;p.h=size*.5;p.d=size*(1.2+this.noise()*3);p.radius=.12;
        const jet=8+this.noise()*17, drift=hot ? 38 : 20;
        p.vx=dz*jet+(this.noise()-.5)*drift;
        p.vz=-dx*jet+(this.noise()-.5)*drift;
        p.vy=5+this.noise()*15;
        p.rx=p.rz=p.ry=0;
        p.wx=4+this.noise()*6; p.wy=2+this.noise()*8; p.wz=5+this.noise()*5;
        p.ttl=hot ? .2+this.noise()*.65 : 1.4+this.noise()*2;
        p.capture=p.ttl;
      }
    }
    fly(dt,pulse){
      const spin=(this.mph*.415+5)*(1+pulse*.4);
      for(let i=0;i<this.pool.length;i++){
        const p=this.pool[i];
        if(!p.alive) continue;
        p.age+=dt;
        if(p.age>=p.ttl){p.alive=false;continue;}
        const car=p.type===VEHICLE,tree=p.type===UPROOTED,chip=p.type===CHIP;
        const dx=p.x-this.x,dz=p.z-this.z;
        const dist=Math.sqrt(dx*dx+dz*dz)+.01;
        const field=sat((this.reach-dist)/(this.reach-this.radius));
        if(!p.landed && field>0 && p.age<p.capture){
          // Relax into the local wind velocity, including the centre's
          // translation. Inward pressure supplies centripetal acceleration.
          const nx=dx/dist,nz=dz/dist;
          const k=car ? 2.55 : tree ? 2.75 : chip ? 4.6 : 3.55;
          const twirl=spin*(car ? .78 : tree ? .87 : chip ? 1.12 : 1)*Math.min(1,dist/this.radius+.3);
          const target=this.radius*(car ? .94 : tree ? .78 : .54)+p.y*.116;
          const centrifugal=(p.vx*nz-p.vz*nx)*.86;
          const pull=Math.max(-spin,Math.min(spin,(dist-target)*2.3))+
            Math.min(spin*1.7,centrifugal*centrifugal/(k*Math.max(dist,3)));
          const gain=field*k*dt;
          p.vx+=(this.vx*.83+twirl*nz-pull*nx-p.vx)*gain;
          p.vz+=(this.vz*.83-twirl*nx-pull*nz-p.vz)*gain;
          const lift=car ? 4+this.level : tree ? 11+this.level : chip ? 24 : 17+p.capture*4;
          p.vy+=((lift-p.vy)*field*2.4-15*(1-field))*dt;
        }else{
          p.vy-=dt*(chip ? 9.8 : 15);
          const damp=1-dt*(p.landed ? 2.7 : .12);
          p.vx*=damp;p.vz*=damp;
        }
        p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;
        p.rx+=p.wx*dt;p.ry+=p.wy*dt;p.rz+=p.wz*dt;
        if(!chip && !p.landed && p.age>.105 && p.hits===0 && p.radius>.55 && p.y<105){
          this.testImpact(p);
        }
        if(p.y<Math.min(1.25,p.radius*.64) && p.vy<0){
          if(chip){p.alive=false;continue;}
          p.y=Math.min(1.25,p.radius*.64);
          if(!p.landed && car) this.emit('impact',p.x,p.z,.52);
          p.vy*=-.29;p.vx*=.73;p.vz*=.73;p.wx*=.46;p.wz*=.46;p.wy*=.55;
          p.landed=true;
          p.ttl=Math.min(p.ttl,p.age+(car ? 2.8 : 1.8));
        }
      }
    }
    testImpact(p){
      const candidates=this.cellList[cell(p.x)+cell(p.z)*GRID];
      if(!candidates) return;
      const speed2=p.vx*p.vx+p.vz*p.vz+p.vy*p.vy;
      if(speed2<140) return;
      for(let i=0;i<candidates.length;i++){
        const o=candidates[i];
        if(o.destroyed || o===p.source || p.y>o.height+p.radius) continue;
        const dx=p.x-o.x,dz=p.z-o.z, rr=dx*dx+dz*dz;
        const hull=.88*o.r+p.radius;
        if(rr>hull*hull) continue;
        const d=Math.sqrt(rr)+.001,nx=dx/d,nz=dz/d;
        const vn=nx*p.vx+nz*p.vz;
        if(vn>0 && p.vy>=0) continue;
        const car=p.type===VEHICLE;
        const energy=(car ? .91 : p.type===UPROOTED ? .23 : .076+.025*p.radius)*Math.min(1.35,Math.sqrt(speed2)/29);
        const harm=Math.min(1,energy*106/o.resistance);
        p.hits++;
        if(vn<0){p.vx-=1.41*vn*nx;p.vz-=1.41*vn*nz;}
        p.vy=Math.abs(p.vy)*.52+6;
        p.wz+=2; p.wx-=1.8;
        p.capture=0;
        this.stats.impacts++;
        if(car)this.stats.vehicleHits++;
        this.emit('impact',p.x,p.z,Math.max(.35,harm),car ? p.source.label : undefined);
        this.spray(o,p.x,p.y,p.z,car ? 0xffcf6f : 0xc3ac8b,nx,nz,11,car);
        // Flying trim can open a window, but a whole block cannot be
        // levelled by a chain of airborne window frames. A heavy vehicle
        // has enough energy to strip roofs well above its wind category.
        const ratio=this.mph*(car ? 1.29 : .94)/o.resistance;
        const ceiling=ratio<.52 ? .29 : ratio<.76 ? .58 : ratio<.9 ? .87 : 1;
        if(o.damage<ceiling)this.damage(o,Math.min(ceiling,o.damage+harm),-nx,-nz);
        return;
      }
    }
    draw(put,visible,details){
      for(let i=0;i<this.objects.length;i++){
        const o=this.objects[i];
        if(o.destroyed && !o.structural) continue;
        if(visible && !visible(o.x,o.z,o.r+o.height,o)) continue;
        const lx=o.leanX,lz=o.leanZ,dx=o.x-o.x0,dz=o.z-o.z0;
        const bend=lx || lz;
        const shift=1-Math.min(.22,(lx*lx+lz*lz)*.5);
        const relax=o.structural && o.stage===3 ? 1-.56*sat((o.damage-.71)/.29) : 1;
        const visibleParts=details && details(o.x,o.z) ? o.trimmed : o.parts;
        for(let j=0;j<visibleParts.length;j++){
          if(o.stages[j]<=o.stage) continue;
          const p=visibleParts[j];
          const dark=o.dark && (p[11]>0||p[13]===6);
          const color=dark?0x30404a:p[7],glow=dark?(p[13]===6?-.25:0):p[11]||0;
          if((!bend && !dx && !dz && relax===1) || o.stages[j]===5){
            put(p[0],p[1],p[2],p[3],p[4],p[5],p[6],color,p[8]||0,p[9]||0,p[10]||0,glow,o.traffic,p[13]);
          }else{
            const h=p[2]*relax;
            const flap=o.stages[j]===2 && o.structural ? o.damage*.98*Math.sin(o.phase+this.time*13) : 0;
            put(p[0],p[1]+dx+lx*h,h*shift+Math.abs(flap),p[3]+dz+lz*h,
              p[4],p[5]*relax,p[6],color,p[8]||0,(p[9]||0)+lz+flap*.43,(p[10]||0)-lx,glow,o.traffic,p[13]);
          }
        }
        // Persistent collapsed remains. Variation is a deterministic function
        // of the structure so revisiting the site reveals the same rubble.
        if(o.destroyed){
          const r=o.r;
          for(let j=0;j<8;j++){
            const a=o.phase+j*2.4,offset=r*(.16+.086*j);
            const color=j%3===0 ? 0x60574f : j%3===1 ? 0x8a7965 : 0xb29c79;
            put(j%3===0 ? 'rock' : 'box',o.x+Math.cos(a)*offset,.04+.016*r,o.z+Math.sin(a)*offset,
              r*(j%2 ? .77 : .41),.09+r*(j%2 ? .052 : .14),r*(j%2 ? .09 : .28),color,a*.68,.18,j*.038);
          }
        }
      }
      for(let i=0;i<this.pool.length;i++){
        const p=this.pool[i];
        if(!p.alive || (visible && !visible(p.x,p.z,p.y+8))) continue;
        const scale=sat((p.ttl-p.age)*2.5);
        if(p.parts){
          // Rotate the whole truck/tree around its centre. Local attachment
          // offsets use the same X -> Z -> Y order as the instance renderer.
          const cx=Math.cos(p.rx),sx=Math.sin(p.rx);
          const src=p.source;
          const cy=Math.cos(p.ry+src.yaw),sy=Math.sin(p.ry+src.yaw);
          const cz=Math.cos(p.rz),sz=Math.sin(p.rz);
          const whole=details && details(p.x,p.z) ? src.trimmed : p.parts;
          for(let j=0;j<whole.length;j++){
            if(src.stages[j]===5) continue;
            const c=whole[j];
            const dx=c[1]-src.x0,y=c[2]-src.height*.5,dz=c[3]-src.z0;
            const x=dx*src.cy-dz*src.sy,z=dx*src.sy+dz*src.cy;
            const y1=cx*y-sx*z, z1=sx*y+cx*z;
            const x2=cz*x-sz*y1,y2=sz*x+cz*y1;
            put(c[0],p.x+scale*(cy*x2+sy*z1),p.y+scale*y2,p.z+scale*(cy*z1-sy*x2),
              c[4]*scale,c[5]*scale,c[6]*scale,c[7],p.ry+(c[8]||0),(c[0]==='cyl' ? 0 : p.rx)+(c[9]||0),p.rz+(c[10]||0),c[11]||0,p,c[13]);
          }
        }else{
          put(p.shape,p.x,p.y,p.z,p.w*scale,p.h*scale,p.d*scale,p.color,p.ry,p.rx,p.rz,p.glow,p,p.material);
        }
      }
    }
  }
  return Sim;
})();
