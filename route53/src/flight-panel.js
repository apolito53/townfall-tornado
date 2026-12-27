// Flight inputs never enter the pickup's pedal queue. One finger owns the
// planar stick, another can change altitude, and the glass stays draggable.
function makeFlightPanel($,keys,touch,active){
  const stick=$('flightStick'),nub=$('flightNub'),buttons=[$('liftUp'),$('liftDown')];
  const tape=$('bearingTape').getContext('2d');
  const trim=(v,min,max)=>Math.max(min,Math.min(max,v));
  const down=(a,b)=>Number(keys.has(a)||keys.has(b));
  const set=(id,v)=>{if($(id).textContent!==v)$(id).textContent=v};
  const lift=new Map();
  let pilot=null,right=0,forward=0;
  if(touch)$('flightGuide').textContent='Drag to aim · Release stick to hover';
  function center(){
    pilot=null;right=forward=0;stick.classList.remove('down');nub.style.transform='';
  }
  function move(e){
    if(e.pointerId!==pilot)return;
    const r=stick.getBoundingClientRect(),radius=r.width*.32;
    const x=e.clientX-r.x-r.width/2,y=e.clientY-r.y-r.height/2;
    const d=Math.hypot(x,y),power=trim((d-4)/(radius-4),0,1);
    right=power*x/(d||1);forward=-power*y/(d||1);
    nub.style.transform='translate('+right*radius+'px,'+(-forward*radius)+'px)';
  }
  stick.onpointerdown=e=>{
    if(!active()||pilot!==null||e.button!==0)return;
    e.preventDefault();pilot=e.pointerId;stick.setPointerCapture(pilot);stick.classList.add('down');move(e);
  };
  stick.onpointermove=move;
  stick.onlostpointercapture=stick.onpointercancel=stick.onpointerup=e=>{if(pilot===e.pointerId)center()};
  for(const [i,button] of buttons.entries()){
    button.onpointerdown=e=>{
      if(!active()||e.button!==0)return;
      e.preventDefault();button.setPointerCapture(e.pointerId);
      lift.set(e.pointerId,i);button.classList.add('down');
    };
    button.onlostpointercapture=button.onpointerup=button.onpointercancel=e=>{
      if(lift.delete(e.pointerId)&&![...lift.values()].includes(i))button.classList.remove('down');
    };
  }
  function step(drone){
    let vertical=Number(keys.has('Space'))-down('ShiftLeft','ShiftRight');
    for(const i of lift.values())vertical+=i===0?1:-1;
    drone.tick(trim(right+down('KeyD','ArrowRight')-down('KeyA','ArrowLeft'),-1,1),
      trim(forward+down('KeyW','ArrowUp')-down('KeyS','ArrowDown'),-1,1),trim(vertical,-1,1));
  }
  function reset(){
    center();lift.clear();
    for(const b of buttons)b.classList.remove('down');
  }

  // The heading strip is north-referenced. The amber kite points to the
  // rotation centre, staying on the nearest edge when it is out of view.
  const dirs=['N','NE','E','SE','S','SW','W','NW'];
  function compass(d,s){
    const g=tape,deg=180/Math.PI,heading=(d.yaw*deg%360+360)%360;
    const bearing=Math.atan2(s.x-d.x,d.z-s.z)*deg;
    const delta=(bearing-heading+540)%360-180;
    g.setTransform(2,0,0,2,0,0);g.clearRect(0,0,360,51);
    g.fillStyle='#071520ad';g.beginPath();g.roundRect(1,1,358,43,8);g.fill();
    g.textAlign='center';g.font='bold 12px monospace';
    for(let i=Math.floor(heading/5)-11;i<=Math.floor(heading/5)+12;i++){
      const x=180+(i*5-heading)*3;
      if(x<8||x>352||Math.abs(x-180)<27)continue;
      g.fillStyle=i%3?'#d0e7ef8a':'#eaf6fc';
      g.fillRect(x,23,1.4,i%3?4:8);
      if(!(i%9))g.fillText(dirs[(i/9+8)%8],x,18);
    }
    g.font='bold 16px monospace';g.fillStyle='#fff';
    g.fillText(String(Math.round(heading)%360).padStart(3,'0')+'°',180,21);
    g.fillStyle='#8fffe4';g.fillRect(179,26,2,6);
    const x=trim(180+delta*3,10,350);
    g.fillStyle='#ffbd43';g.beginPath();
    if(Math.abs(delta)>57){
      const sign=Math.sign(delta);
      g.moveTo(x-4*sign,30);g.lineTo(x+4*sign,36);g.lineTo(x-4*sign,42);
    }else{
      g.moveTo(x,33);g.lineTo(x+5,38);g.lineTo(x,43);g.lineTo(x-5,38);
    }
    g.closePath();g.fill();
  }
  function draw(drone,rig,clock,elapsed){
    const {s}=rig,range=Math.hypot(s.x-drone.x,s.z-drone.z);
    set('flightRange','EF'+s.level+' · '+Math.round(range)+' m');
    set('flightTime',clock);set('flightTruck',Math.ceil(rig.health)+'%');
    $('truckCondition').classList.toggle('critical',rig.health<40||rig.air.wind>85);
    set('flightAlt',Math.round(drone.y)+' m');
    set('flightSpeed',String(Math.round(2.23694*Math.hypot(drone.vx,drone.vz))));
    $('droneTrack').setAttribute('aria-pressed',drone.tracking);
    if(touch)$('flightGuide').classList.toggle('faded',elapsed>7);
    compass(drone,s);
  }
  return {step,reset,draw};
}
