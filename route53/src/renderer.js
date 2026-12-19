// Y up, right-handed. Per-frame storage is linear and reused between views.
const makeRenderer = canvas => {
  const gl=canvas.getContext("webgl2",{alpha:false,antialias:false,stencil:false,depth:false,powerPreference:"high-performance"});
  if(!gl) throw Error("Townfall requires WebGL 2. Enable hardware acceleration and reopen the game.");
  const {ARRAY_BUFFER:AB,FRAMEBUFFER:FB,TEXTURE_2D:T,FLOAT:F,DEPTH_COMPONENT:DEP,UNSIGNED_BYTE:U8}=gl;
  function shader(kind,str){
    const s=gl.createShader(kind); gl.shaderSource(s,str); gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    return s;
  }
  function program(vertex,fragment){
    const p=gl.createProgram();
    for(const s of [shader(gl.VERTEX_SHADER,vertex),shader(gl.FRAGMENT_SHADER,fragment)]){
      gl.attachShader(p,s);gl.deleteShader(s);
    }
    gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const loc={};
    for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
      const name=gl.getActiveUniform(p,i).name;
      loc[name]=gl.getUniformLocation(p,name);
    }
    return {p,loc};
  }
  function tex(unit,filter=gl.LINEAR,repeat=false){
    const t=gl.createTexture();
    gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(T,t);
    gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,filter);gl.texParameteri(T,gl.TEXTURE_MAG_FILTER,filter);
    gl.texParameteri(T,gl.TEXTURE_WRAP_S,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);gl.texParameteri(T,gl.TEXTURE_WRAP_T,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);
    return t;
  }
  const noise=tex(0,gl.LINEAR,true), rng=new Uint8Array(256*256*4);
  let seed=0x735ad;
  for(let i=0;i<rng.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;rng[i]=seed>>>24}
  gl.texImage2D(T,0,gl.RGBA,256,256,0,gl.RGBA,U8,rng);
  const scarMap=tex(1);
  const scars=document.createElement('canvas');scars.width=scars.height=1536;
  const ink=scars.getContext('2d',{alpha:false});
  let dirty=true, lastX=-3000,lastZ=-3000;
  function clear(){ink.fillStyle='black';ink.fillRect(0,0,1536,1536);dirty=true;lastX=-3000}
  function track(x,z,r,alpha=0.32,force=false){
    if(!force && Math.hypot(x-lastX,z-lastZ)<r*.22)return;
    if(!force){lastX=x;lastZ=z}
    const k=1536/2400,cx=768+x*k,cy=768+z*k,size=r*k*1.25;
    const g=ink.createRadialGradient(cx,cy,0,cx,cy,size);
    g.addColorStop(0,'rgba(255,255,255,'+alpha+')');g.addColorStop(.56,'rgba(255,255,255,'+alpha*.64+')');g.addColorStop(1,'transparent');
    ink.fillStyle=g; ink.fillRect(cx-size,cy-size,size*2,size*2);dirty=true;
  }
  clear();
  const shadow=tex(2,gl.NEAREST), shadowFb=gl.createFramebuffer();
  const SH=2048;
  gl.texImage2D(T,0,gl.DEPTH_COMPONENT24,SH,SH,0,DEP,gl.UNSIGNED_INT,null);
  gl.bindFramebuffer(FB,shadowFb);gl.framebufferTexture2D(FB,gl.DEPTH_ATTACHMENT,T,shadow,0);
  gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  const sceneColor=tex(3), sceneDepth=tex(4,gl.NEAREST), mainFb=gl.createFramebuffer();
  function resize(w,h){
    canvas.width=w;canvas.height=h;
    gl.bindFramebuffer(FB,mainFb);
    gl.activeTexture(gl.TEXTURE3);gl.bindTexture(T,sceneColor);
    gl.texImage2D(T,0,gl.RGBA8,w,h,0,gl.RGBA,U8,null);
    gl.framebufferTexture2D(FB,gl.COLOR_ATTACHMENT0,T,sceneColor,0);
    gl.activeTexture(gl.TEXTURE4);gl.bindTexture(T,sceneDepth);
    gl.texImage2D(T,0,gl.DEPTH_COMPONENT24,w,h,0,DEP,gl.UNSIGNED_INT,null);
    gl.framebufferTexture2D(FB,gl.DEPTH_ATTACHMENT,T,sceneDepth,0);
    if(gl.checkFramebufferStatus(FB)!==gl.FRAMEBUFFER_COMPLETE)throw Error("Scene buffer unavailable");
    gl.bindFramebuffer(FB,null);
  }
  const vsrc=`#version 300 es
  precision highp float;
  layout(location=0) in vec3 v;
  layout(location=1) in vec3 n;
  layout(location=2) in vec3 at;
  layout(location=3) in vec3 size;
  layout(location=4) in vec3 xAxis;
  layout(location=5) in vec3 yAxis;
  layout(location=6) in vec4 col;
  uniform mat4 uVP;
  uniform mat4 uSun;
  out vec3 pos;
  out vec3 normal;
  out vec4 paint;
  out vec3 sh;
  out vec3 local;
  void main(){
    mat3 rot=mat3(xAxis,yAxis,cross(xAxis,yAxis));
    pos=rot*(v*size)+at;
    normal=normalize(rot*n);
    paint=col;
    local=v;
    sh=(uSun*vec4(pos,1.)).xyz*0.5+0.5;
    gl_Position=uVP*vec4(pos,1.);
  }`;
  const common=`#version 300 es
  precision highp float;
  precision highp sampler2D;
  uniform vec3 uEye;
  uniform vec2 uStorm,uVel;
  uniform sampler2D uNoise;
  uniform float uRadius,uLevel,uFlash,uTime,uQuality,uBurst;
  out vec4 outC;
  float rn(vec2 p){return texture(uNoise,p/256.).x;}
  `;
  const sunDepth=program(vsrc,`#version 300 es
  precision highp float;
  void main(){}`);
  const opaque=program(vsrc,common+`
    uniform sampler2D uShadow,uTrack;
    uniform float uRange;
    in vec3 pos;
    in vec3 normal;
    in vec4 paint;
    in vec3 sh;
    in vec3 local;
    const vec3 light=vec3(-.619,.45,-.643);
    float sat(float v){return clamp(v,0.,1.);}
    vec3 field(vec2 p,float cam){
      vec2 q=mat2(.999,.034,-.034,.999)*p;
      vec2 grid=vec2(140.,205.);
      vec2 cell=floor((q+42.)/grid);
      vec3 pick=texture(uNoise,(cell+0.5)/256.).rgb;
      vec2 border=abs(fract((q+42.)/grid)-.5)*grid;
      float hedge=1.-smoothstep(.2,2.7,min(grid.x*.5-border.x,grid.y*.5-border.y));
      float wheat=smoothstep(.36,.8,pick.g);
      float rows=mix(q.x,q.y,step(.5,pick.b));
      float mask=smoothstep(0.,85.,max(max(-p.x-240.,p.x-165.),max(-p.y-277.,p.y-411.)));
      mask*=smoothstep(37.,90.,length(p-vec2(19.,463.)));
      float row=sin(rows*2.7)*.037*(1.-smoothstep(.08,1.8,fwidth(rows)));
      row+=.025*sin(rows*.38)+.016*sin(rows*1.33);
      float rough=rn(p*.037)*.16+rn(p*.22)*.09+rn(p*.86)*.055;
      vec3 crop=mix(vec3(.39,.49,.235),vec3(.77,.60,.305),wheat)*(.81+pick.r*.32+row-hedge*.29);
      vec3 turf=mix(vec3(.42,.5,.264),vec3(.52,.55,.332),rn(p*.017))*(.98+row*.46);
      return mix(turf,crop,mask)*(.82+rough);
    }
    void main(){
      vec3 P=pos;
      vec3 N=normalize(normal);
      vec3 eye=uEye-P;
      float d=length(eye);
      vec3 V=eye/d;
      vec3 color=paint.rgb;
      float direct=max(dot(N,light),0.);
      float shade=1.;
      if(uQuality>.06 && all(lessThan(abs(sh-.5),vec3(.5)))){
        float z=sh.z-.00025-.00048*(1.-direct);
        vec2 f=fract(sh.xy*2048.-.5);
        vec2 p=sh.xy-f/2048.;
        vec2 h=vec2(1./2048.,0.);
        float a=step(z,texture(uShadow,p).r);
        float b=step(z,texture(uShadow,p+h.xy).r);
        float c=step(z,texture(uShadow,p+h.yx).r);
        float dd=step(z,texture(uShadow,p+h.xx).r);
        float pen=mix(mix(a,b,f.x),mix(c,dd,f.x),f.y);
        shade=mix(pen,1.,smoothstep(.38,.5,max(abs(sh.x-.5),abs(sh.y-.5))));
      }
      vec2 xy=P.xz;
      float wind=length(xy-uStorm);
      float dist=wind/uRadius;
      float deck=rn(xy*.0028+uTime*.025)*.34+.86;
      float natural=deck*(.62+.38*smoothstep(.3,3.2,dist));
      if(paint.a<-.5)color=field(xy,d);
      if(P.y<.17 && N.y>.7){
        vec2 drift=texture(uNoise,xy/2700.).rg-.5;
        float scar=texture(uTrack,(xy+drift*6.)/2400.+.5).r;
        float grit=rn(xy*1.2);
        color*=.953+.085*grit;
        color=mix(color,vec3(.31,.227,.17)*(.64+.72*grit),smoothstep(.04,.86,scar)*.92);
      }
      float ao=mix(.76,1.,smoothstep(-.55,.58,local.y));
      if(P.y<.17)ao=1.;
      vec3 ambient=vec3(.425,.52,.645)*(.87+.13*N.y);
      vec3 sun=vec3(1.03,.815,.542)*direct*shade;
      vec3 c=color*(ambient+sun*natural)*ao;
      c+=vec3(1.,.88,.67)*pow(max(0.,dot(N,normalize(light+V))),26.)*.062*shade;
      c+=color*max(0.,paint.a)*1.17;
      c+=uFlash*vec3(.23,.3,.43)*(.85+N.y*.15);
      c+=vec3(.01,.013,.019);
      outC=vec4(c,1.);
    }`);
  const resolve=program(`#version 300 es
    out vec2 uv;
    void main(){uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(uv*2.-1.,0.,1.);}`,
    common+`
    uniform mat3 uRay;
    uniform sampler2D uScene,uDepth;
    uniform vec2 uRes;
    uniform float uNear,uFar,uRain;
    uniform vec4 uPulse[4];
    in vec2 uv;
    `+skyGLSL+'\n'+stormGLSL+`
    float drizzle(vec2 p, float scale, float sp){
      p.x+=p.y*.29;
      p*=vec2(scale,scale*.028);
      p.y+=uTime*sp;
      vec2 i=floor(p);
      vec2 f=fract(p);
      vec2 a=texture(uNoise,(i+.5)/256.).xy;
      return (1.-smoothstep(.0,.16,abs(f.x-a.x)))*smoothstep(.87,.98,a.y)*(1.-smoothstep(.0,.5,abs(f.y-.5)));
    }
    // A few beads cling to the roadside lens, then run down it. Warp
    // the viewing ray and the opaque depth sample by the same amount.
    vec3 lens(vec2 p) {
      p*=13.;
      vec4 seed=textureLod(uNoise,(floor(p)+.5)/256.,0.);
      float t=fract(uTime*(.17+.1*seed.b)+seed.a);
      float slide=smoothstep(.4,1.,t);
      vec2 local=fract(p)-vec2(.22+.55*seed.x,.66+.13*seed.y);
      local+=vec2(-.073,.5)*slide;
      float r=(.041+seed.y*.078)*smoothstep(.0,.18,t)*(1.-smoothstep(.78,1.,t));
      local.y*=1.-.38*slide;
      vec2 n=local/max(.001,r);
      float a=(1.-smoothstep(.50,1.,dot(n,n)))*smoothstep(.65,.9,seed.b);
      float glitter=max(0.,1.-4.*length(n-vec2(-.25,.32)));
      return vec3(n*a, a*(.27*glitter-.048*n.y-.032));
    }
    void main(){
      vec3 bead=vec3(0.);
      if(uRain>1.25 && uQuality>.25)bead=lens(gl_FragCoord.xy/uRes.y);
      vec2 pixel=uv-bead.xy*.014*uRes.y/uRes;
      vec3 raw=uRay*vec3(pixel*2.-1.,1.);
      vec3 rd=normalize(raw);
      float z=texture(uDepth,pixel).r;
      float d=uNear*uFar/(uFar-(uFar-uNear)*z)*length(raw);
      vec3 c;
      if(z>=1.){
        c=sky(uEye,rd);
        d=6000.;
      } else {
        c=texture(uScene,pixel).rgb;
        vec3 pt=uEye+rd*d;
        vec3 mist=horizon(rd);
        float amount=1.-exp(-max(0.,d-33.)*.00118);
        amount=max(amount,smoothstep(1220.,3300.,d));
        c=mix(c,mist,amount);
        for(int i=0;i<4;i++){
          vec4 pulse=uPulse[i];
          vec3 q=pulse.xyz-uEye;
          float along=clamp(dot(rd,q),0.,d);
          vec3 sep=rd*along-q;
          c+=vec3(.40,.97,1.)*pulse.w*102./(22.+dot(sep,sep));
        }
      }
      vec4 plume=tornado(uEye,rd,d);
      c=c*(1.-plume.a)+plume.rgb;
      vec2 sc=gl_FragCoord.xy/uRes.y;
      if(uRain>0.1){
        c+=vec3(.63,.74,.86)*uRain*(.086*drizzle(sc,164.,8.)+.061*drizzle(sc,278.,11.));
      }
      vec2 v=uv-.5;
      c*=1.05-.39*dot(v,v);
      c=(c-.41)*1.08+.41;
      c+=vec3(.004,.008,.016)+bead.z;
      c+=(texture(uNoise,gl_FragCoord.xy/256.).r-.5)*.013;
      outC=vec4(c,1.);
    }`);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const norm=a=>{const l=Math.hypot(...a)||1;return a.map(x=>x/l)};
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const minus=(a,b)=>a.map((v,i)=>v-b[i]);
  const meshes={};
  function primitive(name,build,cap){
    const verts=[];
    function face(a,b,c,d){
      let n=norm(cross(minus(b,a),minus(c,a)));
      if(dot(n,a)<0||(name==='plane'&&n[1]<0))n=n.map(v=>-v);
      for(const v of d?[a,b,c,a,c,d]:[a,b,c])verts.push(...v.map(x=>x*.5),...n);
    }
    build(face);
    const vao=gl.createVertexArray();gl.bindVertexArray(vao);
    gl.bindBuffer(AB,gl.createBuffer());gl.bufferData(AB,new Float32Array(verts),gl.STATIC_DRAW);
    for(let i=0;i<2;i++){
      gl.vertexAttribPointer(i,3,F,false,24,i*12);gl.enableVertexAttribArray(i);
    }
    const buffer=gl.createBuffer();gl.bindBuffer(AB,buffer);
    for(let i=0;i<5;i++){
      gl.vertexAttribPointer(i+2,i===4?4:3,F,false,64,i*12);
      gl.enableVertexAttribArray(i+2);gl.vertexAttribDivisor(i+2,1);
    }
    meshes[name]={vao,buffer,count:0,capacity:0,num:verts.length/6,arr:new Float32Array(cap*16)};
  }
  primitive('plane',f=>f([-1,0,-1],[-1,0,1],[1,0,1],[1,0,-1]),4096);
  primitive('box',f=>{
    for(let i=0;i<3;i++)for(let x of [-1,1]){
      const p=(a,b)=>i===0?[x,a,b]:i===1?[a,x,b]:[a,b,x];
      f(p(-1,-1),p(1,-1),p(1,1),p(-1,1));
    }
  },20000);
  primitive('roof',f=>{
    for(const i of [-1,1]){
      f([-1,-1,i],[1,-1,i],[0,1,i]); f([i,-1,1],[i,-1,-1],[0,1,-1],[0,1,1]);
    }
    f([-1,-1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1]);
  },1024);
  for(const name of ['cone','cyl','rock'])primitive(name,f=>{
    const k=name==='rock'?6:10;
    const p=(i,y,r=1)=>[r*Math.cos(2*Math.PI*i/k),y,r*Math.sin(2*Math.PI*i/k)];
    for(let i=0;i<k;i++){
      if(name==='rock'){
        const a=p(i,-.4,.92), b=p(i+1,-.4,.92), c=p(i+.5,.52,.87),d=p(i+1.5,.52,.87);
        f(a,b,[0,-1,0]);f(a,b,c);f(b,c,d);f(c,d,[0,1,0]);
      }else{
        const a=p(i,-1),b=p(i+1,-1);
        f(a,b,[0,-1,0]);
        if(name==='cone')f(a,b,[0,1,0]);
        else {f(a,b,p(i+1,1),p(i,1));f(p(i,1),p(i+1,1),[0,1,0])}
      }
    }
  },4096);
  const all=Object.values(meshes);
  function put(shape,x,y,z,w,h,d,color,ry=0,rx=0,rz=0,glow=0){
    const b=meshes[shape], i=b.count++*16;
    if(i===b.arr.length){let n=new Float32Array(i*2);n.set(b.arr);b.arr=n}
    const a=b.arr;
    a[i]=x;a[i+1]=y;a[i+2]=z;a[i+3]=w;a[i+4]=h;a[i+5]=d;
    const cy=Math.cos(ry),sy=Math.sin(ry),cx=Math.cos(rx),sx=Math.sin(rx),cz=Math.cos(rz),sz=Math.sin(rz);
    a[i+6]=cy*cz;a[i+7]=sz;a[i+8]=-sy*cz;
    a[i+9]=-cy*sz*cx+sy*sx;a[i+10]=cz*cx;a[i+11]=sy*sz*cx+cy*sx;
    a[i+12]=((color>>16)&255)/255;a[i+13]=((color>>8)&255)/255;a[i+14]=(color&255)/255;a[i+15]=glow;
  }
  function upload(){
    for(const b of all)if(b.count){
      gl.bindBuffer(AB,b.buffer);
      if(b.capacity<b.arr.length){gl.bufferData(AB,b.arr.byteLength,gl.DYNAMIC_DRAW);b.capacity=b.arr.length}
      gl.bufferSubData(AB,0,b.arr,0,b.count*16);
    }
  }
  function batches(isDepth){
    for(const b of all)if(b.count&&(!isDepth||b!==meshes.plane)){
      gl.bindVertexArray(b.vao);gl.drawArraysInstanced(gl.TRIANGLES,0,b.num,b.count);
    }
    gl.bindVertexArray(null);
  }
  const vp=(eye,right,up,forward,sx,sy,a,b,ortho=false)=>new Float32Array([
    right[0]*sx,up[0]*sy,forward[0]*a,ortho?0:forward[0],
    right[1]*sx,up[1]*sy,forward[1]*a,ortho?0:forward[1],
    right[2]*sx,up[2]*sy,forward[2]*a,ortho?0:forward[2],
    -dot(eye,right)*sx,-dot(eye,up)*sy,b-dot(eye,forward)*a,ortho?1:-dot(eye,forward)
  ]);
  const chaff=makeChaff(gl);
  let bw=0,bh=0;
  const sunF=norm([.619,-.45,.643]),sunR=norm(cross(sunF,[0,1,0])),sunU=cross(sunR,sunF);
  function render(town,s,cam,opts){
    const {eye,aim,fov}=cam, {w,h,flash,time,quality:q,rain,pulses}=opts;
    if(bw!==w||bh!==h){resize(w,h);bw=w;bh=h}
    const fwd=norm(minus(aim,eye)),right=norm(cross(fwd,[0,1,0])),up=cross(right,fwd);
    const ty=Math.tan(fov*Math.PI/360),tx=ty*w/h;
    const near=eye[1]<6?.2:Math.min(3,eye[1]*.018+.32),far=6000;
    const matrix=vp(eye,right,up,fwd,1/tx,1/ty,(far+near)/(far-near),-2*far*near/(far-near));
    const ray=new Float32Array([...right.map(x=>x*tx),...up.map(x=>x*ty),...fwd]);
    const span=130+s.radius*3.2;
    const sun=vp([s.x,15,s.z],sunR,sunU,sunF,1/span,1/span,1/800,0,true);
    for(let b of all)b.count=0;
    put('plane',0,0,0,12000,1,12000,0,0,0,0,-1);
    const drawRange= q<.25?770:q<.6?1110:1550;
    function visible(x,z,r=2){
      const dx=x-eye[0],dz=z-eye[2],dist2=dx*dx+dz*dz;
      if(dist2>(drawRange+r)*(drawRange+r)&&r<9)return false;
      const ahead=dx*fwd[0]+dz*fwd[2]-eye[1]*fwd[1];
      return Math.abs(dx*right[0]+dz*right[2])<=Math.max(0,ahead)*tx+2*r+60 && ahead>-r-60 || Math.abs(s.x-x)<span&&Math.abs(s.z-z)<span;
    }
    for(let a of town.scenery)if(visible(a[1],a[3],Math.max(a[4],a[6])))put(...a);
    s.draw(put,visible);
    upload();
    if(dirty){
      gl.activeTexture(gl.TEXTURE1);gl.bindTexture(T,scarMap);gl.texImage2D(T,0,gl.RGBA,gl.RGBA,U8,scars);dirty=false;
    }
    function bind({p,loc:l}){
      gl.useProgram(p);
      if(l.uEye)gl.uniform3fv(l.uEye,eye);
      if(l.uStorm)gl.uniform2f(l.uStorm,s.x,s.z);
      if(l.uVel)gl.uniform2f(l.uVel,s.vx,s.vz);
      for(const [k,v] of Object.entries({uNoise:0,uTrack:1,uShadow:2,uScene:3,uDepth:4}))if(l[k])gl.uniform1i(l[k],v);
      for(const [k,v] of Object.entries({uQuality:q,uTime:time,uLevel:s.level,uFlash:flash,uRadius:s.radius,uBurst:s.burst,uNear:near,uFar:far,uRain:rain}))if(l[k])gl.uniform1f(l[k],v);
      return l;
    }
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(true);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);
    if(q>.06){
      gl.bindFramebuffer(FB,shadowFb);gl.viewport(0,0,SH,SH);gl.clear(gl.DEPTH_BUFFER_BIT);
      const l=bind(sunDepth);gl.uniformMatrix4fv(l.uVP,false,sun);
      gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.3,1);batches(true);gl.disable(gl.POLYGON_OFFSET_FILL);
    }
    gl.bindFramebuffer(FB,mainFb);gl.viewport(0,0,w,h);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const l=bind(opaque);gl.uniformMatrix4fv(l.uVP,false,matrix);gl.uniformMatrix4fv(l.uSun,false,sun);batches(false);
    chaff(matrix,s,q,flash);
    gl.bindFramebuffer(FB,null);gl.disable(gl.DEPTH_TEST);
    const u=bind(resolve);
    gl.uniformMatrix3fv(u.uRay,false,ray);
    gl.uniform2f(u.uRes,w,h);
    gl.uniform4fv(u["uPulse[0]"],pulses);
    gl.drawArrays(gl.TRIANGLES,0,3);
    return all.reduce((a,m)=>a+m.count,0);
  }
  return {render,track,clear};
};
