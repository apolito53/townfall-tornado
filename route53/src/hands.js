// Metres in the cab, millimetres for the patterns on the wheel and gloves.
// The wheel and everything in contact with it share one rigid transform.
const STEERING={center:[-.42,1.50,-.625],tilt:-.30,lock:.83,radius:205,grip:1.01,wrist:[45,-43,90]};
function gripPoint(side,[out,along,back]){
  const {radius,grip}=STEERING,a=grip-along/radius,r=(radius+out)*.001;
  return [side*r*Math.sin(a),r*Math.cos(a),back*.001];
}

// Stitch adjacent sections of the sewn leather and the fabric shells.
function driverRings(m,rings,color,normals){
  for(let i=1;i<rings.length;i++){
    const a=rings[i-1],b=rings[i];
    for(let j=0;j<a.length;j++){
      const k=(j+1)%a.length;
      const c=color(i,j);
      if(normals){
        const p=normals[i-1],q=normals[i];
        m.tri(a[j],a[k],b[k],c,0,[p[j],p[k],q[k]]);
        m.tri(b[k],b[j],a[j],c,0,[q[k],q[j],p[j]]);
      }else m.quad(a[j],a[k],b[k],b[j],c);
    }
  }
}

function buildSteering(m){
  const {sin,cos,PI}=Math,tau=PI*2,R=STEERING.radius;
  const black=0x10151a,rubber=0x20272d,alloy=0x72808a,amber=0xffa31c,white=0xd8e5de;
  const rim=(a,d=0,z=0)=>[(R+d)*sin(a)*.001,(R+d)*cos(a)*.001,z*.001];
  const path=(a,b,n,fn)=>Array.from({length:n+1},(_,i)=>fn(a+(b-a)*i/n));
  const leather=a=>18.5+2.6*Math.pow(sin(a),6);
  m.tube(path(0,tau,96,a=>rim(a)),path(0,tau,96,a=>leather(a)*.001),0x20252a,14);
  // Leather seam on the inner fillet, double backstitch and center marker.
  const seam=(a,p)=>rim(a,(leather(a)+.35)*sin(p),(leather(a)+.35)*cos(p));
  for(let i=0;i<108;i++){
    const a=(i+.22)*tau/108;
    for(const side of [-1,1]){
      const p=-.72+side*.085;
      m.quad(seam(a,p),seam(a+.029,p+side*.12),seam(a+.025,p+side*.148),seam(a-.004,p+side*.03),0xaa7745);
    }
  }
  for(const [a,b,col] of [[-.05,.05,black],[-.03,.03,amber],[-.044,-.038,white],[.038,.044,white]]){
    m.tube(path(a,b,4,v=>rim(v)),col===black?.0192:.01965,col,14,.08);
  }
  // Recess the column, hub and switch pods below the instrument cluster.
  m.rod([0,0,-.08],[0,0,-.036],.048,rubber,.061,24);
  m.rod([0,0,-.069],[0,0,-.060],.054,alloy,.056,24);
  for(const s of [-1,1]){
    m.group([0,0,0],[0,0,-s*.14],()=>{
      m.box([s*.123,0,-.011],[.154,.071,.042],black,[0,0,0],.012);
      m.box([s*.121,0,.008],[.123,.063,.014],alloy,[0,0,0],.006);
      m.box([s*.121,.004,.014],[.117,.054,.010],rubber,[0,0,0],.004);
      for(const y of [-.008,.016]){
        m.box([s*.131,y,.020],[.053,.020,.007],black,[0,0,0],.003);
        m.box([s*.131,y,.024],[.010,.0018,.001],white,[0,0,0],0,.5);
        if(y>0)m.box([s*.131,y,.024],[.0018,.010,.001],white,[0,0,0],0,.5);
        m.box([s*.112,y,.024],[.003,.007,.001],y>0?amber:alloy,[0,0,0],0,.45);
      }
    });
    m.group([s*.035,-.132,-.011],[0,0,-s*.26],()=>{
      m.box([0,0,0],[.044,.151,.039],black,[0,0,0],.011);
      m.box([0,0,.018],[.033,.142,.009],alloy,[0,0,0],.004);
      m.box([0,0,.021],[.023,.126,.006],rubber,[0,0,0],.003);
    });
  }
  // Horn pad with a broad top, radiused corners and an inset Route 53 badge.
  const square=n=>Math.sign(n)*Math.pow(Math.abs(n),.58);
  const pad=[[-42,73,61],[-20,92,74],[20,94,75],[32,89,70],[39,79,61],[42,57,45],[43,1,1]];
  driverRings(m,pad.map(([z,w,h])=>Array.from({length:28},(_,i)=>{
    const a=i*tau/28,y=square(sin(a));
    return [square(cos(a))*w*(1+.15*y)*.001,y*h*.001-.022,z*.001];
  })),i=>i===3?black:i===4?0x373e43:rubber);
  for(const [z,r,color] of [[.044,.035,black],[.046,.031,alloy],[.048,.028,0x141b23]]){
    m.rod([0,-.018,z-.004],[0,-.018,z],r,color,r,28);
  }
  for(const s of [-1,1]){
    for(let k=-1;k<=1;k++)m.box([s*.009,-.018+k*.012,.049],[.015,.003,.002],amber,[0,0,0],0,.26);
    for(const k of [-1,1])m.box([s<0&&k>0?-.015:s*.009+.006,-.018+k*.006,.049],[.003,.012,.002],amber,[0,0,0],0,.26);
    buildGlove(m,s);
  }
}

function buildGlove(m,side){
  const p=q=>gripPoint(side,q);
  const charcoal=0x242932,palm=0x303943,pad=0x151a21,leather=0x475463,gold=0xf9a424;
  const tube=(line,r,col,n=8)=>m.tube(line.map(p),r,col,n);
  // Sections perpendicular to the driver-facing axis. Keep the heel of the
  // palm seated on the rim, then taper into the cuff at the wrist.
  const sections=[
    [-16,33,-1,4,30],[-9,36,0,12,42],[3,37,1,17,47],[16,34,0,23,50],
    [31,30,-3,29,51],[49,29,-9,31,49],[68,34,-20,30,43],[90,45,-43,26,37],[99,46,-46,22,32]
  ];
  const profile=([w,u,v,d,b],a,lift=0)=>[u+(d+lift)*Math.cos(a),v+(b+lift)*Math.sin(a),w];
  const rings=sections.map(row=>Array.from({length:16},(_,j)=>p(profile(row,Math.PI*j/8))));
  driverRings(m,rings,(i,j)=>i<3?charcoal:j>=5&&j<12?pad:palm);
  // Four fingers curl behind the leather and return around its inner lip.
  for(let i=0;i<4;i++){
    const v=31-i*21,k=i===3?.83:1,w=.0119*k;
    const finger=[[43,7],[37,-9],[27,-22],[10,-30],[-6,-30],[-20,-23],[-26,-12],[-27,-5],[-26,0],[-24,3]];
    const points=finger.map(([u,z],j)=>[u,v*(1-.009*j),z-(1-k)*j]);
    tube(points,[w,w,w,w,w*.95,w*.92,w*.91,w*.88,w*.63,.001],charcoal,10);
    for(let j=0;j<2;j++){
      const guard=j?[[33,-22],[23,-30],[12,-35]]:[[48,9],[44,-2],[39,-13]];
      tube(guard.map(([u,z])=>[u,v,z]),[w*.66,w*.98,w*.66],pad);
    }
    tube([[50,v-6,5],[51,v,3],[49,v+6,2]],.0014,leather,5);
  }
  // Thumb web and opposed thumb wrap over the front and rest just inside.
  tube([[36,-16,60],[24,-4,54],[16,9,50],[6,24,41],[-8,37,34],[-22,48,28],
    [-27,57,19],[-28,63,10],[-27,66,4],[-25,67,0]],
    [.010,.025,.028,.023,.019,.017,.015,.014,.011,.003],palm,14);
  // Reinforced thumb tip and the accordion flex panel over its joint.
  tube([[-20,48,30],[-24,53,27],[-27,58,19],[-29,64,10],[-27,66,4],[-25,67,0]],
    [.015,.017,.016,.014,.011,.003],charcoal,14);
  for(let j=0;j<3;j++){
    const u=-12+j*4,v=42-j*4,w=51+j*3;
    tube([[u-12,v-11,w-7],[u-7,v-7,w-2],[u,v,w],[u+7,v+6,w-3],[u+12,v+10,w-9]],
      [.0008,.002,.0025,.002,.0008],pad,6);
  }
  tube([[5,-8,73],[-3,9,69],[-12,21,57],[-20,33,47],[-28,42,41],[-36,51,30],[-40,56,24]],
    [.001,.002,.002,.002,.002,.002,.001],leather,6);
  tube([[-25,40,42],[-20,45,45],[-14,50,45],[-9,54,41]],.0017,gold,6);
  // Segmented dorsal protection with stitched outline and amber pull tab.
  for(const k of [-1,0,1]){
    const line=sections.slice(3,7).map(row=>profile(row,k*.43,.5));
    tube(line,[.004,.012,.012,.005],k===0?charcoal:leather);
  }
  for(const s of [-1,1])tube(sections.slice(2,8).map(row=>profile(row,s*.82,1)),.002,gold,6);
  tube([-1.24,-.92,-.5,0,.5,.92,1.24].map(a=>profile(sections[6],a,4)),.005,pad);
  tube([profile(sections[6],-.56,9),profile(sections[6],0,10),profile(sections[6],.56,9)],.0025,gold,6);
}

// The wrist target follows the wheel exactly. Bend each elbow down and out
// on the circle shared by the two fixed-length arm segments.
function driverPose(steer){
  const {sin,cos,hypot}=Math,{center,tilt,lock,wrist}=STEERING;
  const c=cos(steer*lock),s=sin(steer*lock),ct=cos(tilt),st=sin(tilt);
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const offset=(a,b,t)=>[a[0]+b[0]*t,a[1]+b[1]*t,a[2]+b[2]*t];
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const unit=a=>{const r=1/hypot(...a);return [a[0]*r,a[1]*r,a[2]*r]};
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const pose=[];
  for(const side of [-1,1]){
    const [x,y,z]=gripPoint(side,wrist),v=y*c-x*s;
    const hand=[center[0]+x*c+y*s,center[1]+ct*v-st*z,center[2]+st*v+ct*z];
    const shoulder=[center[0]+.192*side,1.646,.006];
    const reach=sub(hand,shoulder),d=hypot(...reach),dir=unit(reach),pole=[side*.50,-1,.09];
    const out=unit(offset(pole,dir,-dot(pole,dir)));
    const upper=.337,lower=.319,a=(upper*upper-lower*lower+d*d)/(2*d);
    const elbow=offset(offset(shoulder,dir,a),out,Math.sqrt(Math.max(0,upper*upper-a*a)));

    for(const [start,end] of [[hand,elbow],[elbow,shoulder]]){
      const zAxis=unit(sub(end,start)),xAxis=unit(cross([0,1,0],zAxis));
      pose.push({offset:start,joint:[...xAxis,...cross(zAxis,xAxis),...zAxis]});
    }
  }
  return pose;
}

// Each sleeve is fixed along local +Z. Only the four transforms above change
// during a turn. The order is left forearm, left upper arm, then right pair.
function buildSleeve(m,index){
  const navy=0x293c50,slate=0x3e576c,welt=0x101823,band=0xfb9220,tape=0xe1e5c9;
  const {cos,sin}=Math,side=index<2?1:-1,forearm=index%2===0;
  const sections=forearm?[
      [-24,19],[-15,42,welt],[-8,47,welt],[9,47,0x252d34],[13,45,welt],
      [17,48,band],[20,48,welt],[23,54,navy],[35,57],[48,54,navy],
      [54,55,band],[66,56,tape],[72,57,band],[76,57,welt],
      [99,62,0,2],[123,60,0,2],[160,69,0,4],[184,64,navy,3],[196,71,0,3],
      [240,75,0,5],[261,68,navy,4],[274,75,0,3],[313,72,0,2],[356,55,navy],[383,12,navy]
    ]:[
      [-35,48],[-15,69,navy],[28,72,navy],[64,75,0,4],[85,72,navy,3],[114,80,0,3],
      [161,85],[170,85,band],[189,84,tape],[197,85,band],[243,90],[303,91],[352,75,navy],[390,14,navy]
    ];
  // Radial cloth pleats and reflective bands follow the elbow on full lock.
  const normals=[],radius=([t,r,,fold=0],b)=>r+fold*cos(4*b+t*.04);
  const rings=sections.map(([t,r,,fold=0],i)=>{
    const prev=sections[Math.max(0,i-1)],next=sections[Math.min(sections.length-1,i+1)];
    const row=[];normals.push(row);
    return Array.from({length:16},(_,j)=>{
      const b=j*Math.PI/8,rad=radius(sections[i],b)*.001;
      const angle=b+fold/r*3*sin(4*b+t*.04);
      const slope=(radius(prev,b)-radius(next,b))/(next[0]-prev[0]),n=Math.hypot(1,slope);
      row.push([side*cos(angle)/n,sin(angle)/n,slope/n]);
      return [side*rad*cos(b),rad*.94*sin(b),t*.001];
    });
  });
  driverRings(m,rings,(i,j)=>sections[i][2]||(j<6?slate:navy),normals);
  if(forearm){
    // Closure on top of the cuff and stitched edging down the sleeve.
    const cuff=(j,lift=0)=>rings[2][j].map((v,k)=>v+(k===2?.007:0)+normals[2][j][k]*lift);
    m.tube([1,2,3,4,5,6].map(j=>cuff(j)),.009,welt,8);
    m.tube([2,3,4].map(j=>cuff(j,.008)),.002,band,6);
    for(const j of [2,6])m.tube(rings.slice(13,22).map(row=>row[j]),.0021,j===2?navy:welt,5);
  }
}

// Shared seated body, visible under the wheel and through the side windows.
function buildJacket(m){
  const navy=0x28394c,slate=0x3e576c,black=0x141a22,orange=0xf29a25,tape=0xd0d6bd,jeans=0x263443;
  m.group([STEERING.center[0],0,0],[],()=>{
    for(const s of [-1,1]){
      const hip=[s*.095,1.157,.057],knee=[s*.122,1.164,-.457];
      const ankle=[s*.126,.74,-.747];
      m.tube([hip,[s*.104,1.162,-.208],[s*.111,1.16,-.281],[s*.115,1.162,-.302],
        [s*.116,1.162,-.324],[s*.12,1.165,-.398],knee,[s*.125,1.117,-.53],
        [s*.124,1.028,-.58],[s*.122,.967,-.63],ankle],
        [.105,.102,.094,.098,.091,.089,.083,.078,.073,.076,.055],jeans,16);
      m.oval([s*.126,.705,-.827],[.065,.068,.141],black,[.22,0,0],0,10);
      m.tube(Array.from({length:9},(_,i)=>{
        const a=(i-4)*Math.PI/8;
        return [s*(.118+.091*Math.sin(a)),1.164+.091*Math.cos(a),-.371+.012*Math.sin(a)];
      }),.002,0x3d5062,5);
    }
    const panels=[
      [1.104,.034,.14,.096],[1.206,.025,.186,.118],[1.268,.023,.182,.126],
      [1.297,.025,.156,.11],[1.41,.03,.165,.115],[1.55,.024,.199,.134],
      [1.567,.023,.204,.132],[1.595,.022,.209,.133],[1.608,.021,.216,.13],
      [1.66,.018,.216,.116],[1.686,.014,.171,.096],[1.694,.011,.113,.081],
      [1.707,.01,.098,.072],[1.712,.01,.088,.069],[1.713,.011,.056,.052],[1.714,.011,.001,.001]
    ];
    const swatches=[0,navy,slate,navy,slate,slate,orange,tape,orange,slate,navy,navy,slate,orange,black,black];
    driverRings(m,panels.map(([y,z,w,d])=>Array.from({length:20},(_,i)=>{
      const a=i*Math.PI/10;return [w*Math.sin(a),y,z-d*Math.cos(a)];
    })),i=>swatches[i]);
    m.tube(panels.slice(1,13).map(([y,z,w,d])=>[0,y,z-d]),.008,black,6);
    m.box([.004,1.677,-.094],[.014,.036,.006],tape,[.48,0,0],.002);
    // Belt wraps from the B-pillar anchor over the left shoulder to the buckle.
    const path=[[-.476,1.817,.353],[-.205,1.719,.057],[-.168,1.704,-.035],
      [-.132,1.66,-.093],[-.045,1.552,-.122],[.032,1.456,-.115],[.13,1.312,-.09],[.213,1.183,-.047],[.276,1.116,.044]];
    const belt=path.map(([x,y,z],i)=>{
      const dy=i<2?.021:i===2?.004:.013,dx=i<2?.004:.019,dz=i===2?.009:0;
      return [[x+dx,y+dy,z+dz],[x-dx,y-dy,z-dz]];
    });
    for(let i=1;i<belt.length;i++)m.quad(...belt[i-1],belt[i][1],belt[i][0],black);
  });
}

// Only the exterior camera sees the driver's head. Keep the eye clear in
// first person, including when turning toward the rear window.
function buildOccupant(m){
  const navy=0x213044,dark=0x15191e,hair=0x372720,skin=0xbc805c,amber=0xed9122;
  m.group([STEERING.center[0],1.875,-.04],[],()=>{
    m.rod([0,-.186,.064],[0,-.061,.038],.062,skin,.055,12);
    const head=[[-.114,.011,.029,.046],[-.104,.011,.052,.076],[-.079,.016,.064,.087],
      [-.052,.021,.073,.092],[-.024,.023,.079,.098],[.026,.023,.083,.095],
      [.065,.024,.081,.09],[.103,.026,.051,.068],[.12,.026,.002,.002]];
    driverRings(m,head.map(([y,z,w,d])=>Array.from({length:16},(_,i)=>{
      const a=i*Math.PI/8;return [w*Math.sin(a),y,z-d*Math.cos(a)];
    })),(i,j)=>i<3||j>=4&&j<=11?hair:skin);
    m.oval([0,-.034,-.075],[.014,.025,.015],skin,[-.24,0,0],0,10);
    m.box([0,-.068,-.072],[.036,.004,.003],hair,[],.001);
    m.oval([0,.047,.022],[.095,.081,.109],navy,[],0,18);
    m.oval([0,.044,-.087],[.09,.009,.082],amber,[-.081,0,0],0,16);
    m.oval([0,.048,-.087],[.09,.009,.082],navy,[-.081,0,0],0,16);
    m.box([0,.073,-.084],[.046,.026,.006],amber,[-.236,0,0],.002);
    m.box([0,.001,-.078],[.051,.012,.008],dark);
    for(const s of [-1,1]){
      m.group([s*.041,-.004,-.066],[0,-s*.327,0],()=>{
        m.box([0,0,0],[.076,.043,.017],dark,[],.008);
        m.box([0,0,-.008],[.068,.035,.009],0x324659,[],.004);
      });
      m.rod([s*.086,.009,-.05],[s*.081,.006,.042],.007,dark,.005,6);
      m.oval([s*.088,-.012,.025],[.026,.057,.045],dark,[],0,12);
      m.oval([s*.104,-.013,.025],[.023,.047,.038],amber,[],0,12);
      m.rod([s*.126,-.013,.025],[s*.128,-.013,.025],.023,navy,.023,12);
      m.tube([[s*.11,.009,.023],[s*.103,.079,.026],[s*.066,.117,.026],[0,.137,.026]],.011,dark,8);
    }
    m.tube([[-.112,-.029,.014],[-.096,-.065,-.041],[-.047,-.068,-.094]],.005,dark,6);
    m.oval([-.04,-.068,-.093],[.021,.012,.012],dark,[],0,10);
  });
}
