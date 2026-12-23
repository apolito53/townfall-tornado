// One opaque texture for the binnacle (upper 384 rows) and the weather
// receiver (lower 128). The truck renderer maps each region to its own mesh.
function makeCluster(){
  function panel(){
    const c=document.createElement('canvas');
    c.width=1024;c.height=512;
    const g=c.getContext('2d',{alpha:false});
    g.textAlign='center';g.textBaseline='middle';
    return g;
  }
  const face=panel(),live=panel();
  const white='#f5ffff',ice='#75f3ed',amber='#ffbd53',red='#ff6549';
  const tau=Math.PI*2,start=.81*Math.PI,sweep=1.38*Math.PI;
  const theta=f=>start+sweep*f;
  const dials=[
    {x:165,r:151,limit:100,step:20,warn:f=>f<.32,color:ice},
    {x:512,r:186,limit:90,step:10,warn:f=>f>=.84,color:amber},
    {x:859,r:151,limit:200,step:40,warn:f=>f>=.42,color:amber}
  ];
  function label(g,text,x,y,size,color){
    g.fillStyle=color;g.font='bold '+size+'px Arial,sans-serif';g.fillText(text,x,y);
  }
  function ring(g,r,width,color,a=0,b=tau){
    g.beginPath();g.arc(0,0,r,a,b);g.lineWidth=width;g.strokeStyle=color;g.stroke();
  }
  function gradient(g,height,colors){
    const grad=g.createLinearGradient(0,-height,0,height);
    colors.forEach((c,i)=>grad.addColorStop(i/(colors.length-1),c));
    return grad;
  }
  function markings(d,night){
    const g=face;
    g.save();g.translate(d.x,192);g.scale(d.r/186,d.r/186);
    ring(g,181,8,gradient(g,181,['#d6dedf','#50575e','#202630','#879097']));
    ring(g,174,3,'#1e2b37');
    const bowl=g.createRadialGradient(0,18,41,0,0,172);
    bowl.addColorStop(0,'#03070b');bowl.addColorStop(.75,night?'#0c1925':'#182733');
    bowl.addColorStop(1,'#050b0f');
    g.beginPath();g.arc(0,0,172,0,tau);g.fillStyle=bowl;g.fill();
    for(let i=0;i<72;i++){
      const alarm=d.warn((i+.5)/72);
      ring(g,166,8,alarm?'#fc5237':'#31404a',theta(i/72)+.004,theta((i+1)/72)-.004);
    }
    const n=d.limit/d.step*5;
    for(let i=0;i<=n;i++){
      const a=theta(i/n),major=i%5===0;
      ring(g,major?150:155,major?19:9,major?white:'#8aabb7',a-.009,a+.009);
      if(major)label(g,i*d.step/5,Math.cos(a)*123,Math.sin(a)*123,20,night?'#a0c2ce':'#d6ecf3');
    }
    ring(g,100,2,'#3b4c54',start,theta(1));
    g.restore();
  }
  function receiver(){
    const g=face;
    g.save();g.translate(0,448);
    g.fillStyle=gradient(g,60,['#112830','#08141a','#0b1c23']);g.fillRect(4,-60,1016,120);
    for(let i=0;i<5;i++){
      g.fillStyle=ice;g.fillRect(26+i*14,27-i*11,9,13+i*11);
    }
    label(g,'NOAA',166,-21,35,ice);label(g,'WX  01',166,21,31,white);
    label(g,'162.550',416,3,87,amber);label(g,'MHz',623,16,35,amber);
    g.fillStyle='#527784';g.fillRect(694,-40,3,80);
    label(g,'PROBES',789,-20,30,ice);
    g.restore();
  }
  function reading(d,value,warning,unit){
    const g=live;
    const f=Math.min(1,Math.max(0,value/d.limit)),a=theta(f);
    const tint=warning?red:d.color;
    g.save();g.translate(d.x,192);g.scale(d.r/186,d.r/186);
    ring(g,166,8,tint,start,a);
    // The needle pivots behind the digital display.
    g.save();g.rotate(a);
    g.fillStyle='#ff5639';g.beginPath();g.moveTo(96,-8);g.lineTo(171,-2);
    g.lineTo(171,2);g.lineTo(96,8);g.fill();
    g.fillStyle='#ffeab6';g.fillRect(99,-1,70,2);g.restore();
    g.save();
    g.scale(.88,1);
    label(g,value,0,-6,unit==='MPH'?143:value>=100?108:126,warning?red:white);
    g.restore();
    label(g,unit,0,76,unit==='MPH'?32:27,tint);
    g.restore();
  }
  let dark,previous;
  function update(car,night){
    const speed=car.speedMph,health=Math.ceil(car.health),wind=Math.round(car.air.wind);
    const gear=car.speed<-.15?'R':!speed&&car.pedal===0?'P':'D';
    const key=[speed,gear,health,wind,car.remaining,night>.5].join('/');
    if(key===previous)return false;
    previous=key;
    if(dark!==(night>.5)){
      dark=night>.5;
      face.fillStyle='#030609';face.fillRect(0,0,1024,512);
      for(const d of dials)markings(d,dark);
      receiver();
    }
    const g=live;
    g.drawImage(face.canvas,0,0);
    reading(dials[0],health,health<32,'TRUCK %');
    reading(dials[1],speed,false,'MPH');
    reading(dials[2],wind,wind>=83,'WIND MPH');
    for(const [i,letter] of ['P','R','D'].entries()){
      const x=462+i*50,active=gear===letter;
      g.fillStyle=letter==='R'?amber:ice;
      if(active)g.fillRect(x-19,301,38,38);
      label(g,letter,x,322,29,active?'#07171e':'#739398');
    }
    for(let i=0;i<3;i++){
      g.fillStyle=i<car.remaining?ice:'#21414b';g.fillRect(731+41*i,456,34,24);
    }
    label(g,car.remaining+'/3',942,452,62,car.remaining?white:amber);
    return true;
  }
  return {canvas:live.canvas,update};
}
