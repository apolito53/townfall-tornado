// All material is synthesized locally. Bake the expensive transient layers once
// so even a whole block collapsing only schedules a few short PCM voices.
const StormAudio = (() => {
  const Hz = 24000, tau = Math.PI * 2;
  const clamp = x => Math.max(0, Math.min(1, x));
  const mix = (a, b, x) => a + x * (b - a);
  const cooldown = { tear:.085, tree:.12, crash:.14, impact:.082, power:.27,
    car:.55, level:.25, burst:.3, thunder:.55, deploy:.3, radio:.45, link:.29, wx:1, windAlert:1, received:1, wipe:.25 };

  function* soundBank() {
    let seed = 7353;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const bank = Object.create(null);
    let pcm;
    function clip(name, seconds) {
      pcm = bank[name] = new Float32Array(Math.ceil(seconds * Hz));
    }
    // Band-limited shreds. Keep the onset independent of the decay so a
    // small splinter can have the same hard transient as a great big beam.
    function shred(at, seconds, gain, bottom, top, attack = .001, decay = 2) {
      const start = Math.floor(at * Hz), length = seconds * Hz;
      const stop = Math.min(pcm.length - start, Math.ceil(length));
      const hi = 1 - Math.exp(-tau * top / Hz), lo = 1 - Math.exp(-tau * bottom / Hz);
      const level = gain * Math.sqrt(1.4 / hi);
      let a = 0, b = 0;
      for (let i = 0; i < stop; ++i) {
        a += hi * (random() * 2 - 1 - a);
        b += lo * (a - b);
        const k = 1-i/length;
        const env = Math.min(1, i / (Hz * attack)) * (decay === 2 ? k*k : Math.pow(k,decay));
        pcm[start+i] += level * env * (a - b);
      }
    }
    function ring(at, seconds, gain, f0, f1, attack = .001, decay = 2) {
      const start = Math.floor(at * Hz), length = seconds * Hz;
      const stop = Math.min(pcm.length - start, Math.ceil(length));
      let p = 0;
      for (let i = 0; i < stop; ++i) {
        const k = 1 - i / length;
        p += tau / Hz * mix(f1, f0, k*k*k);
        pcm[start+i] += gain * Math.sin(p) * Math.min(1, i / (attack * Hz)) * (decay === 2 ? k*k : k);
      }
    }
    function splinters(at, seconds, gain, count) {
      for (let i = 0; i < count; i++) {
        const k = random(), t = at + seconds * k*k, a = gain * (1-.7*k);
        shred(t, .011 + random()*.073, a, 530, 8600, .0003);
        const f = 230 + random()*1590;
        ring(t, .013 + random()*.061, a*.64, f, f*.63);
      }
    }

    clip('tear', .88);
    // Thin sheet metal bends before the fasteners unzip.
    shred(0,.69,.45,150,2300,.087);
    for (const f of [590,764,1230]) ring(.017,.44,.13,f*.54,f,.084);
    splinters(.005,.66,.44,31);
    ring(.025,.45,.26,302,75,.093);
    shred(.117,.4,.55,70,680);
    yield;
    clip('tree', .68);
    splinters(0,.35,.54,18);
    for (const t of [.016,.091,.143]) {
      ring(t,.074,.48,785,228);
      ring(t,.18,.27,189,108);
    }
    shred(.036,.34,.48,190,1250);
    shred(.092,.55,.25,820,7400,.067);
    ring(.034,.29,.39,235,87);
    yield;
    clip('impact', .64);
    ring(0,.26,.76,164,46);
    shred(0,.36,.85,44,660);
    shred(.003,.125,.55,1100,10200);
    splinters(.013,.39,.24,8);
    yield;
    clip('crash', 1.76);
    shred(0,.51,.64,48,960,.005);
    ring(.012,.6,.61,101,32);
    splinters(.019,1.3,.38,46);
    for (let i = 0; i < 9; i++) {
      const t = .72 * random();
      shred(t,.68,.5*(1-t),26,180+620*random(),.021);
      ring(t,.22,.19,1000+1550*random(),812+1360*random());
    }
    shred(.08,1.55,.46,24,281,.15);
    for (let i=0; i<26; ++i) {
      const f = 2130+random()*3750;
      ring(.09+random()*.86,.1+random()*.18,.091,f,f*.993);
    }

    yield;
    clip('power', .78);
    shred(0,.14,.76,1070,8800);
    ring(0,.41,.7,126,115);
    ring(.024,.27,.24,496,483,.044);
    ring(.087,.29,.19,922,629,.021);
    ring(0,.28,.41,243,239);
    for (let i=0; i<16; i++) shred(i/60,.014,.5-i*.023,650,8700,.0003);
    shred(.143,.63,.55,39,475);
    yield;
    clip('car', 1.22);
    // A short two-note Doppler horn and scraping steel.
    for (const f of [401, 507]) {
      ring(.067,.94,.26,f*1.03,f*.927,.026,1);
      ring(.067,.79,.12,f*2.06,f*1.854,.021,1);
    }
    shred(.001,.52,.44,460,3950,.084);
    shred(.33,.83,.56,77,1040);
    splinters(.32,.43,.23,9);

    yield;
    clip('thunder', 4.95);
    shred(0,.24,.47,350,3600);
    shred(.023,1.54,.67,26,475,.013);
    for (let i=0; i<16; ++i) {
      const at = i*.174 + random()*.1;
      shred(at,.52+.08*i,.7-i*.035,18,430/(1+.29*i),.035+i*.012);
    }
    shred(.25,4.59,.67,23,110,.43);
    yield;
    clip('burst', 1.96);
    shred(0,1.86,.81,49,1410,.245,1.25);
    ring(0,.32,.44,43,159,.147,1);
    ring(.217,.78,.84,125,33);
    shred(.244,.61,.61,60,480);
    splinters(.234,1.35,.26,28);
    yield;
    clip('level', 2.05);
    // The rising fifth is intentionally the only overtly musical cue.
    ring(0,.91,.51,110,53);
    shred(.009,1.45,.62,35,230,.03);
    for (const [t,f] of [[0,146.83],[.135,220],[.269,293.66]]) {
      ring(t,1.71,.26,f*.98,f,.04);
      ring(t,1.2,.11,f*2.01,f*2,.03);
    }

    // A distant dual-rotor warning siren. Slightly different rotor speeds,
    // a moving horn and a single soft reflection from across the valley.
    yield;
    clip('siren', 12.8);
    let ph = 0, ph2 = 0;
    for (let i=0; i<pcm.length; i++) {
      const t = i / Hz, k = clamp(t/3.2) * clamp((12.8-t)/5.9);
      const hz = 428 * (1 - .59*(1-k)*(1-k)) + 1.9*Math.sin(t*2.86);
      ph += tau*hz/Hz;
      ph2 += tau*hz*1.201/Hz;
      const spin = .5+.5*Math.cos(t*2.86);
      const env = k*k * (.16 + .78*spin*spin*spin);
      pcm[i] = env * (.43*Math.sin(ph)+.36*Math.sin(ph2)+.11*Math.sin(2*ph));
      if (i > 4340) pcm[i] += .28*pcm[i-4340];
    }
    yield;
    for (const a of Object.values(bank)) {
      for (let i=0; i<a.length; ++i) a[i] = a[i] / Math.sqrt(1+a[i]*a[i]);
    }

    // Different loop lengths and off-axis playback rates keep the wind from
    // repeating in lockstep. Wrap the filter state across each loop seam.
    for (const [name, length, lf, hf] of [['rumble',7.71,34,238],['wind',6.1,123,1580],['rain',5.37,1430,8150]]) {
      yield;
      clip(name,length);
      const k1 = 1 - Math.exp(-tau*hf/Hz), k2 = 1 - Math.exp(-tau*lf/Hz);
      const g = Math.sqrt(1.3/k1);
      let a = 0, b = 0, c = 0;
      for (let i=-2000; i<pcm.length; ++i) {
        a += k1*(2*random()-1-a);
        b += k2*(a-b);
        c += k1*(a-b-c);
        if (i>=0) pcm[i] = name === 'rain' ? (a-b)*g : c*g*1.5;
      }
      if (name === 'rain') {
        for (let i=0; i<173; i++) {
          const t=random()*(length-.05);
          shred(t,.023,.16+random()*.58,1160,8330,.00032);
          ring(t,.029,.16,514+1360*random(),210);
        }
      }
      // Overlap 30 ms, retaining the same power throughout the crossfade.
      const overlap = 720, body = pcm.length - overlap;
      for (let i = 0; i < overlap; ++i) {
        const t = i / overlap;
        pcm[i] = pcm[i]*Math.sqrt(t) + pcm[body+i]*Math.sqrt(1-t);
      }
      for (let i=0; i<body; i++) pcm[i] /= Math.sqrt(1 + pcm[i]*pcm[i]);
      bank[name] = pcm.subarray(0, body);
    }
    // Radio, probe release, rubber on glass and engine sit in the same
    // bank as the storm. Keep their RNG after all original sounds.
    yield;
    clip('deploy',.75);
    ring(0,.26,.49,222,69);shred(.006,.093,.38,380,4210);
    ring(.07,.127,.36,566,302);shred(.089,.2,.46,103,990);
    ring(.12,.43,.46,126,53);ring(.47,.19,.23,973,973);
    clip('radio',.28);shred(0,.095,.29,465,3350);ring(.04,.144,.14,870,870);
    clip('link',.51);
    ring(0,.22,.27,836,836);ring(.113,.36,.25,1254,1254);
    clip('wipe',.465);shred(0,.46,.26,420,2900,.112,1);
    ring(.031,.19,.086,284,134,.014);ring(.375,.084,.17,111,54);
    clip('motor',1);
    // Integer partials and integer modulation periods make a seamless loop.
    for(let i=0;i<Hz;i++){
      const a=tau*i/Hz,phase=48*a+.17*Math.sin(a*4)+.096*Math.sin(a*12);
      pcm[i]=.28*Math.sin(phase)+.19*Math.sin(2*phase+.23)+.11*Math.cos(3*phase)+
        (.07+.034*Math.cos(12*a))*Math.sin(5*phase+.2*Math.sin(6*a))+.063*Math.sin(24*a);
    }
    yield;
    for(const [name,encoded] of Object.entries(fieldCalls)){
      const bytes=atob(encoded);
      clip(name,bytes.length/8000+.25);
      const end=bytes.length*3/Hz+.108;
      shred(0,.119,.24,540,3600);ring(.02,.090,.094,1070,1070);
      shred(.089,end,.026,410,2790,.032,1);shred(end,.104,.18,510,3470);
      let prev=0;
      for(let i=0;i<bytes.length;i++){
        const v=255-bytes.charCodeAt(i);
        const raw=(((v&15)*8+132)*2**((v>>4)&7)-132)*(v&128?-1:1);
        const next=.72*Math.tanh(raw/15600);
        for(let j=1;j<=3;j++)pcm[2400+i*3+j]+=mix(prev,next,j/3);
        prev=next;
      }
    }
    return bank;
  }

  // Use spare menu time for preparation. Never open an AudioContext before
  // the play gesture. A quick start can finish any remaining clips inline.
  let pending = soundBank(), baked = null, prepared = null;
  function bakeNext() {
    const next = pending.next();
    if (next.done) {
      pending = null;
      baked = next.value;
    }
  }
  function warm() {
    if (!pending) return;
    bakeNext();
    if (pending) window.requestIdleCallback(warm);
  }
  if (typeof window !== 'undefined' && window.requestIdleCallback) window.requestIdleCallback(warm);
  function prepare(ctx) {
    if (prepared) return prepared;
    while (pending) bakeNext();
    const bank = Object.create(null);
    for (const [name,data] of Object.entries(baked)) {
      bank[name] = ctx.createBuffer(1,data.length,Hz);
      bank[name].getChannelData(0).set(data);
    }
    prepared = bank;
    baked = null;
    return bank;
  }
  return class StormAudio {
    constructor() {
      this.ctx = null;
      this.active = false;
      this.voices = new Set();
      this.x = 0; this.y = 0; this.z = 485; this.radius = 10;
      this.rightX = 1; this.rightZ = 0;
      this.next = Object.create(null);
    }
    start() {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      clearTimeout(this.suspendTimer);
      if (!this.ctx) {
        try {
          this.ctx = new Context({latencyHint:'interactive'});
        } catch { return; }
        this.setup(this.ctx);
      }
      if (this.ctx.state !== 'running') this.ctx.resume().catch(()=>{});
      if (!this.active) {
        this.active = true;
        this.master.gain.setTargetAtTime(.79, this.ctx.currentTime, .084);
      }
    }
    setup(ctx) {
      const master = this.master = ctx.createGain();
      master.gain.value = 0;
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -13;
      limiter.knee.value = 8;
      limiter.ratio.value = 12;
      limiter.attack.value = .003;
      limiter.release.value = .17;
      const air = this.air = ctx.createBiquadFilter();
      air.type = 'lowpass'; air.frequency.value = 11000; air.Q.value = -3;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass'; hp.frequency.value = 30; hp.Q.value = -3;
      const bus = this.bus = ctx.createGain();
      bus.connect(hp).connect(air).connect(limiter).connect(master).connect(ctx.destination);
      this.bank = prepare(ctx);
      this.beds = [];
      this.engine=ctx.createBufferSource();
      this.engine.buffer=this.bank.motor;
      this.engine.loop=true;
      this.motorGain=ctx.createGain();this.motorGain.gain.value=0;
      this.route(this.engine,this.motorGain,0);this.engine.start();
      for (const layer of ['rumble','wind','rain']) {
        for (const side of [-1,1]) {
          const source = ctx.createBufferSource(), gain = ctx.createGain();
          source.buffer = this.bank[layer];
          source.loop = true;
          gain.gain.value = 0;
          this.route(source,gain,side * (layer === 'rumble' ? .39 : .85));
          source.start(0, side===1 ? 2.74 : 0);
          this.beds.push({source,gain,side,layer});
        }
      }
      this.reset();
    }
    route(source, gain, pan) {
      source.connect(gain);
      if (!this.ctx.createStereoPanner) return gain.connect(this.bus);
      const p = this.ctx.createStereoPanner();
      p.pan.value = pan;
      gain.connect(p).connect(this.bus);
    }
    mute() {
      if (!this.ctx || !this.active) return;
      this.active = false;
      this.master.gain.setTargetAtTime(0,this.ctx.currentTime,.026);
      this.suspendTimer = setTimeout(() => {
        if (!this.active && this.ctx.state === 'running') this.ctx.suspend().catch(()=>{});
      },160);
    }
    reset() {
      for (const source of this.voices) source.stop();
      this.voices.clear();
      this.stopRotors();
      this.y=0;
      this.next = Object.create(null);
      this.nextSiren = 1.4;
      this.lastSweep=0;
      if(this.ctx&&this.motorGain)this.motorGain.gain.setTargetAtTime(0,this.ctx.currentTime,.02);
      this.last = -1;
    }
    stopRotors() {
      if(!this.rotors)return;
      const now=this.ctx.currentTime;
      this.rotors.gain.gain.setTargetAtTime(0,now,.021);
      for(const motor of this.rotors.motors)motor.stop(now+.15);
      this.rotors=null;
    }
    fly(drone,wind,now) {
      // Two slightly mismatched rotor pairs. Blade passage is stronger
      // than shaft rotation, with a soft rolloff above the second harmonic.
      if(!this.rotors){
        const ctx=this.ctx,gain=ctx.createGain(),motors=[ctx.createOscillator(),ctx.createOscillator()];
        this.rotorWave??=ctx.createPeriodicWave(new Float32Array(8),new Float32Array([0,.5,1,.42,.22,.12,.07,.04]));
        gain.gain.value=0;gain.connect(this.bus);
        for(const motor of motors){
          motor.setPeriodicWave(this.rotorWave);motor.frequency.value=94;
          motor.connect(gain);motor.start();
        }
        this.rotors={gain,motors};
        this.motorGain.gain.setTargetAtTime(0,now,.035);
      }
      const load=clamp(.1+Math.hypot(drone.vx,drone.vz)/50+drone.vy/27+wind/650);
      const hz=127+75*load+1.6*Math.sin(4.5*now);
      const {gain,motors}=this.rotors;
      motors[0].frequency.setTargetAtTime(hz,now,.084);
      motors[1].frequency.setTargetAtTime(hz+3+2*load+.9*Math.sin(7*now),now,.078);
      gain.gain.setTargetAtTime(.014+.011*load,now,.075);
    }
    play(name, volume, rate, pan, delay) {
      const ctx = this.ctx, source = ctx.createBufferSource(), gain = ctx.createGain();
      source.buffer = this.bank[name];
      source.playbackRate.value = rate;
      gain.gain.value = volume;
      this.route(source,gain,pan);
      this.voices.add(source);
      source.onended = () => this.voices.delete(source);
      source.start(ctx.currentTime+delay);
    }
    event(e) {
      if (!this.active || !e || !this.bank[e.type]) return;
      const name = e.type, now = this.ctx.currentTime;
      if (now < this.next[name]) return;
      const onboard=['wx','windAlert','received','radio','link','deploy','wipe'].includes(name);
      const major = onboard||name==='burst'||name==='level'||name==='thunder';
      if (!onboard&&this.voices.size >= (major ? 20 : 14)) return;
      this.next[name] = now + cooldown[name];
      const power = clamp(e.power ?? .7);
      const dx = (e.x ?? this.x)-this.x, dz = (e.z ?? this.z)-this.z;
      const width = 19 + this.radius*.84;
      const offset = (this.rightX*dx + this.rightZ*dz);
      const pan = major ? 0 : .91*Math.tanh(offset/(width+.45*this.y));
      const distance = Math.hypot(dx,dz,this.y);
      const volume = onboard ? (name==='wipe'?.21:name==='deploy'?.55:.66) : major ? (name==='thunder' ? .49 : .57)
        : (.18+.42*power) / (1+.41*distance/width);
      const rate = major ? 1 : 1.13 + .23*(Math.random()-.5) - .26*power;
      this.play(name,volume,rate,pan, name==='thunder' ? .31 : Math.random()*.014);
    }
    update(sim,dt,chaser,right,rig,drone) {
      if (!this.active) return;
      const t = sim.time;
      if (t < this.last) this.reset();
      const listener=drone||rig||sim;
      this.x=listener.x; this.y=drone?.y??0; this.z=listener.z; this.radius=rig?15:sim.radius;
      this.rightX = right?.x ?? (drone?Math.cos(drone.yaw):1);
      this.rightZ = right?.z ?? (drone?Math.sin(drone.yaw):0);
      if (t-this.last < .044 && !!drone===!!this.rotors) return;
      this.last = t;
      const now = this.ctx.currentTime;
      const power = clamp((sim.mph-65)/195);
      const speed = drone?clamp(Math.hypot(drone.vx,drone.vy,drone.vz)/32):clamp(Math.hypot(sim.vx,sim.vz)/28);
      const gust = 1+.09*Math.sin(1.18*t)+.077*Math.sin(3.25*t)+.22*sim.burst;
      const cabin = chaser&&!drone ? 1 : 0;
      const wind = drone?Intercept.wind(sim,this.x,this.z).wind:rig?.air.wind;
      if(drone)this.fly(drone,wind,now);
      else if(this.rotors)this.stopRotors();
      if(rig&&!drone){
        const velocity=Math.abs(rig.speed),gear=velocity<10?1:velocity<19?1.65:velocity<28?2.31:2.86;
        this.engine.playbackRate.setTargetAtTime(.96+velocity*.18/gear+.12*Math.abs(rig.pedal),now,.089);
        this.motorGain.gain.setTargetAtTime(.077+.088*Math.abs(rig.pedal)+.021*velocity/30,now,.076);
      }
      if(rig){
        const sweep=Math.floor(rig.wiper*2);
        if(sweep!==this.lastSweep&&cabin)this.event({type:'wipe'});
        this.lastSweep=sweep;
      }
      this.air.frequency.setTargetAtTime(cabin ? 3600 : 11000,now,.12);
      for (const {source,gain,side,layer} of this.beds) {
        const swirl = side*Math.sin((1.77-.85*power)*t+.41*Math.sin(.57*t));
        let v,rate;
        if (layer==='rumble') {
          v = .079 + .107*power + .02*cabin;
          rate = .98 - .24*power;
        } else if (layer==='wind') {
          v = .046 + .047*power + .021*speed;
          rate = .79 + .21*speed + .25*power;
        } else {
          v = .013 + .035*cabin + .009*speed + .009*power;
          rate = .91;
        }
        if(rig&&layer!=='rain')v*=.44+1.19*clamp(wind/105)+(!drone&&rig.offroad?.22:0);
        gain.gain.setTargetAtTime(v*gust*(1+swirl*.19),now,.083);
        source.playbackRate.setTargetAtTime(rate + .027*side + .035*swirl,now,.16);
      }
      if (t>=this.nextSiren) {
        const range = Math.hypot(this.x,this.z,this.y);
        if (range < 700 && this.voices.size < 20) {
          const pan = -.47*Math.tanh((this.x*this.rightX+this.z*this.rightZ)/200);
          this.play('siren',.084+.07*clamp(1-range/620),.96+.08*Math.random(),pan,0);
          this.nextSiren = t+29+Math.random()*19;
        } else this.nextSiren = t+4;
      }
    }
  };
})();
