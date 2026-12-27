// Only this shell knows about the DOM. Physics and controller input run at
// 60 Hz. The recording stores steering samples, not a video or scene copies.
function townfall(){
  const $=id=>document.getElementById(id);
  const clamp=(v,a,b)=>Math.min(b,Math.max(a,v)), TAU=Math.PI*2;
  const money=n=>'$'+Math.round(n).toLocaleString('en-US');
  const shortMoney=n=>n>=1e6?'$'+(n/1e6).toFixed(2)+'M':money(n);
  const display=$('display'), coarse=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0;
  const town=makeTown(53), renderer=makeRenderer(display), audio=new StormAudio();
  const cockpit=makeCockpit($('cab'),coarse?$('radarMode'):null),originalMode=$('modeInfo').textContent;
  document.body.classList.toggle('touch',coarse);
  let rig=null,drone=null,launched=0,outside=false,watch=false,velocity=false;
  const inCab=()=>!!rig&&!drone&&!outside&&!watch&&state!=='photo'&&state!=='compare';
  const limitTilt=tilt=>clamp(tilt,inCab()?-.74:-.95,1.38);
  const stash=(key,val)=>{try{if(val===undefined)return localStorage.getItem('tf53.'+key); localStorage.setItem('tf53.'+key,val)}catch{}};
  const bind=(id,f)=>{
    const button=$(id);
    button.addEventListener('click',e=>{button.blur();f()});
    // When another finger is steering, a tap may not synthesize a click.
    // Handle secondary taps directly on the live driving HUD.
    if(coarse&&button.closest('#controls,#fieldUI,#droneUI')){
      button.addEventListener('pointerup',e=>{
        if(rig&&state==='playing'&&e.pointerType==='touch'&&!e.isPrimary&&
          button.contains(document.elementFromPoint(e.clientX,e.clientY))){
          e.preventDefault();f();
        }
      });
    }
  };
  const drawText=(id,v)=>{if($(id).textContent!==String(v))$(id).textContent=v};
  const keys=new Set(), pulses=new Float32Array(16);
  const trips={
    quick:{start:'Start chase',info:'Drop a probe in the storm’s path. Record two seconds at 75+ mph and get 245 m clear.',
      tips:'Drop at the green diamond, record 75+ mph for two seconds and get 245 m clear.'},
    tour:{start:'Start tour',info:'Plant a probe, upload downtown, catch stronger winds and get back to Red Barn in five minutes.',
      tips:'Record 75+ mph for two seconds. Stop at the city relay for three seconds to upload and repair. Use a fresh probe for two seconds at 100+ mph. Return to Red Barn at least 245 m clear of the storm.'},
    drive:{start:'Free drive',info:'Explore by truck or launch the FPV drone. No time limit. Reuse probes and recover anytime.',
      tips:'The amber diamond on radar marks an optional crossing. Log two seconds at 75+ mph for a sample. A wreck puts you back on Route 53. Use Recover truck if you get stuck.'}
  };
  const entry=location.hash.slice(1);
  const tripLinks=new Map([['#chaser','quick'],['#tour','tour'],['#drive','drive'],['#fpv','drive']]);
  let launchOnPlay=entry==='fpv'||(!entry&&document.body.hasAttribute('data-fpv'));
  const chaserStart=tripLinks.get(location.hash)||(launchOnPlay||document.body.hasAttribute('data-chaser')?'drive':null);
  let trip=chaserStart||'quick';
  let s, state='init', mode=chaserStart?'chaser':'challenge', selected=0, muted=stash('mute')==='true', menuTime=4;
  let yaw=0,zoom=1,pitch=28, chase=false,eye=null,camTime=0,shot=0, hide=false;
  let quality=coarse?.52:.85,scale=coarse?.78:1, average=.016,frameTime=0, lastFrame=0,acc=0;
  let flash=0,nextFlash=7,strike=-10,shudder=0, timer=0, lastToast=0, toastP=0;
  let joystick=null, orbit=null, press=false, clickBurst=false, pausedFrom='playing',viewDirty=true;
  let runTick=0, record=[], playback=false, assisted=false, nextMap=0;
  const driver=makeDriverControls($,keys,()=>state==='playing'&&rig&&!playback&&!drone);
  const flight=makeFlightPanel($,keys,coarse,()=>state==='playing'&&!!drone);
  const trace=[], now=()=>performance.now()*.001;
  const endTicks=180*60;
  const sites=[[0,485],[0,82],[92,93],[0,336],[-318,92],[-96,513],[15.6,113]];
  const fmtTime=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
  const launchCursor=()=>{acc=0;lastFrame=now();viewDirty=true};
  const initBtn=(id,n)=>{
    const btn=document.createElement('button');btn.innerText='EF'+n;
    btn.onclick=()=>{
      if(id==='editLevel'){s.setLevel(n);eye=null;viewDirty=true}
      else selected=n;
      syncLevels();btn.blur();
    };
    $(id).append(btn);
  };
  function syncLevels(){
    for(const id of ['startLevel','editLevel']){
      Array.from($(id).children).forEach((b,i)=>b.setAttribute('aria-pressed',i===(id==='editLevel'?s.level:selected)));
    }
  }
  for(let i=0;i<=5;i++){initBtn('startLevel',i);initBtn('editLevel',i)}
  function setMode(m){
    mode=m;const free=m==='roam';
    const driving=m==='chaser';
    document.body.classList.toggle('driving',driving);
    $('chaseBinds').hidden=!driving;$('stormBinds').hidden=driving;
    $('drivePrefs').hidden=!driving;
    $('chaseModes').hidden=!driving;
    for(const id of Object.keys(trips))$(id).setAttribute('aria-pressed',trip===id);
    const direct=driving&&trip==='drive'&&launchOnPlay;
    $('play').querySelector('span').textContent=direct?'Launch drone':driving?trips[trip].start:'Touch down';
    $('play').querySelector('use').setAttribute('href',direct?'#quad':driving?'#pickup':'#twist');
    drawText('modeInfo',direct?'Fly in Free Drive. The camera tracks the storm. Drag to aim or tap Truck to drive.':driving?trips[trip].info:originalMode);
    for(const id of ['challenge','roam','chaser'])$(id).setAttribute('aria-pressed',m===id);
    $('startLevel').hidden=$('spawn').hidden=!free;
    $('modeInfo').hidden=free;
    const scoreKey=trip==='tour'?'tour':'probe';
    const chaseBest=trip==='drive'?'UNLIMITED':Number(stash(scoreKey))?'BEST '+stash(scoreKey)+' MPH':
      trip==='tour'?'05:00  /  4 LEGS':'01:30  /  3 PROBES';
    drawText('best',driving?chaseBest:free?'UNLIMITED':Number(stash('best'))?'BEST '+shortMoney(stash('best')):Number(stash('assist'))?'AUTO '+shortMoney(stash('assist')):'03:00  /  EF0');
    syncLevels();
  }
  function sound(){
    $('audio').querySelector('use').setAttribute('href',muted?'#mute':'#volume');
    $('audio').setAttribute('aria-pressed',!muted);
    if(muted||state!=='playing')audio.mute();else audio.start();
  }
  // A shared link can open at a specific hour without changing the
  // recipient's saved preference. User-initiated switches are remembered.
  let night=entry==='night'||(entry!=='sunset'&&stash('night')==='true');
  let exposure=Number(night);
  function setNight(active,save=true){
    night=active;
    if(save)stash('night',String(night));
    $('lighting').value=String(+night);
    drawText('photoHour',night?'Sunset':'Night');
    $('clock').setAttribute('aria-pressed',String(night));
    $('clock').querySelector('use').setAttribute('href',night?'#sun':'#moon');
    $('clock').querySelector('span').textContent=night?'Sunset':'Night';
    $('clock').title='Switch to '+(night?'sunset':'night')+' (N)';
    document.body.classList.toggle('night',night);
    if(state==='paused'||state==='result'||state==='photo'||state==='compare'||$('minimal').checked)exposure=+night;
    viewDirty=true;
  }
  setNight(night,false);
  bind('clock',()=>setNight(!night));
  $('lighting').onchange=()=>setNight($('lighting').value==='1');
  addEventListener('hashchange',()=>{
    if(['#night','#sunset'].includes(location.hash))setNight(location.hash==='#night',false);
    const choice=tripLinks.get(location.hash);
    if(state==='menu'&&choice){launchOnPlay=location.hash==='#fpv';trip=choice;setMode('chaser')}
  });
  let restoreTimer;
  function revealRestore(){
    const panel=$('hiddenHud');
    panel.classList.remove('idle');
    if(coarse)return;
    clearTimeout(restoreTimer);
    restoreTimer=setTimeout(()=>panel.classList.add('idle'),3000);
  }
  function syncHud(){
    $('controls').hidden=!['menu','playing'].includes(state)||hide;
    $('hud').hidden=state!=='playing'||hide;
    $('hiddenHud').hidden=state!=='playing'||!hide;
    if(!$('hiddenHud').hidden)revealRestore();
    else clearTimeout(restoreTimer);
  }
  function screen(name){
    state=name;
    $('cover').hidden=true;
    $('menu').hidden=name!=='menu';
    $('splitView').hidden=name!=='compare';
    if(name==='compare')$('perf').hidden=true;
    $('photo').hidden=name!=='photo';
    // A clean shot ends when we resume or switch between truck and drone.
    if(name==='playing'&&rig)hide=false;
    syncHud();
    $('cab').hidden=!rig||!!drone||!['playing','paused','result'].includes(name);
    $('fieldUI').hidden=!rig||!!drone;
    $('droneUI').hidden=!drone;
    $('pause').hidden=name!=='playing';
    $('overlay').hidden=name==='playing'||name==='menu'||name==='photo'||name==='compare';
    $('overlay').scrollTop=0;
    release();
    sound();launchCursor();
  }
  function reset(level){
    rig=drone=null;outside=watch=velocity=false;orbit=null;
    previousView=null;s=new StormSim(town);s.setLevel(level);
    yaw=0;chase=false;eye=null;camTime=0;shot=0;hide=false;playback=false;
    renderer.clear();trace.length=0;nextMap=0;runTick=0;assisted=false;
    timer=0;strike=-10;lastToast=0;nextFlash=6.7;shudder=0;pulses.fill(0);flash=0;
    $('alert').style.opacity=0;
    syncCamera();
  }
  function home(){
    reset(2);s.x=-39;s.z=381;
    setMode(mode);screen('menu');
  }
  function play(replay=false){
    audio.reset();
    reset(mode==='roam'?selected:0);
    if(mode==='roam')[s.x,s.z]=sites[$('site').selectedIndex];
    playback=replay;
    if(!replay)record=[];
    else chase=mode!=='chaser';
    if(mode==='chaser'){
      rig=new Intercept(s,town,trip);
      if(launchOnPlay&&rig.free&&!replay){drone=new ScoutDrone(rig);launched=s.time}
      launchOnPlay=false;
      outside=replay;
      syncTruck();
    }
    syncCamera();
    screen('playing');hud();
  }
  function toast(msg,secs=1.6,priority=1){
    if(priority<toastP&&s.time<lastToast)return;
    lastToast=s.time+secs;toastP=priority;
    drawText('alert',msg);$('alert').style.opacity='1';
  }
  function cameraSettings(){
    zoom=Number($('zoom').value)/100;pitch=Number($('pitch').value);
    viewDirty=true;
  }
  let slowFrames=0;
  function qualitySettings(){
    const k=$('quality').value;
    [quality,scale]=({low:[0,.63],med:[.52,.83],high:[1,1],auto:coarse?[.52,.78]:[.83,1]})[k];
    average=.016;slowFrames=0;stash('quality',k);viewDirty=true;
  }
  function syncCamera(){
    $('feed').hidden=!chase;
    $('camera').setAttribute('aria-pressed',chase);
    $('camera').querySelector('span').textContent=chase?'Aerial':'Roadside';
    eye=null;camTime=0;viewDirty=true;
  }
  function toggleDrone(){
    if(!rig||state!=='playing')return;
    drone=drone?null:new ScoutDrone(rig);
    launched=s.time;previousView=null;outside=watch=false;
    screen('playing');hud();
  }
  function toggleTrack(){
    if(!drone||state!=='playing')return;
    orbit=null;drone.toggleTrack();hud();
  }
  function toggleCamera(){
    if(state!=='playing')return;
    if(drone)return;
    if(rig){outside=!outside;watch=false;orbit=null;syncTruck();return}
    chase=!chase;syncCamera();
    if(chase)toast(playback?'Roadside replay':$('follow').checked?'Auto chase · steer to override':'Chaser • north is up',1.7,2);
  }
  function stats(id){
    if(rig){
      const list=[[rig.peak+' mph','Peak gust'],[Math.ceil(rig.health)+'%','Truck'],
        rig.free?[rig.samples,'Samples']:rig.tour?[rig.samples+' / 2','Samples']:[rig.probes.length+' / 3','Probes']];
      $(id).innerHTML=list.map(([v,k])=>'<div><b>'+v+'</b><small>'+k+'</small></div>').join('');
      return;
    }
    $(id).innerHTML=[[s.stats.buildings,'Buildings'],[s.stats.cars,'Cars'],[s.stats.vehicleHits,'Car hits']].map(([v,k])=>'<div><b>'+v+'</b><small>'+k+'</small></div>').join('');
  }
  const tripClock=()=>fmtTime(rig.free?s.time:Math.max(0,rig.limit-Math.floor(s.time)));
  function pause(){
    if(state==='paused'){resume();return}
    if(state!=='playing'&&state!=='menu')return;
    pausedFrom=state;
    const menu=state==='menu';
    $('result').hidden=true;$('prefs').hidden=false;
    $('photoStart').hidden=menu;
    $('recover').hidden=!rig?.free;
    $('liveStats').hidden=menu;if(!menu)stats('liveStats');
    $('restart').hidden=menu;$('exit').hidden=menu;
    $('editLevel').hidden=menu||mode!=='roam';
    const driving=mode==='chaser';
    drawText('title',drone?'Flight paused':driving?(menu?'Chaser controls':'Chase paused'):menu?'Storm controls':'Storm paused');
    if(drone)drawText('tips',(coarse?'Fly with the left stick. Hold the arrows to climb or descend.':'Fly with WASD. Space climbs and Shift descends.')+
      ' Release to hover. Drag to aim. Track locks onto the storm. Truck returns to the cab.'+
      (playback?' The recorded drive continues while you fly.':' The truck brakes while the storm and clock keep moving.'));
    else drawText('tips',driving?(coarse?'Steer with the arrows. Hold Gas or tap Cruise to accelerate. Brake cancels Cruise. Hold Brake to reverse or (P) to stop. Tap Probe or slide up from Gas to drop one. Tap Track to watch the storm. Drag the scenery down to look up. Tap the radar to switch views. ':'Tap to correct your heading, hold to turn. Hold Q to watch the storm. Drag to look around. Drag up to see the sky. ')+
      'Drone launches a flying camera. Road assist straightens small corrections on pavement. '+trips[trip].tips+
      (trip==='quick'?'':' A fourth drop replaces the oldest probe.'):stormTips);
    drawText('eyebrow',menu?'Prairie County':(playback?'Replay':mode==='roam'?'Free roam':'Outbreak')+' / '+money(s.score));
    if(driving)drawText('eyebrow',menu?'Prairie County':(playback?'Replay':rig.free?'Free drive':rig.tour?'Field tour':'Unit 53')+' / '+tripClock());
    drawText('resume',menu?'Back':playback?'Resume replay':'Resume');
    drawText('restart',playback?'Restart replay':'Restart');
    drawText('exit','Main menu');
    syncLevels();screen('paused');
  }
  function resume(){
    if(state==='result'){play();return}
    if(state==='paused'){screen(pausedFrom);if(state==='playing')hud()}
  }
  function chaseReport(){
    if(rig.result==='lost')return ['Truck disabled','The pickup took too much damage. Drop early, then move away from the core.'];
    if(rig.tour){
      if(rig.result==='clear')return ['Back at Red Barn','Your probes clocked '+rig.first.peak+' and '+rig.winner.peak+' mph. You made it home in '+s.time.toFixed(1)+' seconds.'];
      const missed={
        probe:'Drop a probe ahead of the storm for two seconds at 75+ mph.',
        relay:'First reading in. Stop at the city relay for three seconds to upload.',
        strong:'Upload complete. Drop a fresh probe for two seconds at 100+ mph.',
        home:'Both samples in. Return to Red Barn with 245 m between you and the storm.'
      };
      return ['Tour timed out',missed[rig.stage]];
    }
    if(rig.result==='clear')return ['Intercept complete','Probe 0'+rig.winner.id+' transmitted '+rig.winner.peak+' mph. You cleared the storm in '+s.time.toFixed(1)+' seconds.'];
    if(rig.data)return ['Caught inside','You captured the wind. Get at least 245 m away before the clock runs out.'];
    return ['Signal lost','Drop a probe near a marked crossing before the funnel arrives. It needs two seconds at 75 mph or higher.'];
  }
  function finish(){
    drone=null;
    $('keepDriving').hidden=!rig;
    if(rig){
      const clear=rig.result==='clear',key=rig.tour?'tour':'probe';
      const pb=clear&&!playback&&rig.peak>Number(stash(key)||0);
      if(pb)stash(key,rig.peak);
      hide=false;
      drawText('eyebrow',(rig.tour?'Field tour':'Chaser')+' / '+(playback?'replay':pb?'new peak':'field report'));
      const [title,outcome]=chaseReport();
      drawText('title',title);drawText('outcome',outcome);
      $('result').hidden=false;$('prefs').hidden=true;
      $('restart').hidden=false;$('exit').hidden=false;
      drawText('resume','Chase again');drawText('restart','Watch replay');drawText('exit','Main menu');
      screen('result');stats('resultStats');map(true);return;
    }
    const key=assisted?'assist':'best';
    const pb=s.score>Number(stash(key)||0)&&!playback;
    if(pb)stash(key,s.score);
    hide=false;
    drawText('eyebrow',playback?'Chaser replay':assisted?(pb?'New assisted record':'Assisted • final survey'):pb?'New county record':'Outbreak • final survey');
    drawText('title',money(s.score));
    drawText('outcome','EF'+s.level+'  /  '+s.mph+' mph  /  '+s.stats.peakCombo+' hit chain. '+(s.level===5?'You reached the strongest class.':'Reach EF5 by stringing together longer runs through town.'));
    $('result').hidden=false;$('prefs').hidden=true;
    $('restart').hidden=false;$('exit').hidden=false;
    drawText('resume','Play again');drawText('restart','Watch replay');drawText('exit','Main menu');
    screen('result');
    stats('resultStats');map(true);
  }
  // Store a camera independent of the controller. A still never advances
  // the clock, changes the replay inputs or moves the live chase camera.
  let still=null,previousView=null;
  function photograph(){
    if(state==='photo'){screen('playing');hud();return}
    if(!(state==='playing'||state==='paused'&&pausedFrom==='playing'))return;
    const cam=rig&&inCab()?truckView(rig,true,false,0,true,false):previousView||camera();
    const dx=cam.eye[0]-cam.aim[0],dz=cam.eye[2]-cam.aim[2];
    if(rig&&!drone){
      // Move the lens out of the cab, then frame the storm.
      const subject=[s.x,Math.min(91,rig.air.d*.19),s.z];
      const x=cam.eye[0]-s.x,z=cam.eye[2]-s.z;
      still={angle:Math.atan2(x,z),dist:Math.hypot(x,z),height:cam.eye[1],target:subject,fov:cam.fov};
    }else still={angle:Math.atan2(dx,dz),dist:Math.hypot(dx,dz),height:cam.eye[1],target:cam.aim.slice(),fov:cam.fov,roll:cam.roll};
    $('lens').value=still.fov;
    $('framing').value=clamp(still.target[1],0,175);
    drawText('photoHour',night?'Sunset':'Night');
    drawText('save','Save PNG');
    screen('photo');
  }
  function shotView(){
    return {eye:[still.target[0]+Math.sin(still.angle)*still.dist,still.height,
      still.target[2]+Math.cos(still.angle)*still.dist],aim:still.target,fov:still.fov,roll:still.roll};
  }
  function takeStill(){
    // Capture the game buffer before the browser composites the controls.
    if(state!=='photo')return;
    const filename='Route53-EF'+s.level+'-'+Math.round(s.time*60)+'.png';
    draw(true);
    display.toBlob(blob=>{
      if(!blob){drawText('save','Try again');return}
      const a=document.createElement('a');
      a.download=filename;
      a.href=URL.createObjectURL(blob);a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),10000);
    },'image/png');
    viewDirty=true;
  }
  bind('save',takeStill);
  bind('photoStart',photograph);bind('backToStorm',photograph);
  bind('photoHour',()=>setNight(!night));
  $('lens').oninput=()=>{still.fov=+$('lens').value;viewDirty=true};
  $('framing').oninput=()=>{still.target[1]=+$('framing').value;viewDirty=true};
  // The wipe captures two renderings once. Pointer motion only changes the
  // CSS clip, leaving the game clock, audio events, and both buffers alone.
  let inspection=null;
  const split=$('splitView'), original=$('originalFrame'), handle=$('handle');
  function wipe(percent){
    const at=clamp(percent,0,100);
    split.style.setProperty('--cut',at+'%');
    handle.setAttribute('aria-valuenow',Math.round(at));
    handle.setAttribute('aria-valuetext',Math.round(at)+'% original');
    const margin=Math.min(48,13200/innerWidth);
    $('oldLabel').hidden=at<margin;
    $('newLabel').hidden=at>100-margin;
  }
  function inspect(){
    if(inspection){
      const {from,perf}=inspection;
      $('perf').hidden=perf;
      inspection=null;
      original.width=original.height=1;
      screen(from);
      if(from==='playing')hud();
      return;
    }
    if(!['menu','playing','photo'].includes(state))return;
    const cam=state==='photo'?shotView():state==='playing'&&previousView?previousView:camera();
    inspection={from:state,cam,inside:inCab(),perf:$('perf').hidden};
    wipe(50);
    screen('compare');
    handle.focus({preventScroll:true});
    drawText('compareHour',night?'Sunset':'Night');
  }
  function compare(hour){
    const maxPixels=coarse?1152000:2400000;
    const f=Math.min(Math.max(1,devicePixelRatio||1),Math.sqrt(maxPixels/(innerWidth*innerHeight)));
    const w=Math.max(4,Math.round(innerWidth*f)),h=Math.max(4,Math.round(innerHeight*f));
    const isMenu=inspection.from==='menu';
    const o={w,h,quality:1,flash:lightning(isMenu?(s.time+3)%14:s.time-strike),
      time:s.time,night:hour,rain:chase&&!$('minimal').checked?1.4:.72,
      pulses:$('minimal').checked?quietPulses:pulses,still:true,legacy:true,rig,drone,
      inside:inspection.inside,radar:rig&&cockpit.update(rig,velocity),quiet:$('minimal').checked};
    renderer.render(town,s,inspection.cam,o);
    original.width=w;original.height=h;
    original.getContext('2d',{alpha:false}).drawImage(display,0,0);
    o.legacy=false;
    renderer.render(town,s,inspection.cam,o);
    viewDirty=false;
  }
  split.onpointerdown=e=>{
    if(e.target.closest('button'))return;
    split.setPointerCapture(e.pointerId);
    wipe(100*e.clientX/innerWidth);
    handle.focus({preventScroll:true});
  };
  split.onpointermove=e=>{if(split.hasPointerCapture(e.pointerId))wipe(100*e.clientX/innerWidth)};
  function compareNight(){setNight(!night);drawText('compareHour',night?'Sunset':'Night')}
  bind('inspect',inspect);bind('checkPhoto',inspect);bind('stopCompare',inspect);bind('compareHour',compareNight);
  function release(){
    keys.clear();joystick=orbit=null;press=clickBurst=false;
    driver.reset();flight.reset();
    if(rig){watch=false;syncTruck()}
    $('nub').style.transform='none';
  }
  function stick(e){
    const b=$('stick').getBoundingClientRect(), touch=e.pointerType!=='mouse';
    const center=touch&&b.width&&e.clientY>b.top-60&&e.clientX<b.right+50;
    const x=center?b.left+b.width*.5:e.clientX;
    const y=center?b.top+b.height*.5:e.clientY;
    joystick={id:e.pointerId,x,y,ax:0,az:0,touch};
    if(center)drag(e);
    else if(!touch){joystick.x=innerWidth/2;joystick.y=innerHeight*.6;drag(e)}
  }
  function drag(e){
    if(state==='photo'&&orbit?.id===e.pointerId){
      still.angle-=.005*(e.clientX-orbit.x);
      still.height=clamp(still.height+(e.clientY-orbit.y)*still.dist*.0027,1.24,610);
      orbit.x=e.clientX;orbit.y=e.clientY;viewDirty=true;return;
    }
    if(rig&&orbit?.id===e.pointerId){
      // A tap on a clean FPV feed restores the controls. Ignore contact
      // jitter so a tap doesn't also break the lock on the funnel.
      if(orbit.restore){
        if(Math.hypot(e.clientX-orbit.x,e.clientY-orbit.y)<5)return;
        orbit.restore=false;
      }
      // Mouse turns the camera. A finger drags the scenery beneath it.
      // Use the active pointer, since a touchscreen can also have a mouse.
      const touch=e.pointerType==='touch',sign=touch?-1:1;
      const sensitivity=touch?clamp(2.7/innerHeight,.005,.0085):.005;
      const dx=sign*(e.clientX-orbit.x)*.006,dy=sign*(orbit.y-e.clientY)*sensitivity;
      if(drone)drone.look(dx,dy);
      else{orbit.yaw+=dx;orbit.tilt=limitTilt(orbit.tilt+dy)}
      orbit.x=e.clientX;orbit.y=e.clientY;return;
    }
    if(joystick?.id===e.pointerId){
      const j=joystick, x=e.clientX-j.x,y=e.clientY-j.y;
      const d=Math.hypot(x,y),den=Math.max(d,j.touch?44:65);
      j.ax=d>4?x/den:0;j.az=d>4?y/den:0;
      $('nub').style.transform='translate('+j.ax*35+'px,'+j.az*35+'px)';
    }else if(orbit?.id===e.pointerId){
      yaw-=.006*(e.clientX-orbit.x);
      $('pitch').value=clamp(pitch+(e.clientY-orbit.y)*.25,10,67);
      cameraSettings();orbit.x=e.clientX;orbit.y=e.clientY;
    }
  }
  display.oncontextmenu=e=>e.preventDefault();
  display.onpointerdown=e=>{
    if(state==='photo'){
      display.setPointerCapture(e.pointerId);
      orbit={id:e.pointerId,x:e.clientX,y:e.clientY};return;
    }
    if(state!=='playing'||(rig&&orbit))return;
    display.setPointerCapture(e.pointerId);
    if(rig||e.button===2||joystick)orbit={id:e.pointerId,x:e.clientX,y:e.clientY,yaw:0,tilt:0,
      restore:!!drone&&hide&&e.button===0};
    else stick(e);
  };
  display.onpointermove=e=>{
    if(hide&&state==='playing'&&!coarse&&!e.buttons)revealRestore();
    drag(e);
  };
  display.onlostpointercapture=display.onpointercancel=display.onpointerup=e=>{
    if(joystick?.id===e.pointerId){joystick=null;$('nub').style.transform='none'}
    if(orbit?.id===e.pointerId){
      const restore=orbit.restore&&e.type==='pointerup'&&Math.hypot(e.clientX-orbit.x,e.clientY-orbit.y)<5;
      orbit=null;
      if(restore&&hide)toggleHud();
    }
  };
  display.onwheel=e=>{
    if(state==='photo'){
      e.preventDefault();
      $('lens').value=clamp(still.fov+Math.sign(e.deltaY)*3,18,88);
      $('lens').oninput();return;
    }
    if(state!=='playing')return;
    if(rig)return;
    e.preventDefault();$('zoom').value=clamp(zoom*100+Math.sign(e.deltaY)*8,65,180);cameraSettings();
  };
  const full=async()=>{try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen({navigationUI:'hide'});
  }catch{if(state==='playing')toast('Fullscreen unavailable')}};
  $('full').hidden=!document.fullscreenEnabled;
  function mute(){muted=!muted;stash('mute',muted);sound()}
  function toggleHud(){
    if(state!=='playing')return;
    hide=!hide;
    if(hide&&rig&&coarse)release();
    syncHud();
  }
  function handleKey(e){
    const k=e.code;
    if(!e.repeat&&k==='KeyB'&&!e.ctrlKey&&!e.metaKey){inspect();return}
    if(state==='compare'){
      if(!e.repeat&&(k==='Escape'||k==='KeyP'))inspect();
      if(!e.repeat&&k==='KeyN')compareNight();
      if(k==='ArrowLeft'||k==='ArrowRight'||k==='Home'||k==='End'){
        e.preventDefault();
        const at=+handle.getAttribute('aria-valuenow');
        wipe(k==='Home'?0:k==='End'?100:at+(k==='ArrowLeft'?-3:3));
      }
      if(!e.repeat&&k==='KeyF')full();
      return;
    }
    if(k==='KeyV'&&!e.repeat&&!e.ctrlKey&&!e.metaKey){photograph();return}
    if(state==='photo'){
      if(e.repeat)return;
      if(k==='Escape'||k==='KeyP')photograph();
      if(k==='KeyN')setNight(!night);
      if(k==='KeyF')full();
      return;
    }
    if(k==='Escape'||k==='KeyP'){if(!e.repeat){if(state==='paused')resume();else if(state==='playing')pause()}return}
    if(e.target.tagName==='INPUT'||e.target.tagName==='SELECT')return;
    if(k==='Space'&&e.target.tagName==='BUTTON'&&state!=='playing')return;
    if(state==='playing'&&(k==='Space'||k.startsWith('Arrow')))e.preventDefault();
    if(e.repeat)return;
    keys.add(k);
    if(k==='KeyM')mute();
    if(k==='KeyN')setNight(!night);
    if(k==='KeyF')full();
    if(k==='KeyC')toggleCamera();
    if(k==='KeyH'&&!e.ctrlKey&&!e.metaKey&&!e.altKey)toggleHud();
    if(k==='F3'){e.preventDefault();$('perf').hidden=!$('perf').hidden}
    if(k==='Enter'&&state==='menu'&&e.target.tagName!=='BUTTON')play();
    if(state!=='playing')return;
    if(rig){
      if(k==='KeyG'){toggleDrone();return}
      if(drone){if(k==='KeyQ')toggleTrack();return}
      if(!playback)driver.sample(k==='KeyE'||(k==='Space'&&$('spaceAction').value==='probe'));
      if(k==='KeyQ'){watch=true;syncTruck()}
      if(k==='KeyR'){velocity=!velocity;syncTruck()}
      if(k==='KeyX'){rig.wiping=!rig.wiping;rig.radio(rig.wiping?'Wipers on.':'Wipers parked.',1.3)}
      return;
    }
    if(k==='Space')clickBurst=true;
    if(k==='KeyR'){yaw=0;eye=null;shot++}
    if(mode==='roam'&&/^Digit[0-5]$/.test(k)){s.setLevel(+k.slice(-1));eye=null;toast('EF'+s.level)}
  }
  addEventListener('keydown',handleKey);
  addEventListener('keyup',e=>{
    keys.delete(e.code);
    if(rig&&!drone&&state==='playing'&&!playback)driver.sample();
    if(e.code==='KeyQ'&&rig&&!drone){watch=false;syncTruck()}
  });
  addEventListener('blur',()=>{if(state==='playing')pause();release()});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='playing')pause();launchCursor()});
  addEventListener('resize',()=>viewDirty=true);
  addEventListener('orientationchange',()=>{if(coarse&&rig&&state==='playing')pause()});
  display.addEventListener('webglcontextlost',e=>{e.preventDefault();if(state==='playing')pause();$('cover').hidden=false;drawText('cover','Restoring graphics…')});
  display.addEventListener('webglcontextrestored',()=>location.reload());
  bind('challenge',()=>setMode('challenge'));bind('roam',()=>setMode('roam'));
  bind('chaser',()=>setMode('chaser'));
  for(const id of Object.keys(trips))bind(id,()=>{launchOnPlay=false;trip=id;setMode('chaser')});
  bind('recover',()=>{
    if(state!=='paused'||!rig?.free)return;
    drone=null;previousView=null;rig.recover();resume();
  });
  bind('keepDriving',()=>{
    if(state!=='result'||!rig)return;
    trip='drive';playback=false;record=[];trace.length=0;
    rig.keepDriving();watch=false;syncTruck();screen('playing');hud();
  });
  bind('launchDrone',toggleDrone);bind('landDrone',toggleDrone);bind('droneTrack',toggleTrack);
  bind('cabView',toggleCamera);
  bind('trackCell',()=>{watch=!watch;syncTruck()});
  bind('radarMode',()=>{velocity=!velocity;syncTruck()});
  bind('guide',pause);bind('play',()=>play());bind('pause',pause);bind('resume',resume);
  bind('exit',home);bind('restart',()=>play(playback||state==='result'));
  bind('camera',toggleCamera);bind('restore',toggleHud);bind('full',full);bind('audio',mute);
  $('surge').onpointerdown=e=>{e.currentTarget.setPointerCapture(e.pointerId);press=clickBurst=true};
  $('surge').onpointerup=$('surge').onlostpointercapture=$('surge').onpointercancel=()=>press=false;
  $('surge').onclick=e=>{e.currentTarget.blur();if(!e.detail)clickBurst=true};
  $('zoom').oninput=$('pitch').oninput=cameraSettings;
  $('quality').value=stash('quality')||'auto';$('quality').onchange=qualitySettings;qualitySettings();
  $('minimal').checked=stash('minimal')==='true'||matchMedia('(prefers-reduced-motion: reduce)').matches;
  $('look').value=stash('look')==='original'?'original':'cinema';
  $('blur').checked=stash('blur')!=='false';
  function effects(){
    const enabled=$('look').value==='cinema'&&$('quality').value!=='low';
    $('blur').disabled=!enabled||$('minimal').checked||$('quality').value==='med';
    viewDirty=true;
  }
  $('look').onchange=()=>{stash('look',$('look').value);effects()};
  $('minimal').onchange=()=>{stash('minimal',$('minimal').checked);effects()};
  $('quality').addEventListener('change',effects);
  $('blur').onchange=()=>stash('blur',$('blur').checked);
  effects();
  $('follow').checked=stash('follow')!=='false';
  $('follow').onchange=()=>stash('follow',$('follow').checked);
  function driverSettings(){
    const legacy=$('spaceAction').value==='probe';
    $('drop').querySelector('kbd').textContent=legacy?'Space':'E';
    $('drop').title=legacy?'Deploy a probe (Space or E)':'Deploy a probe (E)';
    $('brakeHelp').querySelector('kbd').textContent=legacy?'Shift':'Space';
    drawText('driveBindings',legacy?'Shift / Space or E':'Space / E');
  }
  for(const id of ['spaceAction','steerAssist']){
    const saved=stash(id);
    if([...$(id).options].some(o=>o.value===saved))$(id).value=saved;
    $(id).onchange=()=>{stash(id,$(id).value);driverSettings()};
  }
  driverSettings();
  if(coarse)drawText('tips','Drag to steer. Use a second finger to orbit. Tap Surge to tear roofs loose and send cars flying. Tap Roadside to change cameras. Keep hitting targets within 4.5 seconds for a combo.');
  else $('tips').textContent+=' Press R to reset the view. In Free roam, 0–5 set storm intensity.';
  const stormTips=$('tips').textContent;
  function autopilot(){
    let best=Infinity,goal=null;
    for(const o of s.objects){
      if(o.destroyed||!o.structural)continue;
      const x=o.x-s.x,z=o.z-s.z,d=Math.hypot(x,z);
      if(d<Math.max(7,s.radius*.58))continue;
      const bias=o.resistance>s.mph*1.15?135:0;
      const weight=d+bias-(x*s.vx+z*s.vz)/d*1.45;
      if(weight<best){best=weight;goal=[x/d,z/d]}
    }
    return goal||[0,0];
  }
  function step(until=Infinity){
    const prev=s.level;
    if(rig){
      // Let the player read the dashboard before spending intercept time.
      // An idle lead-in is not recorded and cannot change a replay.
      // Only the parked truck enters a mission replay. The pilot may
      // scout a different angle without changing the recorded chase.
      const input=playback?record[runTick]:drone?[0,0,true,false,$('steerAssist').value==='on']:driver.read(until);
      if(!playback&&!drone&&!rig.free&&!runTick&&(!input[1]||input[2])&&!input[3])return;
      if(!playback&&!rig.free)record.push(input);
      const recoveries=rig.recoveries;
      rig.tick(...input);
      if(rig.recoveries!==recoveries)release();
      if(drone)flight.step(drone);
      if(!muted&&rig.cue)audio.event({type:rig.cue,x:rig.x,z:rig.z,power:.72});
    }else{
      const k=(a,b)=>Number(keys.has(a)||keys.has(b));
      const dx=k('ArrowRight','KeyD')-k('ArrowLeft','KeyA')+(joystick?.ax||0);
      const dz=k('ArrowDown','KeyS')-k('ArrowUp','KeyW')+(joystick?.az||0);
      let power=press||keys.has('Space')||clickBurst;
      clickBurst=false;
      const a=chase?0:yaw;
      let x=dx*Math.cos(a)+dz*Math.sin(a),z=dz*Math.cos(a)-dx*Math.sin(a);
      if(playback)[x,z,power]=record[runTick];
      else {
        if(chase&&$('follow').checked&&!dx&&!dz){
          [x,z]=autopilot();
          if(x||z)assisted=true;
        }
        if(mode==='challenge')record.push([x,z,power]);
      }
      s.step(1/60,x,z,power);
    }
    runTick++;
    if(!rig&&prev!==s.level)toast('EF'+s.level+'  /  '+s.mph+' MPH',2.4,5);
    for(const e of s.events){
      if(!muted)audio.event(e);
      if(e.type==='power'){
        let at=0;
        for(let p=4;p<16;p+=4)if(pulses[p+3]<pulses[at+3])at=p;
        pulses.set([e.x,7,e.z,1],at);
      }
      if(e.type==='crash'||e.type==='burst'||e.type==='impact'){
        shudder=Math.max(shudder,e.power*(e.type==='burst'?1:.67));
        if(e.type==='crash'){
          renderer.track(e.x,e.z,8,.62,true);
          if(e.label&&/tower|station|53|grain/i.test(e.label))toast(e.label+' down',1.7,3);
        }else if(e.type==='impact'&&e.label)toast('Vehicle strike',1.25,2);
      }
    }
    s.events.length=0;
    for(let p=3;p<16;p+=4)pulses[p]=Math.max(0,pulses[p]-.049);
    shudder*=.89;
    renderer.track(s.x,s.z,s.radius,.34);
    if(!rig?.free&&runTick%18===0){
      if(trace.length>=2048)trace.splice(0,256);
      trace.push([s.x,s.z,s.radius]);
    }
    if(s.time>nextFlash){
      strike=s.time;nextFlash+=10.5+Math.sin(strike*11.31)*4;
      if(!muted)audio.event({type:'thunder',power:.83,x:s.x-72,z:s.z-140});
    }
    if(rig?.result||mode==='challenge'&&runTick>=endTicks)finish();
  }
  function lightning(t){
    if($('minimal').checked||t<0||t>.68)return 0;
    return .86*Math.exp(-t*14)+.77*Math.exp(-Math.abs(t-.18)*24);
  }
  // Locate a roadside view with a clear foreground. Score sightlines against
  // live structures so the camera can use newly opened gaps between blocks.
  function relocate(){
    const r=s.radius;
    const portrait=innerWidth<innerHeight;
    const wanted=(144+3.1*r)*(portrait?1.45:1);
    const vel=Math.hypot(s.vx,s.vz);
    const heading=vel>6?Math.atan2(s.vx,s.vz):0;
    const offset=shot++%2?.84:-.72;
    let best=Infinity;
    for(let i=0;i<28;i++){
      const angle=heading+offset+i*2.39996;
      const range=wanted*(.82+(i%4)*.12);
      let x=s.x+Math.sin(angle)*range,z=s.z+Math.cos(angle)*range;
      const roadsX=[-700,-220,-120,-40,40,140,700], roadsZ=[-876,-520,-253,-172,-86,8,96,145,232,324,409,772];
      let near=1e4,px=x,pz=z;
      for(const v of roadsX)if(Math.abs(v-x)<near&&(Math.abs(v)>=700||v===-40||Math.abs(z)<220)){
        near=Math.abs(v-x);px=v+(v>x?-6:6);
      }
      for(const v of roadsZ)if(Math.abs(v-z)<near&&(Math.abs(v)>400||Math.abs(x)<135)){
        near=Math.abs(v-z);px=x;pz=v+(v>z?-6:6);
      }
      if(near<range*.29){x=px;z=pz}
      const dist=Math.hypot(s.x-x,s.z-z);
      const nx=(s.x-x)/dist,nz=(s.z-z)/dist;
      let score=i*.35+Math.abs(1-dist/wanted)*9+Math.min(5,near*.02);
      for(const o of s.objects){
        if(o.destroyed||!(o.structural||o.kind==='tree'||o.kind==='pole'))continue;
        const dx=o.x-x,dz=o.z-z,along=nx*dx+nz*dz;
        if(along<-o.r||along>dist-r)continue;
        const miss=Math.abs(dx*nz-dz*nx);
        if(miss<o.r+1+along*.024)score+=(along<24?100:12)*(1-along/dist);
        if(score>best)break;
      }
      if(score<best){best=score;eye=[x,2.65,z]}
    }
    camTime=s.time;
  }
  function camera(){
    const portrait=innerWidth/innerHeight<.85;
    if(state==='menu'||(state==='paused'&&pausedFrom==='menu')){
      const pan=$('minimal').checked?0:Math.sin(menuTime*.137);
      // Stay between the two live lanes. The storefront, lights, traffic
      // and vortex are all part of the same scene as the playable county.
      if(portrait)return {eye:[-40+pan*.43,2.32,536],aim:[-40,12,420],fov:72};
      const ratio=clamp(innerWidth/innerHeight,.85,2.55);
      return {eye:[-40+pan*.63,2.18,518+pan*4.5],aim:[-40-15.85*ratio,18,438],fov:61};
    }
    if(drone)return drone.view($('minimal').checked,portrait);
    if(rig)return truckView(rig,outside,watch,orbit?.yaw||0,$('minimal').checked,portrait,orbit?.tilt||0);
    const r=s.radius;
    const shake=$('minimal').checked?0:shudder;
    if(chase){
      const d=eye?Math.hypot(eye[0]-s.x,eye[2]-s.z):0;
      if(!eye||s.time-camTime>7.2||d<Math.max(43,r*1.46)||d>2*(214+r*3.65))relocate();
      const dist=Math.hypot(s.x-eye[0],s.z-eye[2]);
      drawText('roadRange',Math.round(dist)+' m');
      return {eye,aim:[s.x,Math.min(122,dist*(portrait?.168:.215))+shake*Math.cos(s.time*40)*.55,s.z],fov:portrait?72:58};
    }
    const a=pitch*Math.PI/180;
    const len=(71+3.92*r)*zoom*(portrait?1.12:1);
    const y=Math.min(366,len*Math.sin(a)), back=len*Math.cos(a);
    const mx=Math.sin(yaw),mz=Math.cos(yaw);
    // Low passes through the city lift just enough to clear the roofline.
    let lift=0;
    for(let o of s.objects){
      if(!o.structural||o.destroyed||o.height<5)continue;
      const dx=o.x-s.x,dz=o.z-s.z,proj=mx*dx+mz*dz;
      if(proj<r*.88||proj>back+o.r+4)continue;
      const lateral=Math.abs(mz*dx-mx*dz);
      if(lateral>o.r+6)continue;
      const above=(o.height+5)*back/Math.max(6,proj);
      lift=Math.max(lift,(above-y)*clamp((o.r+6-lateral)/7,0,1));
    }
    const wanted=Math.min(382,y+Math.min(lift,len*.47));
    const prev=eye?.[1]??wanted;
    eye=[s.x+mx*back,prev+(wanted-prev)*(wanted>prev?.19:.064),s.z+mz*back];
    return {eye,aim:[s.x+shake*.32*Math.sin(s.time*37),Math.min(85,eye[1]*.25)+shake*.37*Math.sin(s.time*41),s.z],fov:portrait?65:56};
  }
  function map(large=false){
    const canvas=large?$('path'):$('radar');
    const g=canvas.getContext('2d'),W=canvas.width,H=canvas.height;
    let cx=s.x,cz=s.z,range=Math.max(700,s.radius*7);
    if(large){
      let xmin=s.x,xmax=s.x,zmin=s.z,zmax=s.z;
      for(const [x,z] of trace){xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);zmin=Math.min(zmin,z);zmax=Math.max(zmax,z)}
      if(rig)for(const [x,z] of rig.track){
        xmin=Math.min(xmin,x);zmin=Math.min(zmin,z);xmax=Math.max(xmax,x);zmax=Math.max(zmax,z);
      }
      cx=(xmin+xmax)/2;cz=(zmin+zmax)/2;
      range=rig?Math.max((zmax-zmin+154)*W/H,xmax-xmin+255,470):Math.max((zmax-zmin+230)*W/H,xmax-xmin+280,1060);
    }
    const k=W/range;
    const X=x=>(x-cx)*k+W*.5,Y=z=>(z-cz)*k+H*.5;
    g.fillStyle='#0d1b22';g.fillRect(0,0,W,H);
    g.fillStyle='#172e34';g.fillRect(X(-1100),Y(-1100),2200*k,2200*k);
    g.fillStyle='#375155';
    for(const p of town.scenery){
      if(p[4]<110&&p[6]<110)continue;
      g.fillRect(X(p[1]-p[4]/2),Y(p[3]-p[6]/2),k*p[4],k*p[6]);
    }
    g.fillStyle='#e29b5f6e';
    for(const [x,z,r] of trace){
      g.beginPath();g.arc(X(x),Y(z),Math.max(2,k*r*.94),0,TAU);g.fill();
    }
    for(const o of s.objects){
      if(!o.structural)continue;
      const r=Math.max(2.4,o.r*k*.82);
      g.fillStyle=o.destroyed?'#724940':o.damage?'#d18052':'#acc1b4';
      g.fillRect(X(o.x)-r,Y(o.z)-r,2*r,2*r);
    }
    if(!large){
      g.strokeStyle='#b4e7de40';g.lineWidth=1.5;
      for(let v of [51,97,145]){g.beginPath();g.arc(W/2,H/2,v,0,TAU);g.stroke()}
      g.fillStyle='#ffbf4533';g.strokeStyle='#ffbf45';g.lineWidth=2;
      g.beginPath();g.arc(W/2,H/2,Math.max(10,s.reach*k),0,TAU);g.fill();g.stroke();
      g.save();g.translate(W/2,H/2);g.rotate(-yaw);
      g.fillStyle='#ffe0a0';g.beginPath();g.moveTo(0,-14);g.lineTo(9,9);g.lineTo(0,5);g.lineTo(-9,9);g.fill();g.restore();
      g.font='bold 21px monospace';g.fillStyle='#fff';g.fillText('N',12,26);
    }else{
      g.beginPath();trace.forEach(([x,z])=>g.lineTo(X(x),Y(z)));
      g.strokeStyle='#ffc860';g.lineWidth=2;g.stroke();
      g.font='bold 21px monospace';g.fillStyle='#fff';g.textAlign='center';g.shadowColor='black';g.shadowBlur=5;
      for(const p of town.landmarks)if(X(p.x)>65&&X(p.x)<W-65&&(!rig||Y(p.z)>36&&Y(p.z)<H-44))g.fillText(p.label,X(p.x),Y(p.z)-11);
      g.shadowBlur=0;
      if(rig){
        g.strokeStyle='#6af4db';g.lineWidth=5;g.beginPath();rig.track.forEach(([x,z])=>g.lineTo(X(x),Y(z)));g.stroke();
        const probes=rig.tour&&rig.first&&!rig.probes.includes(rig.first)?[rig.first,...rig.probes]:rig.probes;
        for(const p of probes){
          g.beginPath();g.arc(X(p.x),Y(p.z),8,0,TAU);g.fillStyle=p.sample>=120?'#afffde':'#ffc366';g.fill();
          g.strokeStyle='#10242a';g.lineWidth=3;g.stroke();
        }
        g.fillStyle='#0b1724de';g.fillRect(0,H-38,W,38);g.textAlign='left';
        g.fillStyle='#6af4db';g.fillText('━ TRUCK',20,H-13);g.fillStyle='#ffc366';g.fillText('━ STORM',175,H-13);
        g.fillStyle='#f5fffd';g.fillText('● PROBE',330,H-13);
      }
    }
  }
  function syncTruck(){
    // Releasing Track mid-drag can bring the camera back into the cab.
    if(orbit?.tilt)orbit.tilt=limitTilt(orbit.tilt);
    document.body.classList.toggle('external',outside||watch);
    $('cabView').querySelector('span').textContent=outside?'Cab':'Exterior';
    $('trackCell').setAttribute('aria-pressed',watch);
    $('radarMode').setAttribute('aria-pressed',velocity);
    $('radarMode').querySelector('span').textContent=velocity?'VEL':'REF';
    $('drop').hidden=playback;
    $('touchDrive').hidden=!coarse||playback;
    $('brakeHelp').hidden=$('driveHelp').hidden=playback;
  }
  const leg={probe:1,relay:2,strong:3,home:4};
  function chaseHud(){
    const {free,tour,stage,pending,ready,waypoint:goal}=rig;
    const p=rig.winner||rig.strongest;
    const distance=goal?Math.hypot(goal.x-rig.x,goal.z-rig.z):Infinity;
    const name=goal?goal.name+' · '+Math.round(distance)+' m':'';
    const eta=goal?.t?Math.max(0,Math.ceil(goal.t-s.time)):0;
    const signal=p?'P0'+p.id+'   '+p.wind+' mph  ·  Peak '+rig.peak:'';
    const escape=rig.clearance?'Get clear · '+rig.clearance+' m':'Truck clear';
    const unit=playback?'REPLAY':free?'FREE':tour?'TOUR '+leg[stage]+'/4':'UNIT 53';
    drawText('countdown',tripClock());
    drawText('unit',unit+'  /  EF'+s.level);
    let target=name,info='',progress=1-Math.min(1,distance/395),linked=false;
    if(free){
      // No compulsory objective or marker across the windshield.
      target='Funnel · '+Math.round(rig.air.d)+' m';
      info=(rig.odometer/1000).toFixed(1)+' km  /  '+(rig.drops?'Peak '+rig.peak+' mph':'Free drive');
      progress=Math.min(1,rig.air.wind/200);
      linked=rig.air.wind<85;
    }else if(stage==='relay'){
      target=rig.atStation?(rig.upload?'Uploading · '+Math.floor(rig.upload/1.8)+'%':'Stop at relay'):name;
      info=rig.upload?'Stay parked':rig.atStation?(coarse?'Hold (P) for 3 s':'Hold handbrake for 3 s'):'Stop here for 3 s';
      if(rig.atStation){linked=true;progress=rig.upload/180}
    }else if(stage==='home'){
      info=rig.clearance?escape:'Return with both samples';
    }else if(tour&&pending){
      info=p?.sample?'Receiving · '+Math.floor(100*p.sample/120)+'%':
        stage==='probe'?'Head to the relay':'Head back to base';
      linked=true;progress=(p?.sample||0)/120;
    }else if(tour){
      target=ready?'Drop probe now':name||'Find the storm track';
      info=rig.threshold+'+ mph · 2 s'+(eta?'  /  ETA '+eta+' s':'');
    }else if(!goal){
      linked=true;progress=(p?.sample||0)/120;
      target=rig.data?escape:progress?'Receiving · '+Math.round(progress*100)+'%':pending?escape:'Awaiting signal';
      info=signal||'Drop in the storm path';
    }else{
      if(ready)target='Drop probe now';
      info=ready?'Release at the diamond':(rig.offroad?'Off road':'Crossing in '+eta+' s')+
        '  /  '+rig.remaining+(rig.remaining===1?' probe':' probes');
    }
    drawText('target',target);drawText('directive',info);
    $('uplink').style.transform='scaleX('+progress+')';
    $('dispatch').classList.toggle('link',linked);
    $('dispatch').classList.toggle('urgent',ready||rig.air.wind>85);
    if(coarse){
      drawText('speedRead',rig.speedMph+(rig.speed<-.15?' REV':' MPH'));
      drawText('truckRead','Truck '+Math.ceil(rig.health)+'%');
      drawText('windRead','Wind '+Math.round(rig.air.wind));
      drawText('brakeLabel',rig.speed<-.15?'Rev':'Brake');
    }
    const message=!playback&&(!runTick||free&&s.time<4&&rig.odometer<.5&&!rig.drops)?(coarse?'Hold Gas or tap Cruise.':'Hold W or ↑ to drive.'):
      ready&&!playback?(coarse?'Tap Probe or slide up from Gas.':'Press '+$('drop').querySelector('kbd').textContent+' to deploy a probe.'):
      s.time<rig.callTime?rig.call:rig.air.wind>=83?'Destructive winds. Leave the core!':
      Math.max(Math.abs(rig.x),Math.abs(rig.z))>1080?'County line. Turn back.':
      stage==='relay'&&!rig.atStation&&distance<105?'Brake now. Stop inside the relay zone.':
      Math.abs(rig.cross)>36?'Crosswind '+(rig.cross<0?'← ':'→ ')+Math.round(Math.abs(rig.cross))+' mph':
      !tour&&pending&&!rig.data?(coarse?'Tap Track to watch the crossing.':'Hold Q to watch the crossing.'):'';
    $('transmission').hidden=!message;drawText('message',message);
    const drop=$('drop');
    drop.disabled=!rig.canDrop;
    drop.classList.toggle('now',ready);
    drop.querySelector('span').textContent=ready?'Drop now':rig.station?'Logged':rig.remaining?'Probe ×'+rig.remaining:rig.canDrop?'Redeploy':'Empty';
    if(!coarse){
      const looking=!!(orbit?.yaw||orbit?.tilt);
      $('driveKeys').hidden=looking;
      $('radarMode').hidden=inCab()&&looking;
    }
    const marker=$('waypoint');
    marker.hidden=!goal||free&&!ready||watch||!!(orbit?.yaw||orbit?.tilt);
    if(!marker.hidden){
      const a=Math.atan2(goal.x-rig.x,rig.z-goal.z)-rig.heading;
      const d=Math.atan2(Math.sin(a),Math.cos(a));
      const tan=Math.tan((inCab()?(innerWidth/innerHeight<.85?82:68):innerWidth/innerHeight<.85?78:59)*Math.PI/360);
      const offset=Math.tan(clamp(d,-1.52,1.52))*.5*innerHeight/innerWidth/tan;
      marker.style.left=(rig.atStation?50:clamp(50+offset*100,12,88))+'%';
      marker.style.top=(inCab()?47:46)+'%';
      marker.classList.toggle('ready',ready);
      marker.querySelector('b').textContent=ready?'DROP':rig.atStation?(stage==='relay'?'STOP':'BASE'):
        (Math.abs(d)>2.45?'U-TURN ':Math.abs(offset)>.4?(d<0?'← LEFT ':'RIGHT → '):'')+Math.round(distance)+' m';
    }
  }
  function hud(){
    if(drone){flight.draw(drone,rig,tripClock(),s.time-launched);return}
    if(rig){chaseHud();return}
    drawText('velocity',Math.round(s.mph*(1+.67*Math.sin(s.burst*Math.PI))));
    drawText('ef','EF'+s.level);
    drawText('score',innerWidth<=850||innerHeight<=540?shortMoney(s.score):money(s.score));
    drawText('combo',s.combo>1?'×'+s.combo:'');
    $('growth').style.transform='scaleX('+s.progress+')';
    const free=mode==='roam',left=Math.max(0,Math.ceil((endTicks-runTick)/60));
    drawText('timer',free?'∞':fmtTime(left));
    drawText('task',playback?'Replay':free?'Free roam':assisted?'Assisted':s.level===5?'EF5  ·  Maximize damage':'Reach EF5');
    $('mission').style.transform='scaleX('+(free?1:left/180)+')';
    if(s.time>=lastToast)$('alert').style.opacity=0;
    const surge=$('surge');
    surge.style.setProperty('--charge',(100*s.charge)+'%');
    surge.classList.toggle('waiting',s.charge<1);
    surge.querySelector('span').textContent=s.burst?'Surge!':s.charge<1?Math.ceil((1-s.charge)*11.5)+'s':'Surge';
    surge.hidden=playback;
    if(s.time>=nextMap){
      nextMap=s.time+.1;
      map();
      let name='Prairie',d0=335;
      for(const p of town.landmarks){
        const d=Math.hypot(s.x-p.x,s.z-p.z);
        if(d<d0){name=p.label;d0=d}
      }
      drawText('place',name);
      let hint='';
      if(Math.max(Math.abs(s.x),Math.abs(s.z))>1060)hint='<b>County line</b> · Turn back toward town';
      else if(playback)hint='Replay · Switch cameras to follow your path';
      else if(s.time<11)hint=coarse?'Drag to steer · Tap <b>Surge</b> near the barn':'<b>WASD</b> Steer　 <b>Right drag</b> Orbit　 <b>Wheel</b> Zoom';
      else if(s.time<18)hint=coarse?'Try <b>Roadside</b> for a roadside view':'<b>Space</b> Surge　 <b>C</b> Roadside　 <b>V</b> Photo mode';
      $('hint').hidden=!hint;
      if($('hint').innerHTML!==hint)$('hint').innerHTML=hint;
    }
  }
  function draw(save=false){
    if(state==='compare'){compare(+night);return}
    const inMenu=state==='menu'||state==='paused'&&pausedFrom==='menu';
    const time=inMenu?menuTime:s.time;
    const factor=save?Math.min(3,2400/Math.max(innerWidth,innerHeight),Math.sqrt(3456000/(innerWidth*innerHeight))):Math.min(quality===1?1.5:1,devicePixelRatio||1,Math.sqrt((quality===1?2700000:quality<.1?950000:1720000)/(innerWidth*innerHeight)))*scale;
    const w=Math.max(4,Math.round(innerWidth*factor)),h=Math.max(4,Math.round(innerHeight*factor));
    const cam=state==='photo'?shotView():camera();
    if(state==='playing')previousView=cam;
    flash=lightning(inMenu?(time+3)%14:s.time-strike);
    const count=renderer.render(town,s,cam,{w,h,time,quality:save?1:quality,legacy:$('look').value==='original',
      still:save||state==='photo'||state==='paused'||state==='result',chase,blur:$('blur').checked&&!$('minimal').checked,
      rig,drone,inside:inCab(),radar:rig&&cockpit.update(rig,velocity),quiet:$('minimal').checked,
      flash,night:exposure,rain:rig?1.05:chase&&!$('minimal').checked?1.4:.72,pulses:$('minimal').checked?quietPulses:pulses});
    if(rig&&!drone&&state!=='photo')cockpit.draw(rig,inCab(),velocity,hide);
    if(!$('perf').hidden)drawText('perf',Math.round(1/average)+' FPS  '+w+'×'+h+'  '+count+' instances  •  '+s.pool.filter(p=>p.alive).length+' / '+s.pool.length+' debris · '+(quality<.1?'Basic':$('look').value==='original'?'Original':quality>.57?'Cinematic + TAA':'Cinematic'));
    viewDirty=false;
  }
  const quietPulses=new Float32Array(16);
  function tick(t){
    const delta=Math.max(0,t-lastFrame);lastFrame=t;
    if(document.hidden)return;
    if(exposure!==+night){
      exposure+=clamp(+night-exposure,-delta*1.55,delta*1.55);
      viewDirty=true;
    }
    if(state==='playing'){
      if(delta>.001){
        average+=.06*(Math.min(delta,.25)-average);
        if($('quality').value==='auto'&&t-frameTime>1.5){
          // Shed temporal buffers and long reflection traces first. Do not
          // change the simulation clock to cope with a fill-rate limit.
          if(average>.029){
            scale=Math.max(.5,scale-(average>.054?.16:.085));
            quality=scale<.61?0:scale<.8||average>.041?.47:.81;
          }else if(average<.0185&&(scale<1||quality<.57)){
            scale=Math.min(1,scale+.052);quality=scale>.86?.85:.48;
          }
          frameTime=t;
        }
      }
      acc+=Math.min(delta,.16);
      while(acc>=1/60&&state==='playing'){acc-=1/60;step(t-acc)}
      if(state==='playing'){
        hud();
        if(!muted)audio.update(s,Math.min(.12,delta),rig?inCab():chase,
          rig?{x:Math.cos(drone?.yaw??rig.heading),z:Math.sin(drone?.yaw??rig.heading)}:chase?{x:1,z:0}:{x:Math.cos(yaw),z:-Math.sin(yaw)},rig,drone);
      }
      draw();
    }else if(state==='menu'){
      // The menu also draws the live storm. Limit its cost on slow GPUs
      // without interpreting the deliberate 32 fps menu cap as a slowdown.
      if($('quality').value==='auto'){
        slowFrames=delta>.046?slowFrames+1:Math.max(0,slowFrames-1);
        if(slowFrames>=8&&scale>.64){
          slowFrames=0;scale=Math.max(.64,scale-.13);quality=.5;
        }
      }
      menuTime+=Math.min(delta,.12);s.time=menuTime;
      if(viewDirty||t-timer>=1/32){
        for(const o of s.objects)if(o.traffic){
          const {min,max,vx,vz}=o.traffic,span=max-min;
          const wrap=v=>min+((v-min)%span+span)%span;
          if(vx)o.x=wrap(o.x0+menuTime*vx);
          if(vz)o.z=wrap(o.z0+menuTime*vz);
        }
        draw();timer=t;
      }
    }else if(viewDirty)draw();
  }
  function frame(ms){
    try{tick(ms*.001);requestAnimationFrame(frame)}
    catch(e){audio.mute();fatal(e)}
  }
  home();
  /*TEST_HOOK*/
  requestAnimationFrame(frame);


}
function fatal(error){
  console.error(error);
  document.getElementById('cover').hidden=false;
  document.getElementById('cover').textContent='Storm system offline\n'+error.message;
}
try{townfall()}catch(error){document.getElementById('cover').hidden=false;document.getElementById('cover').textContent='Could not start Townfall\n'+error.message;console.error(error)}

