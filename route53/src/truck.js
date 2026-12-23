// The hood in the driver's view, the exterior body and the instruments in
// the bed share a chassis transform. Local -Z is the front of the truck.
function truckView(car,external,watch,angle,quiet,portrait,tilt=0){
  const {s,x,z,heading:h}=car;
  const sx=Math.sin(h),cz=Math.cos(h),bump=quiet?0:car.chassis+car.shock*.06*Math.sin(s.time*67);
  const pitch=quiet?0:car.pitch;
  const a=(watch?Math.atan2(s.x-x,z-s.z):h)+angle;
  const dx=Math.sin(a),dz=-Math.cos(a);
  if(!external&&!watch){
    const eye=[x-.37*cz+.14*sx,1.89+bump,z-.37*sx-.14*cz];
    const slope=Math.tan(Math.atan(.071+pitch)+tilt);
    return {eye,aim:[eye[0]+dx*90,eye[1]+90*slope,eye[2]+dz*90],fov:portrait?78:60};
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
function drawRig(put,car,inside,quiet){
  const {s,heading:h,x,z}=car;
  const sx=Math.sin(h),cz=Math.cos(h),a=-h;
  const orange=0xe58222,ivory=0xe7ddbe,rubber=0x161c22,steel=0x566471,black=0x25292e;
  const roll=quiet?0:car.roll,pitch=quiet?0:car.pitch,heave=quiet?0:car.chassis;
  // Per-vertex motion for the temporal resolve follows truck translation.
  function part(shape,u,y,v,w,b,d,col,mat=9,glow=0,ry=0,rx=0,rz=0){
    put(shape,x+cz*u-sx*v,y+heave+roll*u-pitch*v,z+sx*u+cz*v,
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
  if(inside){
    // The cowl fills the space between the windshield and the hood.
    box(0,1.315,-.88,2.18,.185,.62,black);
    box(0,1.417,-1.113,2.165,.031,.065,rubber);
    for(let j=0;j<4;j++)box(0,1.41,-1.035+j*.055,1.95,.013,.025,rubber);
  }else{
    box(0,.57,0,1.94,.35,5.54,black);
    box(0,.98,0,2.23,.65,5.64,orange,11);
    box(0,1.2,.09,2.24,.134,5.39,ivory,11);
    box(0,1.025,0,2.245,.177,5.64,rubber);
    part('cabin',0,1.793,-.11,2.12,.84,2.57,0x234154,14);
    box(0,2.2,-.11,2.07,.13,2.02,orange,11);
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
      box(i*1.25,1.65,-.97,.39,.24,.17,black);
      box(i*1.235,1.66,-.88,.28,.156,.024,steel);
      box(i*1.047,1.766,.05,.082,.88,.144,black);
      box(i*1.047,1.766,.97,.14,.87,.159,orange,11,0,0,-.23);
      box(i*1.047,1.766,-1.213,.14,.87,.15,orange,11,0,0,.27);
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
        box(i*.77,2.32,.57*j,.118,.24,.16,rubber);
      }
      box(i*.765,2.434,0,.096,.066,1.74,steel);
      box(i*.63,2.548,.75,.477,.137,.23,0xff9227,9,lamp);
    }
    box(0,2.45,.75,1.96,.087,.29,rubber);
    box(0,2.444,-.707,1.86,.112,.215,rubber);
    for(let j=-4;j<=4;j++)box(.18*j,2.49,-.826,.13,.073,.048,0xe1efff,9,1.12);
    // Cup anemometer, VHF whip and the instrument rack.
    part('cyl',.36,2.79,.1,.073,.89,.073,steel);
    part('cyl',-.88,2.52,1.57,.032,2.07,.032,black);
    for(let i=0;i<3;i++){
      const r=2.0944*i+car.spin;
      box(.36+.17*Math.sin(r),3.165,.1+.17*Math.cos(r),.037,.045,.34,ivory,9,0,r);
      part('cyl',.36+.34*Math.sin(r),3.165,.1+.34*Math.cos(r),.146,.133,.146,ivory);
    }
    for(let i=0;i<car.remaining;i++){
      part('cyl',(i-1)*.57,1.62,1.96,.455,.496,.455,ivory);
      part('cyl',(i-1)*.57,1.84,1.96,.48,.113,.48,orange,9,.32);
      part('cyl',(i-1)*.57,1.94,1.96,.145,.099,.145,0x6bffff,9,.86);
    }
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
}
