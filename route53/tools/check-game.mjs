// Run with node tools/check-game.mjs and open dist/check-game.html locally.
// The test build drives the real game through menu actions and fixed ticks.
// No network requests, external test framework or browser driver required.
import '../build.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
const entry=new URL('../dist/index.html',import.meta.url);
const source=readFileSync(entry,'utf8');
const check=()=>{
  const log=[];
  function assert(ok,label){
    if(!ok)throw Error(label);
    log.push('PASS   '+label);
  }
  const click=id=>$(id).click();
  const render=()=>{
    draw();
    const gl=display.getContext('webgl2');
    assert(!gl.getError()&&!gl.isContextLost(),'WebGL at '+state+' / EF'+s.level);
  };
  const key=code=>dispatchEvent(new KeyboardEvent('keydown',{code}));
  const run=()=>{for(let i=0;i<endTicks&&state==='playing';i++)step()};
  function report(){
    const pre=document.createElement('pre');
    pre.style='position:fixed;inset:0;overflow:auto;padding:20px;z-index:25;background:#0a1119;color:#fefbea;white-space:pre-wrap';
    pre.textContent=log.join('\n');
    document.body.append(pre);
  }
  try {
    muted=true;
    assert(state==='menu','Menu opens');
    render();
    const savedNight=night;
    key('KeyB');render();
    assert(state==='compare'&&original.width===display.width,'Captured both views at equal size');
    key('ArrowLeft');
    assert(handle.getAttribute('aria-valuenow')==='47','Divider accepts keys');
    key('Escape');
    assert(state==='menu','Return to menu from comparison');
    key('KeyN');
    assert(night!==savedNight&&$('lighting').value===String(+night),'Keyboard changes sky and panel selection');
    click('clock');
    assert(night===savedNight,'Lighting button toggles back');
    click('roam');
    $('site').selectedIndex=6;click('play');
    assert(s.x===15.6&&s.z===113,'New touchdown site at Nick’s');
    click('pause');click('exit');click('roam');
    $('startLevel').children[5].click();
    $('site').selectedIndex=1;
    click('play');
    assert(s.z===82&&s.level===5,'Free roam starts downtown at EF5');
    for(let i=0;i<120;i++)step();
    assert(s.stats.buildings>0,'Structural failure');
    render();
    const before=[runTick,s.time,s.score,JSON.stringify(s.stats)].join();
    key('KeyB');render();tick(now()+.3);key('KeyB');
    assert(state==='playing'&&before===[runTick,s.time,s.score,JSON.stringify(s.stats)].join(),'Comparison freezes live run');
    const from=camera();key('KeyV');
    assert(state==='photo'&&$('hud').hidden,'Photo mode hides gameplay and pauses');
    assert(Math.abs(shotView().eye[0]-from.eye[0])<.01,'Continuity entering photo mode');
    $('lens').value=36;$('lens').oninput();
    $('framing').value=72;$('framing').oninput();
    click('photoHour');render();
    assert(shotView().aim[1]===72&&shotView().fov===36,'Photo framing and zoom');
    tick(now()+.05);
    assert(before===[runTick,s.time,s.score,JSON.stringify(s.stats)].join(),'Reframing leaves physics and score frozen');
    click('checkPhoto');render();click('stopCompare');
    assert(state==='photo'&&before===[runTick,s.time,s.score,JSON.stringify(s.stats)].join(),'Compare and return to photo');
    key('Escape');
    assert(state==='playing','Esc resumes storm after photo');
    click('camera');render();
    click('pause');click('photoStart');render();
    assert(state==='photo'&&chase,'Pause menu to roadside photo');
    click('backToStorm');
    assert(state==='playing'&&chase,'Resume in roadside camera');
    key('KeyN');
    click('pause');
    assert(state==='paused','Pause');
    $('editLevel').children[1].click();
    click('resume');
    assert(s.level===1&&state==='playing','Resume at new intensity');
    click('pause');click('exit');click('challenge');click('play');
    assert(s.z===485&&s.level===0,'Fresh run at the farm');
    key('KeyW');key('KeyH');
    assert(hide&&keys.has('KeyW'),'HUD can be hidden while steering');
    key('Space');
    for(let i=0;i<240;i++)step();
    assert(s.stats.buildings>0&&!assisted,'Manual run through red barn');
    keys.delete('KeyW');
    keys.add('KeyA');
    run();
    assert(state==='result'&&record.length===10800,'Three-minute input recording');
    const score=s.score,stats=JSON.stringify(s.stats);
    click('restart');
    assert(playback&&chase,'Chaser replay begins');
    run();
    assert(s.score===score&&stats===JSON.stringify(s.stats),'Replay reproduces score and damage');
    click('resume');
    $('follow').checked=true;
    click('camera');run();
    assert(assisted&&s.level===5,'Auto-steer reaches EF5 and marks assisted run');
    log.push('All checks passed.');
  }catch(e){log.push('FAIL   '+e.stack)}
  report();
};
// Keep test records separate from normal score and preference keys.
const test=source.replaceAll("'tf53.'","'test.tf53.'").replace('/*TEST_HOOK*/',()=> '('+check.toString()+')();return;');
if(test===source||!test.includes('All checks passed.'))throw Error('Missing test hook');
writeFileSync(new URL('check-game.html',entry),test);
console.log('Open dist/check-game.html in a WebGL 2 browser.');
