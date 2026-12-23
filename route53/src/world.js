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
  // Material indices match the renderer. Cosmetic variation has a separate
  // random stream so repaints never change a street layout or a replay.
  const asphalt=1,lawn=2,cement=3,leaf=4,timber=5,pane=6,shingle=7,sidingMat=8,
    metal=9,brick=10,enamel=11,straw=12,marking=13,windshield=14;
  let art=(seed+93177)>>>0;
  const vary=()=>((art=(Math.imul(art,22695477)+1)>>>0)/4294967296);
  const tint=(rgb,f)=>{
    const at=i=>Math.min(255,Math.round((rgb>>i&255)*f))<<i;
    return at(0)|at(8)|at(16);
  };
  const ground=(x,z,w,d,col,y=.024,ang=0,mat=cement)=>
    scenery.push(['plane',x,y,z,w,.01,d,col,ang,0,0,0,'base',mat]);
  function entity(kind,x,z,r,ang=0,label=''){
    const item={kind,x,z,r,parts:[]};
    if(label) item.label=label;
    objects.push(item);
    const c=Math.cos(ang),s=Math.sin(ang);
    const make=(shape,lx,y,lz,w,h,d,col,role='body',ry=0,rx=0,rz=0,glow=0,mat=0)=>
      [shape,x+c*lx+s*lz,y,z+c*lz-s*lx,w,h,d,col,ry+ang,rx,rz,glow,role,mat];
    const part=(...a)=>item.parts.push(make(...a));
    const box=(...a)=>part('box',...a);
    const disk=(y,w,h,col,role,mat=metal)=>part('cyl',0,y,0,w,h,w,col,role,0,0,0,0,mat);
    // Extra trim follows its parent's failure stage. Geometry in detail
    // cannot spawn new collision bodies or influence the simulation seed.
    const fine=(...a)=>(item.detail??=[]).push(make(...a));
    const trim=(...a)=>fine('box',...a);
    return {item,part,box,disk,fine,trim};
  }
  const warm=[0xffcc6e,0xffe19b,0xffc063];
  const glass=[0x334751,0x446274,0x344a56,0x213846];
  function windowPane(box,x,y,z,w,h,ry=0,frame=true) {
    const lit=rand()<.32;
    if(frame) box(x,y,z,w+.28,h+.25,.12,white,'trim',ry);
    box(x+Math.sin(ry)*.076,y,z+Math.cos(ry)*.076,w,h,.1,lit?pick(warm):pick(glass),'trim',ry,0,0,lit?.58:0,pane);
  }
  const siding=[0xebe5d9,0xadc3c3,0xeddaa2,0xe0bf9f,0x9baea4,0xc39984,0xb5a89d,0xded6cd,0x98b5c4];
  const roofs=[0x514b4d,0x735752,0x443c3a,0x46575d,0x743e35,0x514849,0x3e5050];
  function house(x,z,a,large=false) {
    const w=range(12,16), d=range(9.5,12), h=large?6.6:3.8, rh=range(2.4,3.5);
    const {box,part,trim,fine}=entity('house',x,z,8.5,a,large?'Two-story':'Ranch house');
    const wall=pick(siding), roof=pick(roofs), f=d/2+.03;
    const shutters=[0x465047,0x485668,0x7a3730,0x33494b][Math.floor(vary()*4)];
    const finish=vary()<.23?brick:sidingMat, pitch=h+.65;
    const garden=tint(0x546535,.73+.43*vary());
    ground(x,z,27,35,pick([0x7e9250,0x82944e,0x919e58,0x768e4e,0x78834a]),.027,a,lawn);
    box(0,.2,0,w+.7,.4,d+.7,0xb4a996,'base',0,0,0,0,cement);
    box(0,.43,0,w,.16,d,wood,'base');
    for(const i of [-1,1]){
      box(i*(w/2-.16),h/2+.42,0,.36,h,d,wall,'wall',0,0,0,0,finish);
      box(0,h/2+.42,i*(d/2-.16),w-.64,h,.36,wall,'wall',0,0,0,0,finish);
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
    part('roof',0,h+.65+rh/2,0,d+1.25,rh,w+1.2,roof,'roof',Q,0,0,0,shingle);
    box(w*.29,h+1.8,-d*.2,1.1,3.7,1.1,0x935747,'roof',0,0,0,0,brick);
    box(0,1.73,f,1.5,2.65,.25,pick([0x824438,0x364f51,0x5a5a54]),'trim');
    box(0,.28,f+1.2,5,.5,2.6,0xbcb29e,'base');
    box(0,3.35,f+1,5.6,.27,2.9,roof,'roof',0,.17,0,0,shingle);
    for(const i of [-1,1])box(i*2.25,1.82,f+2.17,.23,2.9,.23,white,'frame');
    if(large)windowPane(box,0,5,f,1.65,1.5);
    // Add a front-facing gable, boarding or a pair of small dormers.
    const style=vary();
    function gable(cx,width,rise) {
      const face=f+.81,depth=face-.23;
      fine('roof',cx,pitch+rise*.5,face-depth*.5,width,rise,depth,roof,'roof',0,0,0,0,shingle);
      fine('roof',cx,pitch+rise*.46,face+.018,width*.97,rise*.92,.1,wall,'roof',0,0,0,0,sidingMat);
      trim(cx,pitch-.06,face-.28,width+.12,.21,.94,white,'roof');
      for(const i of [-1,1])
        trim(cx+i*width*.25,pitch+rise*.5,face+.09,Math.hypot(width/2,rise)+.19,.18,.21,
          white,'roof',0,0,-i*Math.atan(2*rise/width));
      trim(cx,pitch+rise*.34,face+.11,width*.29,rise*.52,.14,white,'roof');
      trim(cx,pitch+rise*.34,face+.2,width*.23,rise*.42,.065,shutters,'roof');
    }
    if(style<.43)gable(0,5.39+vary()*1.45,rh*.71);
    else if(style<.72)for(const i of [-1,1])gable(i*w*.28,3.26,rh*.73);
    for(const i of [-1,1]){
      // Split sash windows with shutters, fascia and corner boards.
      for(const j of [-1,1]){
        const dx=i*w*.31,face=j*(f+.157);
        trim(i*(w/2-.064),h/2+.42,j*(d/2-.065),.26,h,.26,white,'wall');
        trim(dx,2,face,2.32,.1,.07,white,'trim');
        if(large)trim(dx,5,face,1.99,.1,.07,white,'trim');
        if(j>0){
          for(const k of [-1,1])trim(dx+1.5*k,2,f+.078,.43,1.88,.17,shutters,'trim');
          trim(dx,2,face,.085,1.63,.06,white,'trim');
        }
      }
      fine('roof',i*(w/2+.612),pitch+rh*.456,0,d+.37,rh*.91,.082,wall,'roof',Q,0,0,0,finish);
      trim(i*(w/2+.692),pitch+rh*.29,0,.13,rh*.36,1.27,shutters,'roof');
      trim(i*1.72,1.49,f+2.17,1.28,.13,.16,white,'trim');
      trim(i*1.14,.98,f+2.17,.14,1.01,.14,white,'trim');
      for(let j=0;j<2;j++){
        const u=1.4+vary()*.85;
        fine('crown',i*(3.79+1.74*j),u*.27,f+1.05,2.34,u*.81,2.02,tint(garden,.87+vary()*.26),
          'trim',vary()*PI,0,0,0,leaf);
      }
    }
    trim(w*.29,h+3.67,-d*.2,1.33,.19,1.33,iron,'roof');
    trim(0,pitch+rh,0,w+1.25,.15,.24,tint(roof,1.23),'roof');
    trim(0,2.21,f+.145,.83,.98,.11,0xffc061,'trim',0,0,0,.37,pane);
    trim(0,.15,f+2.81,2.34,.3,.65,0xc0b69c,'base');
  }
  function barn(x,z,a=0) {
    const {box,part,trim,fine}=entity('barn',x,z,13,a,'Red barn');
    const red=pick([0xa33527,0xb23122,0xa3382b]), panel=0x982e21, slate=0x454750;
    box(0,.16,0,19,.32,25,0x918473,'base');
    for(const i of [-1,1]){
      // Four long roof panels per side. End caps are shed with the rafters.
      for(const j of [-1,1]){
        box(i*8.85,3.67,j*6,.31,7,12,red,'wall',0,0,0,0,timber);
        box(i*7.18,9.4,j*6.2,6.05,.27,12.4,slate,'roof',0,0,-i*.79,0,metal);
        box(i*2.53,12.32,j*6.2,5.66,.27,12.4,slate,'roof',0,0,-i*.30,0,metal);
        box(i*8.57,3.76,j*8,.33,7.5,.33,wood,'frame');
      }
      for(let seam=-10;seam<=10;seam+=4) {
        box(i*7.18,9.56,seam,5.95,.09,.10,0x74757b,'roof',0,0,-i*.79);
        box(i*2.53,12.47,seam,5.4,.07,.10,0x74757b,'roof',0,0,-i*.30);
      }
      box(i*8.57,3.76,0,.33,7.5,.33,wood,'frame');
      box(0,7.08,i*8,17.35,.3,.4,wood,'frame');
      box(0,3.7,i*11.83,17.45,7,.36,red,'wall',0,0,0,0,timber);
      box(0,9.37,i*11.84,10.4,4.53,.38,red,'roof',0,0,0,0,timber);
      part('roof',0,12.32,i*11.85,10.4,1.56,.36,red,'roof',0,0,0,0,timber);
      for(const j of [-1,1]){
        // Clipped gable halves behind the edge boards.
        part('roof',j*5.11,9.37,i*11.84,8.63,4.53,.29,red,'roof',0,0,0,0,timber);
        box(j*7.18,9.4,i*12.38,6.07,.35,.22,white,'roof',0,0,-j*.79);
        box(j*2.53,12.32,i*12.38,5.66,.35,.22,white,'roof',0,0,-j*.30);
        box(j*8.87,3.73,i*12,.29,7,.29,white,'wall');
        box(j*2,3.02,i*12.1,3.91,5.64,.18,panel,'wall',0,0,0,0,timber);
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
    part('roof',0,15.43,0,3.2,1.37,3.4,slate,'roof',0,0,0,0,metal);
    // Hayloft hatch, board-and-batten sides and a vented cupola.
    for(const i of [-1,1]){
      for(let k=-10;k<=10;k+=2) trim(i*9.05,3.76,k,.16,6.79,.11,tint(red,.83),'wall');
      for(const j of [-1,1]){
        trim(9.19*i,4.05,6*j,.1,.13,2.22,white,'trim');
        trim(9.19*i,4.05,6*j,.11,2.19,.13,white,'trim');
        trim(6.37*j,3.68,12.1*i,.16,6.71,.13,tint(red,.81),'wall');
        trim(4.19*j,5.53,12.31*i,.6,.42,.17,iron,'trim');
      }
      trim(0,3.05,i*12.32,.18,5.74,.13,white,'trim');
      trim(0,.42,i*12.32,8.28,.21,.15,white,'trim');
      trim(0,10.93,i*12.82,.34,.32,1.71,wood,'roof',0,0,0,0,timber);
      fine('cyl',0,10.53,i*13.51,.49,.18,.49,iron,'roof',0,0,Q);
      trim(0,8.71,i*12.36,2.27,.72,.26,0xc18c3e,'trim',0,0,0,0,straw);
      trim(0,14.05,i*1.25,1.71,1.17,.16,iron,'roof');
      trim(i*1.22,14.05,0,.15,1.17,1.66,iron,'roof');
      for(let j=-1;j<=1;j++){
        trim(0,14.05+j*.28,i*1.37,1.62,.094,.15,0xc3beac,'roof');
        trim(i*1.31,14.05+j*.28,0,.14,.094,1.61,0xc3beac,'roof');
      }
    }
    // Wind vane on the ridge.
    trim(0,16.87,0,.09,1.79,.09,iron,'roof');
    trim(0,17.4,0,2.02,.1,.12,iron,'roof',.55);
    fine('cone',.83,17.4,-.51,.54,.69,.53,iron,'roof',.55,0,-Q);
    trim(-.65,17.4,.4,.57,.51,.1,iron,'roof',.55);
  }
  function silo(x,z,h=18,r=4,commercial=false){
    const {disk,part,box,trim,fine}=entity('silo',x,z,r,0,commercial?'Grain elevator':'Silo');
    disk(.2,2*r+1.1,.4,0x98958c,'base');
    disk(h*.315,2*r,.63*h,0xc1bdb2,'frame');
    disk(h*.815,2*r,.37*h,0xddd8c9,'wall');
    for(let i=1;i<=5;i++) disk(i*h/5,2*r+.16,.19,0x838a8d,i>=4?'wall':'frame');
    part('cone',0,h+1.76,0,r*2.22,3.63,r*2.22,commercial?0x6a787d:0x843427,'roof',0,0,0,0,metal);
    disk(h+3.48,1.2,1,iron,'roof');
    box(0,h*.5,r,.82,h,.32,0x797872,'trim',0,0,0,0,metal);
    // Galvanized steel ladder and grain chute.
    for(const i of [-1,1]){
      trim(i*.48,h*.5+.48,r+.29,.093,h+.95,.13,iron,'trim');
      trim(i*r,h*.51,0,.3,h*.98,.31,0xb1b7b4,'wall',0,0,0,0,metal);
    }
    for(let y=.64;y<h+.79;y+=.51)trim(0,y,r+.3,.96,.071,.095,iron,'trim');
    fine('cyl',0,h+4.01,0,1.58,.14,1.58,0x8e9ba1,'roof',0,0,0,0,metal);
    if(!commercial){
      fine('cyl',-r-.31,h*.5,0,.67,h,.67,0x717a7c,'frame',0,0,0,0,metal);
      const mid=-(r+.36)*.5;
      fine('cyl',mid,h+1.53,0,.62,Math.hypot(r+.36,3.2),.62,0x8a9396,
        'roof',0,0,-Math.atan((r+.36)/3.2),0,metal);
    }
  }
  function sign53(stroke){
    for(const i of [-1,1]){
      for(let k=-1;k<=1;k++)stroke(i*1.54,k*2.22,2.4,.56);
      stroke(i*1.54+.94,-1.1,.56,2.1);
      stroke(i*2.48,1.1,.56,2.1);
    }
  }
  function waterTower(x,z) {
    const {box,part,disk,trim,fine}=entity('tower',x,z,9,0,'Water tower');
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
    // Safety rail around the tank. The ten spans follow its faceted wall.
    for(let i=0;i<10;i++){
      const a=i*PI/5;
      trim(Math.sin(a)*7.9,32.34,Math.cos(a)*7.9,5.16,.11,.11,white,'wall',a);
      trim(Math.sin(a+PI/10)*8.28,31.77,Math.cos(a+PI/10)*8.28,.11,1.2,.11,white,'wall',a);
    }
    for(const i of [-1,1])trim(i*.55,15.5,1.54,.12,30.7,.13,iron,'frame');
    for(let y=.64;y<29;y+=.64)trim(0,y,1.55,1.22,.085,.12,0xbebab2,'frame');
    for(const a of [-PI/5,PI/5,PI]){
      // Raised enamel 53 roundels facing the downtown approaches.
      const s=Math.sin(a),c=Math.cos(a);
      fine('cyl',s*7.54,34.96,c*7.54,5.84,.34,5.84,0x9f382b,'wall',a,Q,0,0,metal);
      fine('cyl',s*7.72,34.96,c*7.72,5.29,.13,5.29,white,'wall',a,Q);
      sign53((x,y,w,h)=>trim(s*7.84+c*x*.63,34.96+y*.63,c*7.84-s*x*.63,w*.63,h*.63,.12,0x9f382b,'wall',a));
    }
  }
  // Raised neon tubes. Each connected path is a string of x,y pairs
  // on a 3 by 4 grid. Gaps separate strokes of the same letter.
  const glyph={
    A:'000314243330 0232', B:'000424332202 22312000', C:'34040030',
    D:'00042433312000', E:'34040030 0222', F:'000434 0222', G:'340400303212',
    I:'0434 1410 0030', K:'0004 0234 0230', L:'040030', M:'0004123430',
    N:'00043034', O:'0004343000', P:'0004343202', R:'0004343202 1230',
    S:'340402323000', T:'0434 1410', U:'04003034', "'":'1413', '-':'0232'
  };
  function neon(trim,label,width,y,z,role){
    const scale=width/(label.length*4.4-1.4), stroke=.5*scale;
    for(let i=0;i<label.length;i++)for(const path of glyph[label[i]].split(' ')){
      for(let j=2;j<path.length;j+=2){
        const u=+path[j-2], v=+path[j-1], dx=+path[j]-u, dy=+path[j+1]-v;
        const cx=label[i]==='I'&&dx===0?1.5:u+dx*.5;
        trim((i*4.4+cx)*scale-width*.5,y+(v+dy*.5-2)*scale,z,
          scale*Math.hypot(dx,dy)+stroke,stroke,.095,0xffcf79,role,0,0,Math.atan2(dy,dx),.82);
      }
    }
  }
  function block(x,z,w,d,h,a=0,kind='office'){
    const {box,trim,fine}=entity(kind,x,z,(w+d)*.35,a,kind==='shop'?'Storefront':'Office');
    const plaster=pick([0xbf9578,0x994f41,0xc2a578,0xcabbb0,0xa1b4b7,0xc4b9a8]);
    const col=pick(glass), accent=pick([0xb83e29,0xd58b31,0x35847c,0x3a5773]);
    const shop=kind==='shop', modern=!shop && vary()<.33, stepped=!shop && !modern && vary()<.6;
    const finish=modern?metal:vary()<.75?brick:cement;
    const facade=modern?tint(col,1.1):plaster;
    const ledge=modern?0x97a9ae:0xebe0cb;
    const face=d/2,side=w/2;
    const nick=shop && x>0 && x<30 && z>60;
    const trimColor=nick?0xb92220:accent;
    box(0,.16,0,w+1.6,.32,d+1.6,0xaca797,'base');
    box(0,h/2,0,w*.5,h,d*.5,0x716962,'frame');
    for(const i of [-1,1]) {
      box(i*(w/2-1),h/2,0,2,h,d,facade,'wall',0,0,0,0,finish);
      box(0,h/2,i*(d/2-1),w-4,h,2,facade,'wall',0,0,0,0,finish);
      for(const j of [-1,1]) box(i*(w*.5-2.5),h*.48,j*(d*.5-2.5),1,h*.96,1,0x786559,'frame');
      for(let floor=2.7;floor<h-1;floor+=h>45?4.95:4.1) {
        const light=rand()<.105;
        box(0,floor,d*.5*i,w-2.9,2.03,.22,light?0xffbd68:col,'trim',0,0,0,light?.37:0,pane);
        box(w*.5*i,floor,0,.22,2.03,d-3.15,col,'trim',0,0,0,0,pane);
      }
      if(kind==='office') for(const j of [-1,1]){
        box(j*w*.22,h*.5,d*.5*i,.62,h,.47,facade,'wall',0,0,0,0,finish);
        box(w*.5*i,h*.5,j*d*.22,.47,h,.62,facade,'wall',0,0,0,0,finish);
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
    box(0,1.8,d/2+.18,3.7,3.5,.39,0x38494b,'wall',0,0,0,0,pane);
    box(0,4.16,d/2+1,kind==='office'?8:w+.7,.56,3,shop?trimColor:iron,'trim');
    // Side cornices, pilasters and a recessed lobby under the awning.
    for(const i of [-1,1]){
      trim(i*side,h-.25,0,.72,.56,d,ledge,'roof');
      trim(0,1.49,i*face,w-.9,.26,.43,ledge,'wall');
      trim(i*side,1.49,0,.43,.26,d-.9,ledge,'wall');
      trim(i*2.08,1.96,face+.25,.42,3.56,.62,modern?iron:ledge,'wall');
      trim(i*.19,1.71,face+.5,.06,.53,.09,0xd4bc93,'trim');
      for(const j of [-1,1]){
        trim(i*(side-.57),h*.5,j*(face-.57),1.32,h,1.32,modern?iron:tint(facade,1.18),'wall');
        if(!shop){
          const spine=stepped?ledge:modern?iron:tint(facade,.72);
          trim(j*w*.219,h*.5,i*(face+.24),stepped?.84:.31,h,.36,spine,'wall');
          trim(i*(side+.24),h*.5,j*d*.219,.36,h,stepped?.84:.31,spine,'wall');
        }
      }
      // Condensers with raised fan covers.
      const fx=i<0?-w*.2:w*.16, fy=i<0?h+1.84:h+1.44, fz=i<0?d*.15:-d*.14;
      fine('cyl',fx,fy,fz,2.39,.16,2.39,iron,'roof',0,0,0,0,metal);
      fine('cyl',fx,fy+.1,fz,.87,.18,.87,0x98968f,'roof',0,0,0,0,metal);
    }
    trim(0,1.98,face+.39,.14,3.51,.09,iron,'trim');
    trim(0,3.19,face+.39,3.79,.13,.09,iron,'trim');
    if(shop) {
      box(0,h+.92,face-1,w*.47,2.2,.58,trimColor,'roof');
      box(0,h+.94,face-.63,w*.39,1,.2,0xffd58c,'trim',0,0,0,.55);
      const label=nick?"NICK'S":w>49?'CO-OP':h===6?'GAS':
        ['CAFE','MOTEL','BANK','AUTO','DINER','PIES'][Math.floor(vary()*6)];
      const span=Math.min(nick?w*.65:w*.46,label.length*2.14),y=h+1.74;
      trim(0,y,face+.15,span+.99,2.98,.58,trimColor,'roof');
      trim(0,y,face+.5,span+.47,2.52,.13,tint(trimColor,.33),'roof');
      neon(trim,label,span,y,face+.65,'trim');
      for(const i of [-1,1]){
        trim(i*(side-.83),2.09,face+.09,.59,3.76,.66,ledge,'wall');
        trim(i*(side-.83),2.57,face+2.15,.16,3.13,.16,trimColor,'trim');
        for(let j=1;j<=4;j++)trim(i*(side-.95)*j/5,4.17,face+2.51,.73,.53,.08,white,'trim');
      }
      trim(0,3.86,face+2.41,w+.63,.14,.24,0xffda8c,'trim',0,0,0,.54);
    }else if(stepped || h>42){
      // Setbacks on the older towers break up the silhouette from above.
      const height=stepped?3.6:1.97;
      trim(0,h+height*.5,0,w*.59,height,d*.58,facade,'roof',0,0,0,0,finish);
      trim(0,h+height+.07,0,w*.62,.44,d*.61,ledge,'roof');
      trim(0,h+height+1.27,0,w*.31,2.33,d*.3,modern?iron:tint(facade,.74),'roof');
      trim(0,h+height+2.5,0,w*.33,.28,d*.32,ledge,'roof');
      for(const i of [-1,1]){
        trim(0,h+height*.63,i*d*.291,w*.51,.81,.16,iron,'roof');
        trim(i*w*.296,h+height*.63,0,.16,.81,d*.5,iron,'roof');
        if(stepped){
          trim(0,h*i*.33+h*.51,0,w+.67,.48,d+.64,ledge,'wall');
          trim(0,h-.79,i*face,w,.22,.92,tint(facade,.7),'wall');
        }
      }
    }else if(modern){
      for(const i of [-1,1])for(let k=-1;k<=1;k++){
        trim(k*w*.32,h*.51,i*(face+.07),.19,h*1.02,.31,0x9eafb4,'wall');
        trim(i*(side+.07),h*.51,k*d*.32,.31,h*1.02,.19,0x9eafb4,'wall');
      }
    }
  }
  const paint=[0xf3e5d2,0xc54931,0x8e2426,0x234255,0x37363b,0x607480,0xdec57c,0x488aa3,0xbabcc1,0x39393b];
  function car(x,z,a,v=0,style=''){
    const truck=style==='pickup'||(!style && rand()<.27), tractor=style==='tractor';
    const {box,item,part,fine,trim}=entity('car',x,z,2.5,a,tractor?'Tractor':truck?'Pickup':'Car');
    if(v) item.traffic={vx:Math.round(Math.sin(a))*v,vz:Math.round(Math.cos(a))*v,min:-1150,max:1150};
    const col=tractor?0x608531:style==='pickup'?0xb23923:pick(paint);
    const chrome=0xb2b0a9;
    if(tractor) {
      box(0,1,0,1.66,1,4.65,col,'body',0,0,0,0,enamel);
      box(0,1.52,1,1.68,.68,2,col,'body',0,0,0,0,enamel);
      box(0,2.2,-1,1.84,1.8,1.95,0x475856,'body',0,0,0,0,windshield);
      box(0,3.21,-1,2,.3,2.1,col,'body',0,0,0,0,enamel);
      box(-.48,2.33,1.5,.16,1.6,.17,iron);
      trim(0,1.19,2.36,1.31,.6,.11,0x2c3030);
      trim(0,1.84,1.55,1.7,.12,.41,0xd1a837);
      for(const i of [-1,1]){
        trim(i*1.12,2.34,-1.54,.89,.17,1.93,col);
        for(const j of [-1,1])trim(i*.89,2.18,-1+j*.95,.11,1.9,.11,iron);
        trim(i*.76,1.23,2.36,.27,.34,.12,0xffda89,'body',0,0,0,.25);
      }
      fine('cyl',-.48,3.16,1.5,.25,.18,.25,0x302e2a);
    }else{
      const nose=truck?2.7:2.37,center=truck?.37:-.2,cab=truck?2:2.87;
      box(0,.83,0,2.08,.88,truck?5.4:4.75,col,'body',0,0,0,0,enamel);
      part('cabin',0,1.62,center,1.95,.78,cab,0x304356,'body',0,0,0,0,windshield);
      box(0,2.03,center,1.82,.12,cab*.75,col,'body',0,0,0,0,enamel);
      if(truck)box(0,1.27,-1.61,1.77,.1,1.72,0x292727);
      for(const i of [-1,1]) {
        box(i*.7,1,nose+.015,.53,.25,.09,0xffe5a1,'body',0,0,0,v?.94:.25);
        box(i*.77,.88,-nose-.015,.4,.26,.09,0xe53626,'body',0,0,0,v?.75:0);
        for(const j of [-1,1])trim(i*.929,1.62,center+j*cab*.431,.106,.86,.11,col,'body',0,-j*Math.atan(.165* cab));
        trim(i*.95,1.62,center-(truck?.34:0),.085,.76,.14,0x1d2428);
        trim(i*1.069,1.42,center+cab*.29,.32,.16,.23,col);
        trim(i*1.05,.5,0,.05,.16,2.35,0x343337);
        trim(0,.58,i*(nose+.03),2.12,.21,.13,truck?chrome:tint(col,.75),'body',0,0,0,0,metal);
        if(truck)trim(i*.95,1.36,-1.68,.16,.27,2.03,col);
      }
      trim(0,.95,nose+.015,.87,.41,.092,0x181d23);
      trim(0,.96,nose+.075,.89,.056,.024,chrome);
      trim(0,.86,-nose-.029,.51,.23,.072,0xe8e0ba);
      if(truck)trim(0,1.37,-2.62,2.08,.27,.16,col);
    }
    for(const i of [-1,1])for(const j of [-1,1]){
      const r=tractor?(j<0?1.1:.65):.44;
      part('cyl',i*(tractor?1.12:.98),r+.062,j*1.58,2*r,tractor?.77:.34,2*r,tire,'body',0,0,Q);
      if(tractor)part('cyl',i*1.53,r+.062,j*1.58,r,.12,r,0xe7ba40,'body',0,0,Q);
      else fine('cyl',i*1.144,r+.062,j*1.58,.49,.045,.49,0x92928b,'body',0,0,Q,0,metal);
    }
  }
  function fence(x,z,n,a=0) {
    const c=Math.cos(a),s=Math.sin(a);
    for(let i=0;i<n;i++) {
      const {box}=entity('fence',x+4*i*c,z-4*i*s,2,a);
      box(-1.9,.85,0,.24,1.7,.24,0xa38258,'body',0,0,0,0,timber);
      if(i===n-1) box(1.9,.85,0,.24,1.7,.24,0xa38258,'body',0,0,0,0,timber);
      for(const y of [.65,1.33])box(0,y,.13,4,.22,.15,0xd4bd90,'body',0,0,0,0,timber);
    }
  }
  function bale(x,z,a=0) {
    const {part}=entity('prop',x,z,1.3,a,'Hay bale');
    part('cyl',0,1.04,0,2.07,2.4,2.07,0xd69c43,'body',0,0,Q,0,straw);
    for(const i of [-1,1])part('cyl',i*.73,1.04,0,2.13,.1,2.13,0x977041,'body',0,0,Q);
  }
  const lines=new Map();
  function pole(x,z,a=0) {
    const {item,part,box,trim,fine}=entity('pole',x,z,1.4,a,'Transformer');
    box(0,5.6,0,.37,11.2,.37,0x77573b,'body',0,0,0,0,timber);
    box(0,10.52,0,4.2,.25,.32,0x634c39,'body',0,0,0,0,timber);
    item.contacts=[];
    for(const i of [-1,1]){
      box(i*1.75,10.84,0,.21,.57,.22,0x77a5a9,'body',0,0,0,0,metal);
      const [,px,,pz]=item.parts[item.parts.length-1];
      item.contacts.push([px,11.125,pz]);
      trim(i*.65,9.96,-.09,1.75,.09,.09,iron,'body',0,0,i*.72);
      fine('cyl',i*1.75,10.94,0,.34,.13,.34,0x304445);
    }
    part('cyl',0,9,.51,.82,1.35,.82,0x9da5a1,'body',0,0,0,0,metal);
    fine('cyl',0,9.68,.51,.94,.09,.94,iron);
    trim(0,8.3,.36,.57,.12,.98,iron);
    const id=a?'east':x;
    // Alternating cobra-head fixtures illuminate the road shoulder.
    const along=a?x:z;
    if((along>-255 && along<525) || Math.round((along+1070)/38)%2===0) {
      const arm=a?5.1:x<0?4.15:-5.44;
      trim(.5*arm,7.26,0,Math.hypot(arm,.89),.123,.128,0x959c9e,'body',0,0,Math.atan(.89/arm),0,metal);
      trim(arm,7.63,0,1.2,.29,.72,iron);
      trim(arm,7.4,0,1.05,.19,.57,0xffd48a,'body',0,0,0,1);
    }
    if(lines.has(id))lines.get(id).utilityNext=objects.length-1;
    lines.set(id,item);
  }
  const greens=[0x5b6930,0x496431,0x526524,0x808542,0x69823b,0x394f32,0x69772e,0x77905b];
  const brights=[0xb98c36,0xb1652a,0x989235,0xa9482a];
  function tree(x,z,scale=1) {
    const h=range(6.3,12.6)*scale,t=rand(),r=h*(t<.25?.23:.35);
    const {box,part,fine,trim}=entity('tree',x,z,r);
    const bark=tint(0x564335,.75+.52*vary());
    const azimuth=vary()*PI;
    box(0,h*.29,0,h*.056,h*.57,h*.056,bark,'body',azimuth,0,0,0,timber);
    if(t<.25) {
      const fir=tint(0x2f513a,.83+vary()*.32);
      part('cone',0,h*.46,0,r*2,h*.59,r*2,fir,'body',azimuth,0,0,0,leaf);
      part('cone',0,h*.7,0,r*1.42,h*.67,r*1.44,tint(fir,1.23),'body',azimuth+.17,0,0,0,leaf);
      // Slightly offset tiers give each tree an uneven, wind-cut silhouette.
      for(let j=0;j<3;j++){
        const width=r*(2.19-j*.54),k=.15*(j-1);
        fine('cone',r*k,h*(.39+.184*j),r*.04,width,h*.39,width*.92,
          tint(fir,.88+j*.19),'body',azimuth+j,.05,-.05,0,leaf);
      }
    }else{
      const col=pick(t>.85?brights:greens);
      part('crown',0,h*.69,0,r*1.78,h*.65,r*1.7,col,'body',rand()*PI,0,0,0,leaf);
      part('crown',r*.57,h*.59,r*.19,r*1.32,h*.46,r*1.48,tint(col,.91),'body',rand()*PI,0,0,0,leaf);
      if(rand()<.56)part('crown',-r*.39,h*.66,r*.51,r*1.41,h*.52,r*1.41,tint(col,1.08),'body',rand()*PI,0,0,0,leaf);
      // Low forks hold out the darker boughs. Smaller crowns catch light
      // higher up and break up the edge of the big central mass.
      for(let j=0;j<5;j++){
        const a=azimuth+j*2.4, arm=j<3?r*(.64+.26*vary()):r*.48;
        const u=Math.cos(a)*arm,v=-Math.sin(a)*arm;
        const w=r*(.8+.41*vary());
        const y=h*((j<3?.51:.73)+.094*vary());
        if(j<3)trim(u*.43,h*.413,v*.43,h*.032,h*.37,h*.032,bark,'body',a,0,-.77,0,timber);
        fine('crown',u,y,v,w,h*(.27+.14*vary()),w*.91,tint(col,(j<3?.82:1.08)+vary()*.2),
             'body',a,vary()*.3,.17,0,leaf);
      }
    }
  }
  // Roads use fixed orthogonal spines. Their shoulder, surface and paint
  // occupy distinct layers. Local paint is broken at each intersection.
  function road(ew,at,min,max,w,major=false){
    streets.push({ew,at,min,max,w,major});
  }
  function drawRoad({ew,at,min,max,w,major}){
    function strip(offset,width,along,len,c,y) {
      if(ew) ground(along,at+offset,len,width,c,y,0,y<.06?cement:y<.09?asphalt:marking);
      else ground(at+offset,along,width,len,c,y,0,y<.06?cement:y<.09?asphalt:marking);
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
        else if(ew && at>140 && at<330)strip(i*(w/2-.46),.17,center,len,0xbbb4a1,.107);
      }
      if(w>=9&&!major) for(let n=begin+7;n<end-4;n+=15)strip(0,.25,n,5,0xf8ce79,.112);
    }
    for(const cross of crosses){
      if(cross.at<min||cross.at>max)continue;
      const downtown=ew?at>=-253&&at<=96:cross.at>=-253&&cross.at<=96;
      const gap=cross.w*.5+(downtown?3.64:0);
      paint(cross.at-gap);
      if(downtown)for(const i of [-1,1]){
        const edge=cross.at+i*cross.w*.5;
        if(edge<min||edge>max)continue;
        // Piano-key crossings stop short of the outer lane lines.
        const bars=major?8:6;
        for(let k=0;k<bars;k++)strip((k-(bars-1)*.5)*1.3,.64,edge+i*1.56,2.42,0xd7d1b9,.12);
        strip((ew?-i:i)*w*.25,w*.5-.87,edge+i*3.23,.4,0xe6dac0,.12);
      }
      begin=cross.at+gap;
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
  ground(13,462,86,83,0xa7905e,.024,0,lawn);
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
        ground(x,z,w-21,d-21,0x78944e,.042,0,lawn);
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
    ground(x,z,113,85,0xa39668,.024,0,lawn);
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
    const {box,trim,fine}=entity('shop',x+6,z+7,13,0,'Route 53');
    for(let i=-4;i<=4;i++)ground(x-17+i*3.23,z-4.73,.15,5.36,0xecdfc1,.043,0,marking);
    for(const i of [-1,1]){
      box(i*9,.21,0,2,.38,11,white,'base');
      box(i*9,3.1,0,.69,6,.66,0xad3825,'frame');
      for(const j of [-1,1]){
        box(i*9,1.25,j*2.81,1.21,2,1.63,0xda3924,'wall');
        box(i*9,2.1,j*2.81,1.25,.71,1.69,white,'trim');
        // Pump displays, hose loops, concrete bollards and canopy lights.
        trim(i*9,2.14,j*2.81,1.36,.41,1.08,0x183338,'trim');
        trim(i*9,2.14,j*2.81,1.39,.079,.76,0xabf2bd,'trim',0,0,0,.6);
        trim(i*9,1.71,j*3.72,.73,.59,.15,0x283138,'trim');
        trim(i*9,1.72,j*3.81,.46,.27,.09,0xffd89f,'trim',0,0,0,.4);
        trim(i*9.66,1.5,j*3.57,.096,1.41,.1,tire,'trim');
        trim(i*9.66,1.21,j*3.23,.096,.99,.1,tire,'trim',0,-j*.66);
        fine('cyl',i*9,1.08,j*4.88,.26,1.4,.26,0xf0ac29,'wall');
        trim(i*8,5.73,j*3.21,4,.16,.83,0xffdc92,'roof',0,0,0,.96);
        trim(i*9,5.13,j*.76,.32,1.96,.31,0x993629,'frame',0,j*.88);
      }
    }
    box(0,6.24,0,27,.95,13,0xbb3322,'roof');
    box(0,6.63,0,27.15,.24,13.15,0xffdb83,'roof',0,0,0,.45);
    box(0,6.94,0,26.8,.45,12.8,0xdedaca,'roof');
    trim(0,8.04,5.35,8.89,2.58,.49,0x9c2114,'roof');
    trim(0,8.04,5.63,8.42,2.29,.17,0x491e1a,'roof');
    neon(trim,'GAS',5.06,8.04,5.79,'trim');
    for(const i of [-1,1]){
      trim(i*3.37,8.04,5.82,.99,.29,.11,0xffd565,'trim',0,0,0,.56);
      car(x+6+i*12,z+7,0);
    }
    const sign=entity('prop',x+27,z+27,3.1,-.17,'53 sign');
    sign.box(0,4.3,0,.79,8.6,.8,iron);
    sign.box(0,11,0,7.4,6.42,.66,0xf6cba1);
    sign.box(0,11,0,7,6.02,.72,0xc03227);
    function stroke(dx,y,w,h){ sign.box(dx,y+11,.42,w,h,.13,0xffd276,'body',0,0,0,.95); }
    sign53(stroke);
    sign.trim(0,6.45,0,6.55,2.53,.64,0xedcead);
    sign.trim(0,6.45,0,6.14,2.31,.69,0x26434a);
    neon(sign.trim,'GAS',4.86,6.45,.42,'body');
    for(const i of [-1,1])sign.trim(i*3.5,10.99,.42,.072,5.95,.09,0xffdc8b,'body',0,0,0,.38);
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
  return {objects,scenery,landmarks,streets};
}
