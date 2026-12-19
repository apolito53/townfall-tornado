// A two-mile view across the county. All distances in meters.
// Part pivots are baked to world space once so a roof coming off is the same
// piece of geometry that was attached to the house in the preceding frame.
function makeTown(seed=53) {
  const objects=[], scenery=[], landmarks=[], streets=[];
  const PI=Math.PI, Q=PI/2, white=0xf7eccc, iron=0x4b5155, tire=0x28262a, wood=0xa97849;
  let state=seed>>>0;
  function rand(){ state=(Math.imul(state,1664525)+1013904223)>>>0; return state/4294967296; }
  const pick=a=>a[Math.floor(rand()*a.length)];
  const range=(a,b)=>a+rand()*(b-a);
  const mark=(label,x,z)=>landmarks.push({label,x,z});
  const ground=(x,z,w,d,col,y=0.024,ang=0)=>scenery.push(['plane',x,y,z,w,.01,d,col,ang,0,0,0,'base']);
  function entity(kind,x,z,r,ang=0,label=''){
    const item={kind,x,z,r,parts:[]};
    if(label) item.label=label;
    objects.push(item);
    const c=Math.cos(ang),s=Math.sin(ang);
    function part(shape,lx,y,lz,w,h,d,col,role='body',ry=0,rx=0,rz=0,glow=0) {
      item.parts.push([shape,x+c*lx+s*lz,y,z+c*lz-s*lx,w,h,d,col,ry+ang,rx,rz,glow,role]);
    }
    function box(...a){part('box',...a)}
    function disk(y,w,h,col,role){part('cyl',0,y,0,w,h,w,col,role)}
    return {item,part,box,disk};
  }
  const warm=[0xffcc6e,0xffe19b,0xffc063];
  const glass=[0x384950,0x506573,0x435b65,0x293c4a];
  function windowPane(box,x,y,z,w,h,ry=0,frame=true) {
    const lit=rand()<.32;
    if(frame) box(x,y,z,w+.28,h+.25,.12,white,'trim',ry);
    box(x+Math.sin(ry)*.076,y,z+Math.cos(ry)*.076,w,h,.1,lit?pick(warm):pick(glass),'trim',ry,0,0,lit?.58:0);
  }
  const siding=[0xebe5d9,0xadc3c3,0xeddaa2,0xe0bf9f,0x9baea4,0xc39984,0xb5a89d,0xded6cd,0x98b5c4];
  const roofs=[0x514b4d,0x735752,0x443c3a,0x46575d,0x743e35,0x514849,0x3e5050];
  function house(x,z,a,large=false) {
    const w=range(12,16), d=range(9.5,12), h=large?6.6:3.8, rh=range(2.4,3.5);
    const {box,part}=entity('house',x,z,8.5,a,large?'Two-story':'Ranch house');
    const wall=pick(siding), roof=pick(roofs), f=d/2+.03;
    ground(x,z,27,35,pick([0x7e9250,0x82944e,0x919e58,0x768e4e,0x78834a]),.027,a);
    box(0,.2,0,w+.7,.4,d+.7,0xb4a996,'base');
    box(0,.43,0,w,.16,d,wood,'base');
    for(const i of [-1,1]){
      box(i*(w/2-.16),h/2+.42,0,.36,h,d,wall,'wall');
      box(0,h/2+.42,i*(d/2-.16),w-.64,h,.36,wall,'wall');
      box(i*w*.23,h/2+.42,0,.2,h,d-.7,0xb5875b,'frame');
      for(const j of [-1,1]){
        box(i*(w/2-.5),h/2+.42,j*(d/2-.5),.28,h,.28,wood,'frame');
        windowPane(box,i*w*.31,2,j*f,2.25,1.62,j>0?0:PI);
        if(large) windowPane(box,i*w*.31,5,j*f,1.9,1.48,j>0?0:PI);
        windowPane(box,i*(w/2+.03),2,j*d*.25,1.6,1.5,i*Q,false);
      }
    }
    box(0,h+.35,0,w,.2,d,0xaa855f,'frame');
    box(0,h+.54,0,w+.8,.25,d+.9,white,'roof');
    part('roof',0,h+.65+rh/2,0,d+1.25,rh,w+1.2,roof,'roof',Q);
    box(w*.29,h+1.8,-d*.2,1.1,3.7,1.1,0x935747,'roof');
    box(0,1.73,f,1.5,2.65,.25,pick([0x824438,0x364f51,0x5a5a54]),'trim');
    box(0,.28,f+1.2,5,.5,2.6,0xbcb29e,'base');
    box(0,3.35,f+1,5.6,.27,2.9,roof,'roof',0,.17);
    for(const i of [-1,1])box(i*2.25,1.82,f+2.17,.23,2.9,.23,white,'frame');
    if(large)windowPane(box,0,5,f,1.65,1.5);
  }
  function barn(x,z,a=0) {
    const {box,part}=entity('barn',x,z,13,a,'Red barn');
    const red=pick([0xa33527,0xb23122,0xa3382b]), panel=0x982e21, slate=0x454750;
    box(0,.16,0,19,.32,25,0x918473,'base');
    for(const i of [-1,1]){
      // Four long roof panels per side. End caps are shed with the rafters.
      for(const j of [-1,1]){
        box(i*8.85,3.67,j*6,.31,7,12,red,'wall');
        box(i*7.18,9.4,j*6.2,6.05,.27,12.4,slate,'roof',0,0,-i*.79);
        box(i*2.53,12.32,j*6.2,5.66,.27,12.4,slate,'roof',0,0,-i*.30);
        box(i*8.57,3.76,j*8,.33,7.5,.33,wood,'frame');
      }
      for(let seam=-10;seam<=10;seam+=4) {
        box(i*7.18,9.56,seam,5.95,.09,.10,0x74757b,'roof',0,0,-i*.79);
        box(i*2.53,12.47,seam,5.4,.07,.10,0x74757b,'roof',0,0,-i*.30);
      }
      box(i*8.57,3.76,0,.33,7.5,.33,wood,'frame');
      box(0,7.08,i*8,17.35,.3,.4,wood,'frame');
      box(0,3.7,i*11.83,17.45,7,.36,red,'wall');
      box(0,9.37,i*11.84,10.4,4.53,.38,red,'roof');
      part('roof',0,12.32,i*11.85,10.4,1.56,.36,red,'roof');
      for(const j of [-1,1]){
        // Clipped gable halves behind the edge boards.
        part('roof',j*5.11,9.37,i*11.84,8.63,4.53,.29,red,'roof');
        box(j*7.18,9.4,i*12.38,6.07,.35,.22,white,'roof',0,0,-j*.79);
        box(j*2.53,12.32,i*12.38,5.66,.35,.22,white,'roof',0,0,-j*.30);
        box(j*8.87,3.73,i*12,.29,7,.29,white,'wall');
        box(j*2,3.02,i*12.1,3.91,5.64,.18,panel,'wall');
        for(const s of [-1,1])box(j*2,3.02,i*12.29,6.39,.19,.16,white,'trim',0,0,s*.94);
        box(j*4.06,3.13,i*12.24,.25,5.98,.16,white,'trim');
        windowPane(box,8.98*i,4.05,6*j,2.1,2.15,i*Q);
      }
      box(0,9.4,i*12.1,2.85,2.8,.2,white,'roof');
      box(0,9.4,i*12.25,2.36,2.28,.17,tire,'trim');
      box(0,6.05,i*12.29,9.6,.26,.26,white,'trim');
      box(0,7.22,i*12.16,18,.29,.19,white,'roof');
      box(i*9.06,7.26,0,.25,.28,24.9,white,'roof');
    }
    box(0,13.19,0,.42,.3,24.83,0x737979,'roof');
    box(0,13.93,0,2.34,1.8,2.4,white,'roof');
    part('roof',0,15.43,0,3.2,1.37,3.4,slate,'roof');
  }
  function silo(x,z,h=18,r=4,commercial=false){
    const {disk,part,box}=entity('silo',x,z,r,0,commercial?'Grain elevator':'Silo');
    disk(.2,2*r+1.1,.4,0x98958c,'base');
    disk(h*.315,2*r,.63*h,0xc1bdb2,'frame');
    disk(h*.815,2*r,.37*h,0xddd8c9,'wall');
    for(let i=1;i<=5;i++) disk(i*h/5,2*r+.16,.19,0x838a8d,i>=4?'wall':'frame');
    part('cone',0,h+1.76,0,r*2.22,3.63,r*2.22,commercial?0x6a787d:0x843427,'roof');
    disk(h+3.48,1.2,1,iron,'roof');
    box(0,h*.5,r,.82,h,.32,0x797872,'trim');
  }
  function waterTower(x,z) {
    const {box,part,disk}=entity('tower',x,z,9,0,'Water tower');
    disk(.2,18,.4,0x8d8c80,'base');
    disk(15,2.4,30,0x77818a,'frame');
    for(const i of [-1,1])for(const j of [-1,1]){
      box(i*4.55,15,j*4.55,.65,30,.65,0xe0dbc8,'frame',0,-j*.055,i*.055);
      for(let l=0;l<3;l++){
        box(0,5+l*9,j*(5.05-.49*l),.25,13.6-l*.7,.25,0xa49c91,'frame',0,0,i*.81);
        box(j*(5.05-.49*l),5+l*9,0,.25,13.6-l*.7,.25,0xa49c91,'frame',0,i*.81);
      }
    }
    part('rock',0,30,0,15.4,9,15.4,0xa2adb2,'wall');
    disk(34.2,15.5,8.6,white,'wall');
    disk(31,16.8,.53,iron,'wall');
    disk(34.2,15.68,2.4,0x9f382b,'wall');
    part('cone',0,40.4,0,16.9,4.1,16.9,0xd5d3ca,'roof');
    disk(43,.7,1.73,iron,'roof');
    part('rock',0,44,0,1,1,1,0xff4938,'trim',0,0,0,1);
  }
  function block(x,z,w,d,h,a=0,kind='office'){
    const {box}=entity(kind,x,z,(w+d)*.35,a,kind==='shop'?'Storefront':'Office');
    const facade=pick([0xb38d76,0x8f584a,0xbaa588,0xb7b5ac,0x99a5a6,0xbab2a9]);
    const col=pick(glass), accent=pick([0xb34734,0xe8a13e,0x487b77,0x506784]);
    box(0,.16,0,w+1.6,.32,d+1.6,0xaca797,'base');
    box(0,h/2,0,w*.5,h,d*.5,0x716962,'frame');
    for(const i of [-1,1]) {
      box(i*(w/2-1),h/2,0,2,h,d,facade,'wall');
      box(0,h/2,i*(d/2-1),w-4,h,2,facade,'wall');
      for(const j of [-1,1]) box(i*(w*.5-2.5),h*.48,j*(d*.5-2.5),1,h*.96,1,0x786559,'frame');
      for(let floor=2.7;floor<h-1;floor+=h>45?4.95:4.1) {
        const light=rand()<.105;
        box(0,floor,d*.5*i,w-2.9,2.03,.22,light?0xffbd68:col,'trim',0,0,0,light?.37:0);
        box(w*.5*i,floor,0,.22,2.03,d-3.15,col,'trim');
      }
      if(kind==='office') for(const j of [-1,1]){
        box(j*w*.22,h*.5,d*.5*i,.62,h,.47,facade,'wall');
        box(w*.5*i,h*.5,j*d*.22,.47,h,.62,facade,'wall');
      }
      box(0,h-.25,i*d/2,w,.56,.72,0xd1c8b1,'roof');
    }
    box(0,h+.19,0,w+.45,.49,d+.45,0x777470,'roof');
    box(-w*.2,h+1,d*.15,w*.26,1.6,d*.25,0xb8b2a4,'roof');
    box(w*.16,h+.8,-d*.14,3.3,1.2,3.3,0x979896,'roof');
    if(h>30) {
      box(0,h+4.5,0,.4,8.7,.4,iron,'roof');
      box(0,h+9,0,.7,.7,.7,0xff4926,'trim',0,0,0,1);
    }
    box(0,1.8,d/2+.18,3.7,3.5,.39,0x38494b,'wall');
    box(0,4.16,d/2+1,kind==='office'?8:w+.7,.56,3,kind==='office'?iron:accent,'trim');
    if(kind==='shop') {
      box(0,h+.92,d/2-1,w*.47,2.2,.58,accent,'roof');
      box(0,h+.94,d/2-.63,w*.39,1,.2,0xffd58c,'trim',0,0,0,.7);
    }
  }
  const paint=[0xf3e5d2,0xc54931,0x8e2426,0x234255,0x37363b,0x607480,0xdec57c,0x488aa3,0xbabcc1,0x39393b];
  function car(x,z,a,v=0,style=''){
    const truck=style==='pickup'||(!style && rand()<.27), tractor=style==='tractor';
    const {box,item,part}=entity('car',x,z,2.5,a,tractor?'Tractor':truck?'Pickup':'Car');
    if(v) item.traffic={vx:Math.round(Math.sin(a))*v,vz:Math.round(Math.cos(a))*v,min:-1150,max:1150};
    const col=tractor?0x608531:style==='pickup'?0xb23923:pick(paint);
    if(tractor) {
      box(0,1,0,1.66,1,4.65,col);
      box(0,1.52,1,1.68,.68,2,col);
      box(0,2.2,-1,1.84,1.8,1.95,0x475856);
      box(0,3.21,-1,2,.3,2.1,col);
      box(-.48,2.33,1.5,.16,1.6,.17,iron);
    } else {
      box(0,.83,0,2.08,.88,truck?5.4:4.75,col);
      box(0,1.62,truck?.37:-.2,1.88,.78,truck?2:2.62,0x384753);
      box(0,2.03,truck?.37:-.2,1.88,.12,truck?2:2.58,col);
      if(truck)box(0,1.27,-1.61,1.77,.1,1.72,0x393738);
      for(const i of [-1,1]) {
        box(i*.7,1,truck?2.71:2.39,.5,.24,.09,0xffe5a1,'body',0,0,0,v?.94:.25);
        box(i*.77,.88,truck?-2.71:-2.39,.4,.22,.09,0xe53626,'body',0,0,0,v?.75:0);
      }
    }
    for(const i of [-1,1])for(const j of [-1,1]){
      const r=tractor?(j<0?1.1:.65):.44;
      part('cyl',i*(tractor?1.12:.98),r+.062,j*1.58,2*r,tractor?.77:.34,2*r,tire,'body',0,0,Q);
      if(tractor)part('cyl',i*1.53,r+.062,j*1.58,r,.12,r,0xe7ba40,'body',0,0,Q);
    }
  }
  function fence(x,z,n,a=0) {
    const c=Math.cos(a),s=Math.sin(a);
    for(let i=0;i<n;i++) {
      const {box}=entity('fence',x+4*i*c,z-4*i*s,2,a);
      box(-1.9,.85,0,.24,1.7,.24,0xa38258);
      if(i===n-1) box(1.9,.85,0,.24,1.7,.24,0xa38258);
      for(const y of [.65,1.33])box(0,y,.13,4,.22,.15,0xd4bd90);
    }
  }
  function bale(x,z,a=0) {
    const {part}=entity('prop',x,z,1.3,a,'Hay bale');
    part('cyl',0,1.04,0,2.07,2.4,2.07,0xd69c43,'body',0,0,Q);
    for(const i of [-1,1])part('cyl',i*.73,1.04,0,2.13,.1,2.13,0x977041,'body',0,0,Q);
  }
  function pole(x,z,a=0) {
    const {part,box}=entity('pole',x,z,1.4,a,'Transformer');
    box(0,5.6,0,.37,11.2,.37,0x77573b);
    box(0,10.52,0,4.2,.25,.32,0x634c39);
    for(const i of [-1,1])box(i*1.75,10.84,0,.21,.57,.22,0x77a5a9);
    part('cyl',0,9,.51,.82,1.35,.82,0x9da5a1);
  }
  const greens=[0x576d36,0x435e33,0x4b682c,0x758140,0x69823b,0x405532,0x6b772e,0x748653];
  const brights=[0xb98c36,0xb1652a,0x989235,0xa9482a];
  function tree(x,z,scale=1) {
    const h=range(6.3,12.6)*scale,t=rand(),r=h*(t<.25?.23:.35);
    const {box,part}=entity('tree',x,z,r);
    box(0,h*.29,0,h*.056,h*.57,h*.056,0x564335);
    if(t<.25) {
      part('cone',0,h*.46,0,r*2,h*.59,r*2,0x2c5140);
      part('cone',0,h*.7,0,r*1.57,h*.67,r*1.57,0x3c6240);
    } else {
      const col=pick(t>.85?brights:greens);
      part('rock',0,h*.69,0,r*1.9,h*.65,r*1.82,col,'body',rand()*PI);
      part('rock',r*.57,h*.59,r*.19,r*1.32,h*.46,r*1.48,col,'body',rand()*PI);
      if(rand()<.56)part('rock',-r*.39,h*.66,r*.51,r*1.41,h*.52,r*1.41,col,'body',rand()*PI);
    }
  }
  // Roads use fixed orthogonal spines. Their shoulder, surface and paint
  // occupy distinct layers. Local paint is broken at each intersection.
  function road(ew,at,min,max,w,major=false){
    streets.push({ew,at,min,max,w,major});
  }
  function drawRoad({ew,at,min,max,w,major}){
    function strip(offset,width,along,len,c,y) {
      if(ew) ground(along,at+offset,len,width,c,y);
      else ground(at+offset,along,width,len,c,y);
    }
    const mid=(min+max)/2;
    strip(0,w+3,mid,max-min,0x988c73,ew?.052:.043);
    strip(0,w,mid,max-min,major?0x4b4a4c:0x626163,ew?.081:.066);
    const crosses=streets.filter(t=>t.ew!==ew&&at>=t.min&&at<=t.max).sort((a,b)=>a.at-b.at);
    let begin=min;
    function paint(end) {
      const center=(begin+end)*.5, len=end-begin;
      if(len<=0)return;
      for(const i of [-1,1]){
        if(major)strip(i*.27,.32,center,len,0xfacb6b,ew?.105:.094);
        if(w>=10)strip(i*(w/2-.7),.32,center,len,0xe3ddc7,ew?.107:.095);
      }
      if(w>=9&&!major) for(let n=begin+7;n<end-4;n+=15)strip(0,.25,n,5,0xf8ce79,.112);
    }
    for(const cross of crosses){
      if(cross.at<min||cross.at>max)continue;
      paint(cross.at-cross.w*.5);
      begin=cross.at+cross.w*.5;
    }
    paint(max);
  }
  function onRoad(x,z,pad=0){
    return streets.some(l=>Math.abs((l.ew?z:x)-l.at)<l.w*.5+pad && (l.ew?x:z)>l.min-pad && (l.ew?x:z)<l.max+pad);
  }
  road(false,-40,-1830,1830,13,true);
  road(false,140,-520,409,10);
  road(false,-220,-520,409,10);
  for(const x of [-120,40])road(false,x,-253,96,10);
  for(const x of [-700,700])road(false,x,-1190,1160,8);
  road(true,409,-1900,1900,13,true);
  for(const z of [324,232,145])road(true,z,-220,140,8);
  for(const z of [96,8,-86,-172,-253])road(true,z,-220,140,10);
  for(const z of [772,-520,-876])road(true,z,-1180,1180,8);
  streets.forEach(drawRoad);
  // Tarmac and driveways on the southern end of the feed road.
  mark('Red Barn',6,449);
  ground(13,462,86,83,0xa7905e);
  ground(-17,441,11,54,0xbdac87,.031);
  ground(5,469,55,10,0xbdac87,.033);
  barn(6,449);
  silo(25,448,20);
  silo(36,446,16);
  fence(-12,482,5);
  fence(20,482,6);
  fence(-19,482,7,-Q);
  fence(43,486,8,-Q);
  for(const [x,z] of [[-7,474],[12,488],[7,477],[-11,476],[15,475],[15,472],[-14,492],[34,468]])bale(x,z,range(-1,1));
  car(-12,462,-.7,0,'tractor'); car(22,468,.32,0,'pickup');
  house(-21,527,PI,true); tree(-8,520,.95);
  for(const [x,z] of [[-23,456],[-27,443],[-27,480],[34,476],[54,459],[-19,429],[53,437],[31,504],[-27,510]])tree(x,z,1.22);
  // Maple Grove. The first two rows leave a direct line from the farm to
  // the storefronts, with one garage/parking strip per residential lot.
  mark('Maple Grove',4,273);
  for(const [roadZ,side] of [[324,1],[324,-1],[232,1],[232,-1],[145,1]]) {
    const z=roadZ+24*side, a=side>0?PI:0;
    ground(-40,roadZ+side*6.7,344,2.05,0xbeb8a9,.041);
    for(const base of [-203,-23])for(let i=0;i<5;i++) {
      const x=base+33*i+range(-2,2);
      house(x,z,a,rand()<.35);
      ground(x+10,z-side*7,4.65,24,0xb9aea1,.035);
      ground(x,z-side*11,1.48,14,0xcabea8,.038);
      if(rand()<.8)car(x+10,z-side*5,a);
      tree(x-10,z-9*side,.83);
      if(rand()<.75)tree(x+10,z+9*side,.81);
      if(rand()<.42)fence(x-10,z+16*side,6);
      const {box}=entity('prop',x-3,roadZ+side*8.8,.6,a,'Mailbox');
      box(0,.66,0,.16,1.3,.16,wood); box(0,1.4,0,.53,.46,.87,0x3e5263);
      box(.3,1.71,0,.09,.48,.21,0xb53322);
    }
  }
  // Downtown has a layered skyline with distinct stepped silhouettes.
  mark('Downtown',-3,-46);
  for(const [x,w] of [[-170,100],[-80,80],[0,80],[90,100]]){
    for(const [z,d] of [[52,88],[-39,94],[-129,86],[-212.5,81]]){
      ground(x,z,w-11,d-11,0xb5afa3,.032);
      ground(x,z,w-19,d-19,0x85817b,.038);
      if(x===90 && z===52) {
        ground(x,z,w-21,d-21,0x78944e,.042);
        waterTower(x,z);
        for(let i=0;i<12;i++)tree(x+Math.cos(i*PI/6)*28,z+Math.sin(i*PI/6)*24,.8);
        continue;
      }
      const tall=(x===0||x===-80) && z<0 && z>-200;
      for(const i of [-1,1])for(const j of [-1,1]){
        const px=x+i*w*.195,pz=z+j*d*.195;
        const h=tall?range(21,67):z===52?range(7.4,13):range(9.5,26);
        block(px,pz,range(19,w*.312),range(20,d*.305),h,j>0?0:PI,h>16?'office':'shop');
        if(rand()<.65)car(px,pz+j*(.305*d-8.2),rand()<.5?Q:-Q);
      }
      tree(x-w/2+9,z+2,.76);
      tree(x+w/2-9,z-2,.77);
    }
  }
  function grainYard(x,z){
    ground(x,z,110,106,0x9b9079);
    for(const j of [-1,1])for(let i=-1;i<=1;i++) silo(x+i*13.6,z+j*6.8,25,6,true);
    block(x+32,z,19,27,42,0,'office');
    block(x-3,z+31,54,15,10,0,'shop');
    car(x+40,z+36,Q,0,'pickup');
  }
  mark('Grain Co.',-316,40); grainYard(-316,40);
  grainYard(344,-338);
  function farm(x,z){
    ground(x,z,113,85,0xa39668);
    barn(x,z);
    silo(x-18,z+2,range(13,21)); house(x+32,z+3,0,true);
    car(x+14,z+21,1.1,0,'tractor');
    for(let i=0;i<5;i++)bale(x-28+i*4,z+20,rand());
    for(let i=0;i<10;i++)tree(x-45+i*10+range(-2,2),z+range(-40,-28));
    fence(x+2,z+36,12);
  }
  for(const coords of [[-520,535],[559,603],[-857,241],[867,76],[-406,-399],[486,-709],[-532,-737],[203,924],[-960,911],[929,898],[-959,-769],[932,-624],[30,-638]])farm(...coords);
  mark('West Ridge',-532,-737); mark('East Fields',559,603);
  // Interleave crossing traffic in a 2.3 km loop. Both directions share
  // a clock, with enough room at the junction to jitter car spacing.
  const spacing=2300/24;
  const wrap=value=>value-2300*Math.floor((value+1150)/2300);
  const cruise=range(15,18);
  for(const s of [-1,1])for(let i=0;i<24;i++){
    const t=spacing*i;
    car(wrap(-40+t+range(-11,11)),409+2.84*s,s*Q,cruise);
    car(-40-s*2.84,wrap(409+t+spacing*.5+range(-11,11)),s>0?0:PI,cruise);
  }
  for(let i=-1070;i<=1070;i+=38) {
    if(!onRoad(i,420,2)) pole(i,420,Q);
    if(!onRoad(-49,i,2)) pole(-49,i);
    if(!onRoad(150,i,2)&&Math.abs(i)<500) pole(150,i);
  }
  // Route 53. Box segments on the sign are actual geometry, visible from
  // the approach along Main Street and carried away like any other prop.
  function station(x,z) {
    ground(x,z,72,80,0x8c877e,.03);
    ground(x+31,z+11,22,26,0x8c877e,.031);
    ground(x+8,z-29,21,39,0x8c877e,.032);
    block(x-17,z-19,29,15,6,0,'shop');
    const {box}=entity('shop',x+6,z+7,13,0,'Route 53');
    for(const i of [-1,1]){
      box(i*9,.21,0,2,.38,11,white,'base');
      box(i*9,3.1,0,.69,6,.66,0xad3825,'frame');
      for(const j of [-1,1]){
        box(i*9,1.25,j*2.81,1.21,2,1.63,0xda3924,'wall');
        box(i*9,2.1,j*2.81,1.25,.71,1.69,white,'trim');
      }
    }
    box(0,6.24,0,27,.95,13,0xbb3322,'roof');
    box(0,6.63,0,27.15,.24,13.15,0xffdb83,'roof',0,0,0,.45);
    box(0,6.94,0,26.8,.45,12.8,0xdedaca,'roof');
    for(const i of [-1,1]) car(x+6+i*12,z+7,0);
    const sign=entity('prop',x+27,z+27,3.1,-.17,'53 sign');
    sign.box(0,4.3,0,.79,8.6,.8,iron);
    sign.box(0,11,0,7.4,6.42,.66,0xf6cba1);
    sign.box(0,11,0,7,6.02,.72,0xc03227);
    function stroke(dx,y,w,h){ sign.box(dx,y+11,.42,w,h,.13,0xffd276,'body',0,0,0,.95); }
    for(const i of [-1,1]){
      for(let k=-1;k<=1;k++)stroke(i*1.54,k*2.22,2.4,.56);
      stroke(i*1.54+.94,-1.1,.56,2.1);
      stroke(i*2.48,1.1,.56,2.1);
    }
    for(let k=0;k<7;k++)tree(x-44,z-31+k*10,1.1);
    fence(x-31,z+41,11);
  }
  station(-90,465);
  // Shelterbelts frame the fields. Keep them out of town, landmark plots
  // and roads, and leave long sightlines across the center of each field.
  const reserved=new Map();
  function reserve(o){
    const r=o.kind==='tree'?3.2:o.r+4;
    for(let i=Math.floor((o.x-r)/32);i<=Math.floor((o.x+r)/32);i++)
      for(let j=Math.floor((o.z-r)/32);j<=Math.floor((o.z+r)/32);j++){
        const key=i*128+j;
        if(!reserved.has(key))reserved.set(key,[]);
        reserved.get(key).push({x:o.x,z:o.z,r});
      }
  }
  for(const o of objects)if(!o.traffic)reserve(o);
  function clear(x,z){
    const nearby=reserved.get(Math.floor(x/32)*128+Math.floor(z/32));
    return !onRoad(x,z,5) && !(x>-240&&x<165&&z>-275&&z<554)
      && !nearby?.some(o=>Math.abs(x-o.x)<o.r&&Math.abs(z-o.z)<o.r);
  }
  for(let i=0;i<75;i++) {
    const x=range(-1170,1170),z=range(-1170,1170),ew=rand()<.5;
    for(let j=-9;j<10;j++){
      const px=x+(ew?j*8:0)+range(-3.6,3.6),pz=z+(!ew?j*8:0)+range(-3.6,3.6);
      if(rand()<.81 && clear(px,pz) && objects.length<2270){
        tree(px,pz,range(.7,1.7));
        reserve(objects[objects.length-1]);
      }
    }
  }
  return {objects,scenery,landmarks};
}
