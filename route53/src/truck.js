// The hood in the driver's view, the exterior body and the instruments in
// the bed share a chassis transform. Local -Z is the front of the truck.
// The Y, Z, X rotation order is shared with the instanced body parts.
function truckFrame(car,quiet){
  const h=car.heading,r=quiet?0:car.roll,p=quiet?0:car.pitch;
  const c=Math.cos(h),s=Math.sin(h),a=Math.cos(r),b=Math.sin(r),u=Math.cos(p),v=Math.sin(p);
  const axes=[c*a,b,s*a, -c*b*u-s*v,a*u,-s*b*u+c*v, c*b*v-s*u,-a*v,s*b*v+c*u];
  const origin=[car.x,quiet?0:car.chassis,car.z];
  function position(x,y,z){
    return origin.map((o,i)=>o+x*axes[i]+y*axes[i+3]+z*axes[i+6]);
  }
  return {axes,origin,position};
}
function truckView(car,external,watch,angle,quiet,portrait,tilt=0){
  const {s,x,z,heading:h}=car;
  const bump=quiet?0:car.chassis+car.shock*.06*Math.sin(s.time*67);
  const pitch=quiet?0:car.pitch;
  const a=(watch?Math.atan2(s.x-x,z-s.z):h)+angle;
  const dx=Math.sin(a),dz=-Math.cos(a);
  if(!external&&!watch){
    const eye=truckFrame(car,quiet).position(-.42,1.875,-.04);
    if(!quiet)eye[1]+=car.shock*.034*Math.sin(s.time*67);
    const slope=Math.tan(-.05+pitch+tilt);
    return {eye,aim:[eye[0]+dx*90,eye[1]+90*slope,eye[2]+dz*90],fov:portrait?82:68};
  }
  // Swing above the truck when looking down. Keep the boom clear of
  // the road when looking up into the storm.
  const range=portrait?12.4:9.6,height=watch?3.38:4.3;
  const down=Math.max(0,-tilt),pivot=1.6;
  const dist=range*Math.cos(down)-(height-pivot)*Math.sin(down);
  const rise=range*Math.sin(down)+(height-pivot)*(Math.cos(down)-1);
  // Pull the camera up when the boom passes through a building.
  let lift=0;
  for(const o of car.solids){
    if(o.destroyed||!o.structural)continue;
    const u=x-o.x,v=z-o.z,along=u*dx+v*dz;
    if(along<0||along>dist+o.r||Math.abs(u*dz-v*dx)>o.r+1)continue;
    lift=Math.max(lift,Math.min(22,o.height+1));
  }
  const baseY=height+bump+lift,eyeY=baseY+rise;
  const level=Math.atan2((watch?6.1:1.55)+lift*.21-baseY,range+15);
  const elevation=Math.max(-1.39,Math.min(1.39,level+tilt));
  return {eye:[x-dist*dx,eyeY,z-dist*dz],
    aim:[x+15*dx,eyeY+(dist+15)*Math.tan(elevation),z+15*dz],fov:portrait?78:59};
}
function drawRig(put,car,quiet){
  const {s,heading:h}=car;
  const body=truckFrame(car,quiet),a=-h;
  const orange=0xe58222,ivory=0xe7ddbe,rubber=0x161c22,steel=0x566471,black=0x25292e;
  const roll=quiet?0:car.roll,pitch=quiet?0:car.pitch;
  // Per-vertex motion for the temporal resolve follows truck translation.
  function part(shape,u,y,v,w,b,d,col,mat=9,glow=0,ry=0,rx=0,rz=0){
    put(shape,...body.position(u,y,v),
      w,b,d,col,a+ry,rx+pitch,rz+roll,glow,car,mat);
  }
  const box=(...args)=>part('box',...args);
  const lamp=quiet?.74:.58+.62*Math.max(0,Math.cos(s.time*8))**5;
  // Raised fenders and stamped ribs catch the actual sky and lightning.
  box(0,1.19,-1.98,2.22,.41,1.68,orange,11);
  box(0,1.398,-1.96,1.18,.045,1.49,orange,11);
  for(const i of [-1,1]){
    box(i*.91,1.34,-1.96,.27,.20,1.71,orange,11);
    box(i*.735,1.407,-1.98,.04,.012,1.62,rubber);
    box(i*.687,1.41,-1.98,.025,.009,1.62,ivory);
    box(i*.946,1.449,-2.61,.125,.04,.086,0xffb544,9,.85);
  }
  // The footwell is hollow. Only the engine compartment and bed are solid.
  box(0,.446,0,1.94,.244,5.54,black);
  box(0,.936,-2.088,2.23,.74,1.464,orange,11);
  box(0,.936,1.95,2.23,.74,1.74,orange,11);
  box(0,1.315,-1.261,2.18,.185,.29,black);
  for(let j=0;j<4;j++)box(0,1.41,-1.15-j*.055,1.95,.013,.025,rubber);
  for(const i of [-1,1]){
    box(i*1.115,1.2,.09,.009,.134,5.39,ivory,11);
    box(i*1.115,1.025,0,.012,.177,5.64,rubber);
  }
  box(0,1.32,1.95,1.98,.1,1.74,rubber);
  box(0,1.40,2.736,2.24,.39,.16,orange,11);
  box(0,1.58,2.73,2.25,.069,.19,rubber);
  box(0,.69,2.88,2.39,.2,.22,steel);
  box(0,.68,2.997,.55,.204,.02,ivory);
  box(0,1.35,2.825,.59,.235,.025,black);
  box(0,1.17,-2.837,1.17,.36,.08,rubber);
  for(let j=-3;j<=3;j++)box(j*.155,1.15,-2.895,.046,.3,.09,steel);
  for(const i of [-1,1]){
    box(i*1.039,1.445,1.89,.17,.32,1.79,orange,11);
    box(i*1.04,1.617,1.88,.201,.067,1.84,black);
    box(i*1.134,.60,0,.17,.11,2.27,steel);
    box(i*.87,1.16,-2.847,.444,.235,.07,0xffedb6,9,1.32);
    box(i*.96,1.16,2.854,.224,.57,.097,0xe62314,9,car.brake?1.59:.76);
    box(i*.96,1.15,2.91,.22,.083,.038,ivory,9,car.speed<0?1.5:0);
    for(let j=0;j<4;j++)box(i*(.115+.216*j),.96,2.836,.122,.37,.03,
      j%2?0xff4b1a:0xffdc75,11,.28,0,0,-i*.57);
    for(const j of [-1,1]){
      const v=j*1.78,steering=j<0?-car.steer*.34:0;
      box(i*1.08,1.05,v,.255,.255,1.34,black);
      part('cyl',i*1.03,.57,v,1.08,.44,1.08,rubber,0,0,steering,0,Math.PI/2);
      part('cyl',i*1.03,.57,v,.62,.462,.62,steel,9,0,steering,0,Math.PI/2);
      part('cyl',i*1.03,.57,v,.35,.49,.35,black,9,0,steering,0,Math.PI/2);
      for(let k=0;k<6;k++){
        const rot=car.odometer/.54+k*Math.PI/3;
        box(i*1.27,.57+.22*Math.cos(rot),v+.22*Math.sin(rot),.064,.126,.051,ivory,9,0,steering,rot);
      }
    }
    for(const j of [-1,1])box(i*.84,2.47,.74*j,.118,.135,.16,rubber);
    box(i*.84,2.555,0,.081,.056,1.74,steel);
    box(i*.63,2.682,.785,.477,.137,.23,0xff9227,9,lamp);
  }
  box(0,2.586,.785,1.96,.087,.29,rubber);
  box(0,2.58,-.795,1.86,.112,.215,rubber);
  for(let j=-4;j<=4;j++)box(.18*j,2.61,-.901,.13,.073,.048,0xe1efff,9,1.12);
  // Cup anemometer, VHF whip and the instrument rack.
  part('cyl',.36,2.973,.784,.073,.89,.073,steel);
  part('cyl',-.88,2.48,1.68,.032,2.07,.032,black);
  for(let i=0;i<3;i++){
    const r=2.0944*i+car.spin;
    box(.36+.17*Math.sin(r),3.395,.784+.17*Math.cos(r),.037,.045,.34,ivory,9,0,r);
    part('cyl',.36+.34*Math.sin(r),3.395,.784+.34*Math.cos(r),.146,.133,.146,ivory);
  }
  for(let i=0;i<car.remaining;i++){
    part('cyl',(i-1)*.57,1.62,1.96,.455,.496,.455,ivory);
    part('cyl',(i-1)*.57,1.84,1.96,.48,.113,.48,orange,9,.32);
    part('cyl',(i-1)*.57,1.94,1.96,.145,.099,.145,0x6bffff,9,.86);
  }
  for(const p of car.probes){
    const glow=p.sample>=120?0x58ffcb:0xff9e2b;
    const y=Math.max(0,1.32-5*p.age*p.age);
    const mast=Math.min(1,Math.max(0,(p.age-.65)*3));
    const cyl=(dy,r,b,c,g=0)=>put('cyl',p.x,y+dy,p.z,r,b,r,c,0,0,0,g,null,9);
    cyl(.22,.93,.22,black);cyl(.44,.52,.41,ivory);cyl(.43,.55,.168,orange);
    cyl(.72+.32*mast,.075,.18+.64*mast,steel);
    cyl(.798+.64*mast,.202,.145,glow,lamp*1.39);
    for(let k=0;k<3;k++){
      const b=k*2.0944;
      put('box',p.x+.41*Math.sin(b),y+.22,p.z+.41*Math.cos(b),.093,.11,.64,orange,b,.21,0,0,null,9);
    }
  }
  if(car.tour){
    // Survey equipment stays on the east shoulder. The relay cabinet sits
    // south of the crosswalk, with the delineators centred on the stop.
    function station(at,z,stage){
      const x=-31,dist=Math.hypot(car.x-x,car.z-z);
      if(dist>220)return;
      const active=car.stage===stage,tint=active?0x64ffda:0xffac32;
      const beacon=active?1.12+(quiet?0:.16*Math.sin(s.time*3)):.53;
      const panel=(u,y,v,w,b,d,c,g=0)=>put('box',x+u,y,z+v,w,b,d,c,0,0,0,g,null,9);
      // Weatherproof cabinet, overhanging lid, and a road-facing radio.
      panel(0,.12,0,1.76,.24,2.25,steel);
      panel(0,.98,0,1.19,1.48,1.59,ivory);
      panel(0,1.59,0,1.21,.19,1.61,orange);
      panel(0,1.78,0,1.36,.13,1.77,black);
      panel(-.61,1.13,0,.06,.5,1.19,black);
      panel(-.65,1.18,0,.03,.15,.92,tint,.73);
      if(dist<65)for(let i=0;i<4;i++)panel(-.61,.44+i*.09,0,.046,.045,.88,steel);
      // Twin VHF elements and a slowly breathing centre beacon.
      panel(0,3.28,0,.17,2.9,.17,steel);
      panel(0,4.24,0,1.86,.13,.13,ivory);
      for(const i of [-1,1]){
        panel(.86*i,4.24,0,.068,1.7,.068,steel);
        panel(.86*i,5.05,0,.09,.16,.09,orange);
      }
      panel(0,4.73,0,.47,.12,.47,black);
      put('cyl',x,5,z,.42,.42,.42,tint,0,0,0,beacon,null,9);
      // The outer reflectors meet the 32 m radius just beyond the asphalt.
      for(const dz of [-31,-16,16,31]){
        const post=(y,w,b,c,g=0)=>put('cyl',-32.75,y,at+dz,w,b,w,c,0,0,0,g,null,9);
        post(.12,.46,.15,rubber);post(.68,.18,1.02,orange);
        post(.81,.19,.18,ivory,.32);post(1.15,.2,.16,tint,.68);
      }
    }
    station(-86,-73,'relay');
    station(471,470,'home');
  }
}
