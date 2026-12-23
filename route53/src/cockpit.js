// Windshield and dashboard sit outside the temporal history so needles,
// radio text and wiper edges remain sharp even at reduced 3D resolution.
function makeCockpit(canvas,touchRadar){
  const g=canvas.getContext('2d'),tau=2*Math.PI;
  const map=document.createElement('canvas'),m=map.getContext('2d');
  map.width=504;map.height=284;
  // On touchscreens the actual map is the button. Its CSS box leaves
  // both lower corners free for steering and the pedals.
  if(touchRadar)touchRadar.append(map);
  const amber='#ffbd4b',mint='#78f3d6',white='#e1edf1',ink='#0a1118';
  const limit=(x,a,b)=>Math.min(b,Math.max(a,x));
  let prev=null,lastScan=-1,lastMode=false,W,H;
  function box(x,y,w,h,r,fill,edge){
    g.beginPath();g.roundRect(x,y,w,h,r);g.fillStyle=fill;g.fill();
    if(edge){g.lineWidth=1;g.strokeStyle=edge;g.stroke()}
  }
  function stroke(x,y,X,Y,color,width=1){
    g.strokeStyle=color;g.lineWidth=width;
    g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.stroke();
  }
  function arc(x,y,r,from,to,color,width){
    g.beginPath();g.arc(x,y,r,from,to);g.strokeStyle=color;g.lineWidth=width;g.stroke();
  }
  function dot(x,y,r,color){
    g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,tau);g.fill();
  }
  function type(txt,x,y,size,color,align='center',font='monospace'){
    g.font='bold '+size+'px '+font;g.textAlign=align;g.textBaseline='middle';g.fillStyle=color;g.fillText(txt,x,y);
  }
  function grad(x,y,X,Y,...colors){
    const a=g.createLinearGradient(x,y,X,Y);
    colors.forEach((color,i)=>a.addColorStop(i/(colors.length-1),color));return a;
  }
  // North-up radar. Velocity mode projects the same local wind vectors
  // that push the pickup onto each pixel's line of sight to the receiver.
  function scan(car,velocity){
    const {s,goal}=car,active=goal&&!car.data&&!car.pending&&car.remaining;
    const x=active?goal.x:s.x,z=active?goal.z:s.z;
    const midX=(Math.max(car.x,x,s.x)+Math.min(car.x,x,s.x))/2;
    const midZ=(Math.max(car.z,z,s.z)+Math.min(car.z,z,s.z))/2;
    const span=Math.max(460,Math.abs(car.x-midX)*2.55,Math.abs(s.x-midX)*2.55,
      Math.abs(x-midX)*2.55,Math.abs(car.z-midZ)*2.55,Math.abs(s.z-midZ)*2.55,Math.abs(z-midZ)*2.55);
    const scale=284/span,X=v=>252+(v-midX)*scale,Z=v=>142+(v-midZ)*scale;
    m.fillStyle='#081821';m.fillRect(0,0,504,284);
    for(let v=-1200;v<=1200;v+=100){
      m.fillStyle='#123039';m.fillRect(X(v),0,1,284);m.fillRect(0,Z(v),504,1);
    }
    const palette=['#164148','#126056','#06835a','#319449','#a7b532','#fcc333','#ed721f','#e73f29','#b52345','#f570ad'];
    const sx=X(s.x),sy=Z(s.z),r=s.radius*scale;
    for(let j=0;j<284;j+=4)for(let i=0;i<504;i+=4){
      const dx=(i-sx)/r,dz=(j-sy)/r,d=Math.hypot(dx,dz);
      if(d>5.6)continue;
      const phi=Math.atan2(dz,dx),u=Math.sin(.012*i*j+phi*4)*.5+Math.sin(i*.14+j*.37)*.23;
      const band=1.45+.86*Math.cos(phi-d*.78+s.time*.05);
      if(velocity){
        const px=midX+(i-252)/scale,pz=midZ+(j-142)/scale;
        const wind=Intercept.wind(s,px,pz);
        const ax=px-car.x,az=pz-car.z,v=(ax*wind.x+az*wind.z)/(Math.hypot(ax,az)||1);
        if(Math.abs(v)<10)continue;
        m.fillStyle=v>0?'#ff4a49':'#36e4a5';m.globalAlpha=limit(Math.abs(v)/120+.16+.14*u,0,1);
      }else{
        const val=7.4-1.72*d+1.36*Math.cos(2.9*(d-band))+u*1.22-.71*dz;
        if(val<0)continue;
        m.fillStyle=palette[Math.min(9,Math.floor(val))];m.globalAlpha=.84;
      }
      m.fillRect(i,j,4,4);
    }
    m.globalAlpha=1;
    for(const road of car.roads){
      const {ew,at,min,max,w,major}=road;
      m.strokeStyle=major?'#e2eac2c0':'#b6e5ee80';m.lineWidth=major?3:Math.max(1.35,w*scale*.58);
      m.beginPath();m.moveTo(X(ew?min:at),Z(ew?at:min));m.lineTo(X(ew?max:at),Z(ew?at:max));m.stroke();
    }
    const cx=X(car.x),cy=Z(car.z);
    for(let v=100;v<800;v+=100){
      m.strokeStyle='#92ffde4a';m.lineWidth=1;m.beginPath();m.arc(cx,cy,scale*v,0,tau);m.stroke();
    }
    m.save();m.translate(cx,cy);m.rotate(s.time*1.1);
    const sweep=m.createConicGradient(0,0,0);
    sweep.addColorStop(0,'#8cffe000');sweep.addColorStop(.88,'#8cffe000');sweep.addColorStop(1,'#8cffe034');
    m.fillStyle=sweep;m.fillRect(-630,-630,1260,1260);m.restore();
    m.beginPath();m.moveTo(sx,sy);
    for(let t=s.time+1;t<Math.min(90,s.time+27);t++){
      const k=Intercept.forecast(t);m.lineTo(X(k.x),Z(k.z));
    }
    m.setLineDash([8,7]);m.strokeStyle='#fff1dd';m.lineWidth=3;m.stroke();m.setLineDash([]);
    m.strokeStyle='#ff859d';m.lineWidth=2.6;
    m.beginPath();m.arc(sx,sy,Math.max(8,r),0,tau);m.stroke();
    m.font='bold 19px monospace';m.fillStyle='#ffdfb7';m.fillText('EF'+s.level,sx+12,sy-12);
    if(active){
      m.save();m.translate(X(x),Z(z));m.rotate(Math.PI/4);
      m.fillStyle='#513c15';m.fillRect(-8,-8,16,16);m.strokeStyle=amber;m.lineWidth=3;
      m.strokeRect(-9,-9,18,18);m.restore();
    }
    for(const p of car.probes){
      m.strokeStyle=ink;m.lineWidth=3;
      m.fillStyle=p.sample>=120?mint:'#ffe27e';m.beginPath();m.arc(X(p.x),Z(p.z),7,0,tau);m.fill();m.stroke();
    }
    m.save();m.translate(cx,cy);m.rotate(car.heading);
    m.beginPath();m.moveTo(0,-17);m.lineTo(12,11);m.lineTo(0,6);m.lineTo(-12,11);m.closePath();
    m.fillStyle=white;m.lineWidth=4;m.strokeStyle=ink;m.fill();m.stroke();m.restore();
    m.fillStyle='#031117c7';m.fillRect(6,6,32,32);m.fillStyle='#adfce8';m.font='bold 23px monospace';m.fillText('N',15,30);
    m.fillStyle='#031117cb';m.fillRect(405,251,93,27);m.fillStyle=white;m.font='bold 19px monospace';
    m.fillText(Math.round(car.air.d)+' m',415,271);
  }
  let seed=53;
  const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const drops=Array.from({length:760},()=>[rnd(),rnd()*.83,.45+2.63*rnd()**2,rnd(),rnd()]);
  function glass(car,night,quiet){
    const {s}=car,phase=car.wiper%1,swing=(1-Math.cos(tau*phase))*.5;
    const mount=.804*H,arms=[W*.094,W*.52],length=Math.min(.452*W,.787*H);
    const maxAngle=Math.min(1.4,Math.asin(Math.min(1,H*.74/length)));
    const blade=.035+maxAngle*swing;
    const shine=grad(0,0,0,H*.84,night>.52?'#16448424':'#7190af22','#a6bad400','#cce1ff05','#cce1ff23');
    g.fillStyle=shine;g.fillRect(0,0,W,H*.84);
    if(!quiet){
      for(const [px,py,size,u,f] of drops){
        const age=(s.time*(.16+.078*f)+u)%1;
        const y=H*(py+Math.max(0,age-.57)**2*.58),x=W*px+Math.sin(u*123)*age*4;
        const pivot=x<arms[1]?arms[0]:arms[1];
        const angle=Math.atan2(mount-y,x-pivot),dist=Math.hypot(x-pivot,mount-y);
        let fade=Math.min(1,age*10,(1-age)*10);
        if(dist<length&&dist>length*.22&&angle>.035&&angle<maxAngle+.035){
          const last=Math.acos(1-2*(angle-.035)/maxAngle)/tau;
          const since=phase>=1-last?phase-1+last:phase>=last?phase-last:phase+last;
          fade*=limit((since+(car.dryTime||0))*(1.8+car.air.wind*.008)-f*.83,0,1);
        }
        if(fade<.03)continue;
        const r=H*size*.00182*fade;
        g.fillStyle=night>.52?'#9ccfff31':'#1426353f';g.beginPath();
        g.ellipse(x,y,r,r*(1+age*.49),.14,0,tau);g.fill();
        dot(x-r*.3,y-r*.62,Math.max(.22,r*.36),'#effbff9c');
        if(size>1.75)arc(x,y,r,.41,2.6,'#e2f6ff62',r*.32);
      }
    }
    for(const origin of arms){
      g.save();g.translate(origin,mount);g.rotate(quiet?-.035:-blade);
      const h=H*.004;
      stroke(0,0,length*.58,-h*3,'#090d10',h*2.6);
      stroke(0,-h,length*.58,-h*4,'#606972',h*.37);
      for(const i of [-1,1])stroke(length*.57,-h*3,length*(.57+.263*i),-h,'#11161b',h*1.45);
      stroke(length*.22,0,length,0,'#111418',h*2.4);
      stroke(length*.22,-h,length,-h,'#616a6a',h*.41);g.restore();
    }
    for(const side of [-1,1]){
      g.save();if(side===1){g.translate(W,0);g.scale(-1,1)}
      const p=Math.min(W*.105,H*.19);
      g.beginPath();g.moveTo(0,0);g.lineTo(p,.006*H);g.lineTo(-.009*W,.824*H);g.lineTo(0,.82*H);
      g.fillStyle=grad(0,0,p,H*.02,'#05070d','#242a30','#33383c','#10151a');g.fill();
      stroke(p,0,-.009*W,.824*H,night>.52?'#596278':'#cca986',H*.004);
      stroke(p*.87,0,-.018*W,.812*H,'#05080e',H*.009);
      g.restore();
    }
    g.fillStyle=grad(0,0,0,H*.064,'#04060b','#161b20','#303436');
    g.beginPath();g.moveTo(0,0);g.lineTo(W,0);g.lineTo(W,H*.068);
    g.quadraticCurveTo(W*.52,H*.001,0,H*.061);g.closePath();g.fill();
  }
  function dial(x,y,r,value,max,label,unit,warning=false){
    const color=warning?'#ff7156':amber;
    dot(x,y,r,'#080c10');arc(x,y,r,0,tau,'#748087',2);
    arc(x,y,r*.93,0,tau,'#283339',r*.067);
    dot(x,y,r*.87,grad(x,y-r,x,y+r,'#1e2f38','#071015','#101925'));
    for(let i=0;i<=30;i++){
      const a=3.46+i*.084,c=Math.cos(a),s=Math.sin(a),l=i%5?.788:.7;
      stroke(x+c*r*l,y+s*r*l,x+c*r*.855,y+s*r*.855,i>=26?'#ff834f':'#ceece5',i%5?r*.012:r*.031);
    }
    const a=3.46+2.52*limit(value/max,0,1);
    stroke(x+Math.cos(a)*r*.55,y+Math.sin(a)*r*.55,x+Math.cos(a)*r*.873,y+Math.sin(a)*r*.873,color,r*.044);
    type(value,x,y-r*.19,r*.47,white,'center','Arial');
    type(unit,x,y+r*.148,r*.149,color);
    type(label,x,y+r*.402,r*.124,'#a7c1c8');
  }
  function dashboard(car,night,flash){
    const x=W*.283,y=H*.948,r=Math.min(H*.144,W*.073);
    const edge=flash>.24?'#c7dbed':night>.52?'#486079':'#a58d72';
    g.beginPath();g.moveTo(0,.798*H);g.quadraticCurveTo(W*.4,.779*H,W,.811*H);g.lineTo(W,H);
    g.lineTo(0,H);g.closePath();g.fillStyle=grad(0,.781*H,0,H,edge,'#252c30','#0d1219','#161b21','#080a0e');g.fill();
    stroke(0,H*.845,W,H*.853,'#121519',4);
    stroke(0,H*.85,W,H*.858,'#7b8584',1);
    for(const a of [.018,.671,.919]){
      box(W*a,H*.879,W*.077,H*.133,5,'#060b10','#58616a');
      for(let j=0;j<8;j++)stroke(W*(a+.005),H*(.884+.015*j),W*(a+.071),H*(.884+.015*j),'#262c33',H*.005);
    }
    // Recessed instruments under a padded binnacle.
    box(x-r*2.65,y-r*1.116,5.3*r,2*r,r*.72,grad(x,y-r*1.12,x,y,'#545655','#191e23','#080c11'),edge);
    box(x-r*2.56,y-r*1.03,5.12*r,2*r,r*.77,'#0b0f14','#333d46');
    dial(x,y,r,car.speedMph,90,'',car.speed<-.15?'REV':'MPH');
    dial(x-r*1.76,y-r*.11,r*.715,Math.ceil(car.health),100,'','TRUCK %',car.health<32);
    dial(x+r*1.76,y-r*.11,r*.715,Math.round(car.air.wind),175,'','WIND MPH',car.air.wind>74);
    // Steering rim with an index at twelve o'clock and stitched grips.
    const R=r*2.92;
    g.save();g.translate(x,y+r*1.48);g.rotate(car.steer*1.65);
    arc(0,0,R,0,tau,'#020508',r*.39);
    arc(0,0,R,0,tau,grad(-R,0,R,0,'#191a1d','#414349','#11151b','#34373d','#10131a'),r*.333);
    arc(0,0,R+r*.157,0,tau,'#797771',r*.016);
    g.setLineDash([r*.034,r*.04]);arc(0,0,R-r*.117,0,tau,'#b0a48a',r*.014);g.setLineDash([]);
    arc(0,0,R,4.678,4.746,'#d99739',r*.336);g.restore();
    // VHF receiver and rack lights.
    const w=Math.min(W*.195,H*.36),b=w*.355,rx=W*.574-w/2,ry=H-b*1.18;
    box(rx-4,ry-5,w+8,b+14,7,'#080b10','#777575');
    box(rx,ry,w,b+5,4,'#22292f','#06080c');
    box(rx+w*.148,ry+b*.085,w*.704,b*.59,3,'#071217','#394a4f');
    type('WX  162.550',rx+w*.5,ry+b*.279,w*.085,amber);
    type('PROBES   '+car.remaining+' / 3',rx+w*.5,ry+b*.518,w*.054,mint);
    for(const i of [.077,.923]){
      dot(rx+w*i,ry+b*.381,w*.062,'#070a0d');dot(rx+w*i,ry+b*.381,w*.048,'#50575c');
      dot(rx+w*i,ry+b*.381,w*.043,'#151a21');stroke(rx+w*i,ry+b*.381,rx+w*(i+.017),ry+b*.27,white,1.4);
    }
    for(let j=0;j<8;j++){
      box(rx+w*(.06+j*.113),ry+b*.76,w*.088,b*.155,2,'#11161a','#474c50');
      if(j<car.remaining)dot(rx+w*(.104+j*.113),ry+b*.83,w*.009,mint);
    }
  }
  function tablet(car,velocity,inside,compact){
    const w=compact?Math.min(W*.405,H*.48):Math.min(W*.263,H*.45);
    const h=w*.691,x=W-w-(inside&&!compact?W*.050:W*.024),y=H-h-(compact?H*.03:H*.018);
    g.save();g.translate(x+w/2,y+h/2);
    if(inside&&!compact)g.rotate(-.031);
    g.translate(-w/2,-h/2);
    box(-w*.032,-w*.033,w*1.064,h+w*.074,w*.041,'#080c11','#535a5c');
    box(-w*.022,-w*.023,w*1.044,h+w*.046,w*.03,grad(0,0,0,h,'#343f46','#121c21','#15191f'),'#76808a');
    for(const i of [.005,.995])for(const j of [.005,.995])dot(w*i,j*h,w*.008,'#04090c');
    box(w*.02,w*.011,w*.96,h-w*.02,w*.016,'#09161b','#171e24');
    const size=w*.048;
    type(velocity?'RADIAL  /  VEL':'DOPPLER  /  REF',w*.055,w*.064,size,mint,'left');
    type('R53',w*.948,w*.064,size,'#8caaae','right');
    g.drawImage(map,w*.039,w*.114,w*.922,w*.519);
    for(let j=0;j<8;j++)box(w*(.04+j*.115),w*.644,w*.114,w*.012,0,
      (velocity?['#32ebad','#20b087','#197364','#153e43','#582833','#862e38','#ed4737','#ff8d82']:
        ['#21584a','#089859','#94ac2f','#ffd140','#ed8621','#ef4537','#bb2747','#f570ad'])[j]);
    g.restore();
  }
  function smallCluster(car){
    const h=limit(H*.104,49,78),w=Math.min(W*.516,h*3.15),x=W*.023,y=H-h-H*.028;
    const size=Math.min(h*.19,w*.067);
    box(x,y,w,h,6,'#09161ef0','#62747d');
    type(car.speedMph,x+w*.218,y+h*.385,2.27*size,white);
    type(car.speed<-.1?'REV':'MPH',x+w*.218,y+h*.784,size,amber);
    type('TRUCK '+Math.ceil(car.health)+'%',x+w*.435,y+h*.346,size,car.health<32?'#ff855f':mint,'left');
    type('WIND '+Math.round(car.air.wind),x+w*.435,y+h*.694,size,amber,'left');
  }
  return function draw(car,inside,velocity,quiet,night,flash,hide,coarse,tilt=0){
    const ratio=Math.min(1.5,devicePixelRatio||1);
    W=innerWidth;H=innerHeight;
    const compact=W<790||H<470||coarse;
    if(canvas.width!==Math.floor(W*ratio)||canvas.height!==Math.floor(H*ratio)){
      canvas.width=Math.floor(W*ratio);canvas.height=Math.floor(H*ratio);
    }
    g.setTransform(ratio,0,0,ratio,0,0);g.clearRect(0,0,W,H);
    if(inside){
      // Looking down reveals the gauges. Keep the radar and touch targets fixed.
      const rise=Math.max(0,-tilt)*H*.4;
      g.save();g.translate(0,-rise);
      if(rise){g.fillStyle='#080a0e';g.fillRect(0,H-1,W,rise+1)}
      glass(car,night,quiet);
      if(!compact)dashboard(car,night,flash);
      else box(-5,H*.792,W+10,H*.24+rise,8,grad(0,.79*H,0,H+rise,'#514f49','#131b23','#090e15'));
      g.restore();
    }
    if(hide)return;
    if(prev!==car||car.s.time-lastScan>.108||velocity!==lastMode){
      prev=car;lastScan=car.s.time;lastMode=velocity;scan(car,velocity);
    }
    if(touchRadar)return;
    if(!inside||compact)smallCluster(car);
    tablet(car,velocity,inside,compact);
  };
}
