// Run after node build.mjs. Dispatch real browser input and advance only
// the fixed-step simulation so two fingers can be held for exact durations.
'use strict';
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {chromium}=require('playwright');
const hook=()=>{
  muted=true;
  window.advance=n=>{
    if(n===-1&&state==='paused'&&pausedFrom==='playing')resume();
    for(let i=0;i<n&&state==='playing';i++)step();
    if(state==='playing')hud();
    // Measure the camera itself, so a moving drone behind a cab view fails.
    const {eye:[x,y,z],aim}=camera(),yaw=Math.atan2(aim[0]-x,z-aim[2]);
    const pitch=Math.atan2(aim[1]-y,Math.hypot(aim[0]-x,z-aim[2]));
    return {state,runTick,trip,x,y,z,yaw,pitch,tracking:drone?.tracking,
      aligned:Math.cos(yaw-Math.atan2(s.x-x,z-s.z))>.99,
      flying:!!drone&&!$('droneUI').hidden&&$('fieldUI').hidden&&!inCab(),
      driving:!drone&&$('droneUI').hidden&&!$('fieldUI').hidden&&inCab(),
      pedal:rig.pedal,brake:rig.brake,probes:rig.probes.length};
  };
};
const distance=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);
const forwardTravel=(a,b)=>(b.x-a.x)*Math.sin(a.yaw)-(b.z-a.z)*Math.cos(a.yaw);
async function run(browser,test,options,hash=''){
  const page=await browser.newPage(options);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  if(hash)await page.goto('about:blank'+hash);
  const html=readFileSync(join(__dirname,'../dist/index.html'),'utf8');
  await page.setContent(html.replace('/*TEST_HOOK*/',()=> '('+hook.toString()+')();return;'));
  const advance=(n=0)=>page.evaluate(n=>window.advance(n),n);
  await test(page,advance);
  assert.deepEqual(errors,[]);
  await page.close();
}
async function mobile(page,advance){
  const control=await page.context().newCDPSession(page);
  const tap=id=>page.locator('#'+id).tap();
  const layouts=async ids=>{
    for(const [width,height] of [[320,568],[360,740],[390,844],[430,932],[568,320],[640,360],
      [667,375],[740,380],[812,375],[844,390],[915,412],[568,470],[600,500],[601,500],
      [740,700],[811,810],[1024,768],[768,1024],[390,844]]){
      await page.setViewportSize({width,height});
      await advance(-1); // orientation changes pause live games
      const problems=await page.evaluate(ids=>{
        // Measure the radar in its new position, never halfway through a resize.
        for(const t of document.getAnimations())if(t instanceof CSSTransition)t.finish();
        const problems=[],rects=[];
        for(const id of [...ids,'pause','clock','audio','full']){
          const b=document.getElementById(id),r=b.getBoundingClientRect();
          if(id==='full'&&!r.width)continue;
          if(r.width<44||r.height<44||r.left<0||r.top<0||r.right>innerWidth+.1||r.bottom>innerHeight+.1)
            problems.push(id+' bounds '+JSON.stringify(r));
          if(!b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))problems.push(id+' obscured');
          for(const [name,q] of rects)if(r.left<q.right&&r.right>q.left&&r.top<q.bottom&&r.bottom>q.top)problems.push(id+' overlaps '+name);
          rects.push([id,r]);
        }
        return problems;
      },ids);
      assert.deepEqual(problems,[],width+'×'+height+' '+problems);
    }
  };
  await tap('chaser');
  for(const trip of ['quick','tour','drive']){
    await tap(trip);await tap('play');
    const cab=await advance();
    assert.ok(cab.trip===trip&&cab.driving,trip+' starts in the cab');
    if(trip==='drive')await layouts(['turnLeft','turnRight','gasPedal','brakePedal','park',
      'cruise','drop','cabView','trackCell','radarMode','launchDrone']);
    await tap('launchDrone');
    const start=await advance(60);
    assert.ok(start.flying&&start.tracking&&start.aligned,trip+' launches tracking the storm');
    assert.ok(start.brake&&!start.pedal&&start.runTick===60,trip+' parks the truck and runs the clock');
    if(trip==='drive')break;
    await tap('landDrone');
    assert.ok((await advance()).driving,trip+' returns to the cab');
    await page.keyboard.press('g');
    const relaunched=await advance(30);
    assert.ok(relaunched.flying&&relaunched.runTick===start.runTick+30,trip+' relaunch keeps mission time');
    await page.keyboard.press('g');
    const landed=await advance(1);
    assert.ok(landed.driving&&!landed.brake,trip+' keyboard landing releases the brake');
    await tap('pause');await tap('exit');
  }
  await layouts(['flightStick','liftUp','liftDown','droneTrack','landDrone']);
  console.log('PASS  All Chaser trips and touch layouts in the truck and in flight');

  const center=async id=>{
    const {x,y,width,height}=await page.locator('#'+id).boundingBox();
    return {x:x+width/2,y:y+height/2};
  };
  const touch=async(type,...points)=>{
    await control.send('Input.dispatchTouchEvent',{type,touchPoints:points.map((p,i)=>({...p,id:i+1}))});
    // Chromium may batch both movement and cancellation. Give it a frame
    // to deliver the events before running several seconds of physics.
    if(type==='touchMove'||type==='touchCancel')
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())));
  };
  const stick=await center('flightStick'),forward={...stick,y:stick.y-50},up=await center('liftUp');
  const start=await advance(120); // let the automatic takeoff finish
  assert.ok(start.y>8,'The FPV camera rises above the truck');
  await touch('touchStart',stick);await touch('touchStart',stick,up);
  await touch('touchMove',forward,up);
  const high=await advance(60);
  assert.ok(forwardTravel(start,high)>5&&high.y>start.y+3&&high.aligned,'Fly forward and climb together');
  await touch('touchCancel');
  const hover=await advance(120),still=await advance(60);
  assert.ok(distance(hover,still)<1&&Math.abs(still.y-hover.y)<1,'Cancel releases both thumbs');
  await touch('touchStart',await center('liftDown'));
  assert.ok((await advance(45)).y<still.y-3,'Descend');
  await touch('touchEnd');
  const look={x:195,y:400},before=await advance(60);
  await touch('touchStart',stick);await touch('touchStart',stick,look);
  await touch('touchMove',forward,{x:265,y:470});
  const manual=await advance(30);
  assert.ok(!manual.tracking&&manual.yaw<before.yaw&&manual.pitch>before.pitch&&distance(before,manual)>2,
    'Drag the scenery right and down while flying');
  await touch('touchEnd');
  await tap('droneTrack');
  const tracked=await advance(90);
  assert.ok(tracked.tracking&&tracked.aligned,'Tap to reacquire the storm');
  console.log('PASS  Simultaneous stick, altitude and look controls, cancellation and storm tracking');

  await page.keyboard.press('h');
  assert.ok(!await page.locator('#flightStick').isVisible());
  await touch('touchStart',look);await touch('touchCancel');
  assert.ok(await page.locator('#restore').isVisible(),'Cancellation is not a tap');
  await page.touchscreen.tap(look.x,look.y);
  assert.ok(await page.locator('#flightStick').isVisible()&&(await advance()).tracking,
    'Tap the clean feed to restore touch controls without losing the storm');
  await page.keyboard.press('h');await tap('restore');
  assert.ok(await page.locator('#landDrone').isVisible(),'Show HUD returns the truck button');

  await touch('touchStart',stick);await touch('touchMove',forward);
  // Keep the pointer down through pause and resume. A release here would
  // hide a stuck stick if the game's pause handler failed to clear input.
  await page.keyboard.press('Escape');
  assert.equal((await advance()).state,'paused');
  await page.keyboard.press('Escape');
  const resumed=await advance(90);
  assert.ok(resumed.flying&&distance(resumed,await advance(60))<1,'Resume without a stuck stick');
  await touch('touchEnd');
  await tap('landDrone');
  assert.ok((await advance()).driving);
  await touch('touchStart',await center('gasPedal'));
  assert.equal((await advance(30)).pedal,1,'Truck controls work again');
  await touch('touchEnd');
  console.log('PASS  Pause and resume with a held thumb, return to driving');
}
async function desktop(page,advance){
  const key=k=>page.keyboard.press(k);
  await page.locator('#play').click();
  const linked=await advance(60);
  assert.ok(linked.trip==='drive'&&linked.flying&&linked.tracking,'#fpv starts in Free Drive flight');
  const panel=page.locator('#hiddenHud'),flight=page.locator('#landDrone');
  await key('Control+h');
  assert.ok(await flight.isVisible(),'Browser shortcuts do not hide the HUD');
  await key('h');
  assert.ok(!await flight.isVisible()&&await panel.isVisible()&&await panel.evaluate(e=>getComputedStyle(e).opacity==='1'),
    'Show HUD is immediately visible without hunting for it');
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('#hiddenHud')).opacity==='0',null,{timeout:6500});
  assert.equal(await panel.evaluate(e=>getComputedStyle(e).pointerEvents),'none');
  await page.mouse.move(135,260);
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('#hiddenHud')).opacity==='1');
  await page.locator('#restore').click();
  assert.ok(await flight.isVisible(),'Moving the mouse reveals the working restore button');
  await key('h');
  await page.mouse.move(135,260);await page.mouse.down();await page.mouse.move(280,320);await page.mouse.up();
  assert.ok(!await flight.isVisible()&&!(await advance()).tracking,'A drag still aims in clean view');
  await page.mouse.click(280,320);
  assert.ok(await flight.isVisible(),'Click to restore');
  await key('h');await key('Escape');await key('Escape');
  assert.ok(await flight.isVisible(),'Resuming restores controls');
  await key('h');await key('g');
  assert.ok(await page.locator('#launchDrone').isVisible(),'Landing restores the truck controls');
  await key('h');await key('g');
  assert.ok(await flight.isVisible(),'Launch restores the drone controls');
  console.log('PASS  FPV HUD recovery by mouse, touch, pause and vehicle change');
  await page.locator('#landDrone').click();
  assert.ok((await advance()).driving&&await page.locator('#launchDrone').isVisible());
  await key('g');await key('q');
  const free=await advance(180);
  assert.ok(free.flying&&!free.tracking);
  await page.mouse.move(195,400);await page.mouse.down();await page.mouse.move(265,330);await page.mouse.up();
  const aimed=await advance();
  assert.ok(aimed.yaw>free.yaw&&aimed.pitch>free.pitch,'Mouse right and up aims right and up');
  await page.keyboard.down('w');await page.keyboard.down('Space');
  const raised=await advance(60);
  assert.ok(forwardTravel(aimed,raised)>5&&raised.y>aimed.y+3,'Fly and climb on the keyboard');
  await page.keyboard.up('Space');
  const level=await advance(60); // allow the climb to brake
  await page.keyboard.down('Shift');
  assert.ok((await advance(60)).y<level.y-3,'Shift descends');
  await key('g');
  const truck=await advance(10);
  assert.ok(truck.driving&&!truck.pedal&&!truck.brake&&!truck.probes,'Held flight keys do not drive or deploy');
  await page.keyboard.up('w');await page.keyboard.up('Shift');
  await key('g');
  const again=await advance(1);
  assert.ok(again.flying&&again.tracking&&again.runTick===truck.runTick+1,'Fresh launch in the same Free Drive');
  console.log('PASS  #fpv, keyboard controls, mouse aim and release of held flight keys on return');
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
    args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    await run(browser,mobile,{hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
    await run(browser,desktop,{viewport:{width:1280,height:720}},'#fpv');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
