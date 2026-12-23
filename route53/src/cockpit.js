// One live radar scan for the 3D tablet, the touchscreen button and the
// outside-camera HUD. No cab artwork is drawn on this canvas.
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
  function tablet(velocity,compact){
    const w=compact?Math.min(W*.405,H*.48):Math.min(W*.263,H*.45);
    const h=w*.691,x=W-w-W*.024,y=H-h-(compact?H*.03:H*.018);
    g.save();g.translate(x+w/2,y+h/2);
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
  const radar={map,revision:0};
  function update(car,velocity){
    if(prev!==car||car.s.time-lastScan>.108||velocity!==lastMode){
      prev=car;lastScan=car.s.time;lastMode=velocity;scan(car,velocity);radar.revision++;
    }
    return radar;
  }
  function draw(car,inside,velocity,hide){
    // Only external cameras use the floating instruments on desktop.
    canvas.hidden=inside||hide||!!touchRadar;
    if(canvas.hidden)return;
    const ratio=Math.min(1.5,devicePixelRatio||1);
    W=innerWidth;H=innerHeight;
    if(canvas.width!==Math.floor(W*ratio)||canvas.height!==Math.floor(H*ratio)){
      canvas.width=Math.floor(W*ratio);canvas.height=Math.floor(H*ratio);
    }
    g.setTransform(ratio,0,0,ratio,0,0);g.clearRect(0,0,W,H);
    smallCluster(car);
    tablet(velocity,W<790||H<470);
  }
  return {update,draw};
}
