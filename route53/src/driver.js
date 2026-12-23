// Independent steering and pedal contacts. Sample changes at their 60 Hz
// boundaries so a quick tap between two slow frames survives the catch-up.
function makeDriverControls($,keys,active){
  const fingers=new Map(),queue=[];
  const steer=['turnLeft','turnRight'],feet=['brakePedal','gasPedal'];
  const holds=[...steer,...feet,'park'];
  let cruise=false,input=[0,0,false];
  function held(id){
    for(const finger of fingers.values())if(finger.id===id)return true;
    return false;
  }
  function sample(deploy=false){
    const has=(a,b)=>keys.has(a)||keys.has(b);
    const hand=held('park')||has('ShiftLeft','ShiftRight')||
      (keys.has('Space')&&$('spaceAction').value==='brake');
    const brake=held('brakePedal')||has('KeyS','ArrowDown');
    if(hand||brake)cruise=false;
    const gas=held('gasPedal')||has('KeyW','ArrowUp')||cruise;
    const left=held('turnLeft')||has('KeyA','ArrowLeft');
    const right=held('turnRight')||has('KeyD','ArrowRight');
    const next=[Number(right)-Number(left),Number(gas)-Number(brake),hand||(gas&&brake)];
    queue.push({time:performance.now()*.001,next,deploy});
    for(const id of holds)$(id).classList.toggle('down',held(id));
    $('cruise').setAttribute('aria-pressed',cruise);
    $('gasPedal').classList.toggle('latched',cruise);
  }
  function read(until){
    let drop=false;
    while(queue.length&&queue[0].time<=until){
      const change=queue.shift();
      input=change.next;
      if(change.deploy)drop=true;
    }
    return [...input,drop,$('steerAssist').value==='on'];
  }
  function reset(){
    fingers.clear();queue.length=0;cruise=false;input=[0,0,false];
    for(const id of holds)$(id).classList.remove('down');
    $('cruise').setAttribute('aria-pressed',false);
    $('gasPedal').classList.remove('latched');
  }
  function lift(e){
    if(fingers.delete(e.pointerId))sample();
  }
  function slide(e){
    const f=fingers.get(e.pointerId);
    if(!f||f.id==='park')return;
    const x=e.clientX,y=e.clientY;
    // Swiping from Gas to Probe keeps the throttle open. Latch one
    // deployment until lift, even if the thumb crosses the button again.
    if(f.id==='gasPedal'&&!f.dropped&&!$('drop').disabled){
      const b=$('drop').getBoundingClientRect();
      if(x>=b.left&&x<=b.right&&y>=b.top-12&&y<=b.bottom-5){
        f.dropped=true;sample(true);return;
      }
    }
    const other=f.pair[f.id===f.pair[0]?1:0],b=$(other).getBoundingClientRect();
    if(x>=b.left-1&&x<=b.right+1&&y>=b.top-6&&y<=b.bottom+10){
      f.id=other;sample();
    }
  }
  for(const id of holds){
    const btn=$(id);
    btn.onpointerdown=e=>{
      if(!active()||e.button!==0)return;
      e.preventDefault();
      btn.setPointerCapture(e.pointerId);
      fingers.set(e.pointerId,{id,pair:steer.includes(id)?steer:feet,dropped:false});
      sample();
    };
    btn.onpointermove=slide;
    btn.onpointerup=btn.onpointercancel=btn.onlostpointercapture=lift;
    btn.oncontextmenu=e=>e.preventDefault();
  }
  // Non-primary fingers do not reliably generate a click on mobile.
  for(const id of ['drop','cruise']){
    const btn=$(id);
    const act=()=>{
      if(!active()||btn.disabled)return;
      if(id==='cruise')cruise=!cruise;
      sample(id==='drop');
    };
    btn.onpointerdown=e=>{if(e.button===0){e.preventDefault();act()}};
    btn.onclick=e=>{btn.blur();if(!e.detail)act()};
    btn.oncontextmenu=e=>e.preventDefault();
  }
  return {sample,read,reset};
}
