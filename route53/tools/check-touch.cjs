// Run after node build.mjs. Use real Chromium touch contacts and advance
// only the game clock by hand so each gesture has a repeatable duration.
'use strict';
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {chromium}=require('playwright');
const hook=()=>{
  muted=true;setMode('chaser');
  // Measure the actual view direction, including the truck / tracking
  // camera transform, without inspecting the sign of the input variable.
  window.bearing=()=>{
    const {eye,aim}=camera();
    return Math.atan2(aim[0]-eye[0],eye[2]-aim[2]);
  };
  window.elevation=()=>{
    const {eye,aim}=camera();
    return Math.atan2(aim[1]-eye[1],Math.hypot(aim[0]-eye[0],aim[2]-eye[2]));
  };
  window.viewEye=()=>camera().eye;
  window.advance=n=>{
    if(state==='paused'&&pausedFrom==='playing'&&n===-1)resume();
    for(let i=0;i<n&&state==='playing';i++)step();
    if(state==='playing')hud();
    return {state,runTick,speed:rig?.speed,steer:rig?.steer,pedal:rig?.pedal,brake:rig?.brake,
      probes:rig?.probes.length,result:rig?.result,peak:rig?.peak,health:rig?.health,watch,velocity,outside};
  };
};
async function test(browser){
  const page=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const control=await page.context().newCDPSession(page);
  const html=readFileSync(join(__dirname,'../dist/index.html'),'utf8');
  await page.setContent(html.replace('/*TEST_HOOK*/',()=> '('+hook.toString()+')();return;'));
  const advance=(n=1)=>page.evaluate(n=>window.advance(n),n);
  const tap=id=>page.locator('#'+id).tap();
  await tap('quick');await tap('play');
  assert.equal((await advance(100)).runTick,0);
  const ids=['turnLeft','turnRight','gasPedal','brakePedal','park','cruise','drop','cabView','trackCell','radarMode','pause'];
  for(const [width,height] of [[320,568],[360,740],[390,844],[430,932],[568,320],[640,360],
    [667,375],[740,380],[812,375],[844,390],[915,412],[1024,768],[768,1024],[390,844]]){
    await page.setViewportSize({width,height});
    await advance(-1);
    const problems=await page.evaluate(ids=>{
      const problems=[],rects=[];
      for(const id of ids){
        const b=document.getElementById(id),r=b.getBoundingClientRect();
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
  console.log('PASS  Tap targets in portrait, landscape and tablet layouts');
  const positions={};
  for(const id of ids){
    const {x,y,width,height}=await page.locator('#'+id).boundingBox();
    positions[id]={x:x+width/2,y:y+height/2};
  }
  const touch=(type,...ids)=>control.send('Input.dispatchTouchEvent',{type,
    touchPoints:ids.map((id,index)=>({...positions[id],id:index+1}))});
  const down=(...ids)=>touch('touchStart',...ids);
  const move=async(...ids)=>{
    await touch('touchMove',...ids);
    // Chromium can batch pointer moves until the next rendered frame.
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())));
  };
  const up=()=>touch('touchEnd');
  const upSecond=id=>control.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[{...positions[id],id:2}]});
  // Use both input devices on the same touch-capable page.
  const bearing=()=>page.evaluate(()=>window.bearing());
  const elevation=()=>page.evaluate(()=>window.elevation());
  const eye=()=>page.evaluate(()=>window.viewEye());
  Object.assign(positions,{center:{x:195,y:400},east:{x:275,y:400},west:{x:115,y:400},
    above:{x:195,y:320},below:{x:195,y:480},diagonal:{x:275,y:480}});
  for(const view of ['cab','exterior','track']){
    if(view==='exterior')await tap('cabView');
    if(view==='track')await tap('trackCell');
    const start=await bearing(),level=await elevation(),origin=await eye();
    await down('center');await move('below');
    assert.ok(await elevation()>level+.2,view+' swipe down reveals sky');
    assert.equal(await bearing(),start,view+' straight swipe preserves heading');
    await move('above');
    assert.ok(await elevation()<level-.2,view+' swipe up reveals ground');
    await move('east');
    assert.ok(await bearing()<start,view+' right swipe pulls the scenery right');
    await move('west');
    assert.ok(await bearing()>start,view+' left swipe pulls the scenery left');
    await touch('touchCancel');
    assert.equal(await bearing(),start,view+' touch cancellation restores the view');
    assert.equal(await elevation(),level,view+' touch cancellation restores elevation');
    await page.mouse.move(195,400);await page.mouse.down();
    await page.mouse.move(195,320);
    assert.ok(await elevation()>level+.2,view+' mouse up looks up');
    assert.equal(await bearing(),start,view+' vertical mouse drag preserves heading');
    await page.mouse.move(195,480);
    assert.ok(await elevation()<level-.2,view+' mouse down looks down');
    await page.mouse.move(275,320);
    assert.ok(await bearing()>start&&await elevation()>level,view+' diagonal mouse drag');
    if(view==='cab')assert.deepEqual(await eye(),origin,'Free look keeps the driver seated');
    await page.mouse.move(275,400);
    assert.ok(await bearing()>start,view+' mouse right looks right');
    await page.mouse.move(115,400);
    assert.ok(await bearing()<start,view+' mouse left looks left');
    await page.mouse.up();
    assert.equal(await bearing(),start,view+' mouse release restores the view');
    assert.equal(await elevation(),level,view+' mouse release restores elevation');
  }
  await tap('cabView');
  const seated=await eye(),forward=await elevation();
  await page.mouse.move(195,400);await page.mouse.down();
  await page.mouse.move(195,690);
  const lowest=await elevation();
  await page.mouse.move(195,790);
  assert.equal(await elevation(),lowest,'Cab stops at the dashboard');
  await page.mouse.move(195,780);
  assert.ok(await elevation()>lowest,'Looking back up responds immediately at the limit');
  await page.keyboard.down('q');await page.mouse.move(195,820);
  assert.ok(await elevation()<lowest,'Track can look down farther than the cab');
  await page.keyboard.up('q');
  assert.deepEqual(await eye(),seated);
  assert.equal(await elevation(),lowest,'Releasing Track mid-drag respects the cab limit');
  await page.mouse.move(195,1);
  assert.ok(await elevation()>forward+1&&await elevation()<Math.PI/2,'Looking up stops before vertical');
  await page.mouse.up();
  assert.equal(await elevation(),forward);
  assert.equal((await advance()).runTick,0);
  console.log('PASS  Horizontal, vertical and diagonal free look in cab, exterior and storm tracking');
  await down('gasPedal');
  assert.ok((await advance(210)).speed>10);
  await down('gasPedal','turnLeft');
  const left=await advance(9);
  assert.ok(left.steer<0&&left.pedal===1);
  await move('gasPedal','turnRight');
  const right=await advance(13);
  assert.ok(right.steer>0&&right.pedal===1);
  await move('drop','turnRight');
  const first=await advance(1);
  assert.ok(first.pedal===1&&first.steer>0&&first.probes===1);
  await move('gasPedal','turnRight');await advance(46);
  await move('drop','turnRight');
  assert.equal((await advance(1)).probes,1);
  await touch('touchCancel');
  const released=await advance(15);
  assert.ok(!released.steer&&!released.pedal&&!released.brake);
  console.log('PASS  Two thumbs, steering reversal, swipe drop, one per hold and touch cancellation');
  await down('gasPedal');
  await move('brakePedal');
  assert.ok((await advance()).brake);
  await up();
  await down('gasPedal');
  const ahead=await bearing(),level=await elevation();
  await down('gasPedal','center');await move('gasPedal','diagonal');
  assert.ok(await bearing()<ahead&&await elevation()>level,'Diagonal free look while holding Gas');
  await upSecond('diagonal');
  assert.equal(await elevation(),level,'Second finger release restores elevation');
  assert.ok((await bearing())===ahead&&(await advance()).pedal===1,'Releasing the camera keeps Gas held');
  await down('gasPedal','trackCell');await upSecond('trackCell');
  const track=await advance();
  assert.ok(track.watch&&track.pedal===1,'Track while holding Gas '+JSON.stringify(track));
  await down('gasPedal','radarMode');await upSecond('radarMode');
  assert.ok((await advance()).velocity);
  await down('gasPedal','pause');await upSecond('pause');
  assert.equal((await advance()).state,'paused');
  await up();await tap('resume');
  assert.equal((await advance()).pedal,0);
  await tap('cruise');
  assert.equal((await advance()).pedal,1);
  await down('park');
  assert.equal((await advance()).brake,true);
  await up();
  assert.equal((await advance()).pedal,0);
  await tap('cruise');await down('brakePedal');await advance(200);await up();
  assert.equal((await advance()).pedal,0);
  console.log('PASS  Rolling between pedals, secondary camera/radar/pause taps, cruise cancellation');
  await tap('pause');await tap('restart');
  await tap('cruise');await advance(842);
  await tap('drop');
  const result=await advance(5400);
  assert.equal(result.result,'clear');
  assert.equal(result.probes,1);
  await tap('restart');
  assert.ok(await page.locator('#gasPedal').isHidden());
  const replay=await advance(5400);
  assert.deepEqual([replay.result,replay.peak,replay.runTick],[result.result,result.peak,result.runTick]);
  console.log('PASS  Cruise, tap to deploy, escape and replay at',result.peak,'mph');
  await tap('keepDriving');
  assert.ok(await page.locator('#gasPedal').isVisible());
  const drive=await advance(6000);
  assert.ok(!drive.result&&drive.state==='playing'&&drive.runTick===result.runTick+6000);
  for(let i=0;i<3;i++){await tap('drop');await advance(60)}
  assert.equal((await advance()).probes,3);
  assert.ok(await page.locator('#drop').isEnabled());
  await tap('pause');await tap('recover');
  const recovered=await advance(0);
  assert.equal(recovered.health,100);
  assert.equal(recovered.state,'playing');
  assert.equal(recovered.speed,0);
  await tap('pause');await tap('exit');
  await tap('tour');await tap('play');
  assert.equal(await page.locator('#countdown').innerText(),'5:00');
  await tap('cruise');await advance(842);await tap('drop');await advance(660);
  await down('park');await advance(160);
  assert.ok((await page.locator('#target').innerText()).includes('Uploading'));
  await advance(180);await up();
  assert.ok((await page.locator('#directive').innerText()).includes('100+'));
  assert.deepEqual(errors,[]);
  console.log('PASS  Continue in Free Drive, reuse probes, recover, select Field Tour and park at the relay');
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
    args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{await test(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
