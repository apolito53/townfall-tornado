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
  const hdr=!!gl.getExtension('EXT_color_buffer_float');
  const flow=tex(15,gl.NEAREST);
  let film=false, temporal=false, allocatedHDR=false, hasMotion=false,prev=null,seq=0;
  const sceneColor=tex(3), sceneDepth=tex(4,gl.NEAREST), mainFb=gl.createFramebuffer();
  function resize(w,h){
    if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
    gl.bindFramebuffer(FB,mainFb);
    gl.activeTexture(gl.TEXTURE3);gl.bindTexture(T,sceneColor);
    allocatedHDR=film&&hdr;
    gl.texImage2D(T,0,allocatedHDR?gl.RGBA16F:gl.RGBA8,w,h,0,gl.RGBA,allocatedHDR?gl.HALF_FLOAT:U8,null);
    gl.activeTexture(gl.TEXTURE0+15);gl.bindTexture(T,flow);
    gl.texImage2D(T,0,gl.RGBA8,temporal?w:1,temporal?h:1,0,gl.RGBA,U8,null);
    gl.framebufferTexture2D(FB,gl.COLOR_ATTACHMENT1,T,temporal?flow:null,0);
    hasMotion=temporal;prev=null;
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
  layout(location=7) in vec3 velocity;
  layout(location=8) in vec3 spin;
  uniform float uFilm,uDt;
  uniform mat4 uPrev;
  out vec4 prevClip;
  out vec2 mapUV;
  flat out vec3 tangent;
  uniform mat4 uVP;
  uniform mat4 uSun;
  out vec3 pos;
  out vec3 normal;
  out vec4 paint;
  flat out float material;
  out vec3 sh;
  uniform vec2 uStorm;
  uniform float uTime,uRadius;
  out vec3 local,metres;
  out vec2 card;
  flat out vec3 dimensions;
  void main(){
    mat3 rot=mat3(xAxis,yAxis,cross(xAxis,yAxis));
    pos=rot*(v*size)+at;
    normal=normalize(rot*n);
    material=floor((col.w+1.5)*.25);
    paint=vec4(col.rgb,col.w-material*4.);
    local=v;metres=v*size;dimensions=size;
    if(material==4.||material==15.){
      vec2 toCore=uStorm-at.xz;
      float speed=clamp(uRadius*1.9/(length(toCore)+.01),.1,1.);
      vec2 bend=mat2(.54,.84,-.84,.54)*normalize(toCore+vec2(.001));
      float phase=uTime*(1.75+speed)+dot(at.xz,vec2(.13,.27));
      pos.xz+=(bend*speed+vec2(.14,.04))*(v.y+.5)*size.y*(.21+.093*sin(phase));
    }
    if(material==15.){
      int id=gl_VertexID%6;
      card=vec2(id==0||id==3||id==5?-1.:1.,id<2||id==3?-1.:1.);
    }else card=vec2(0.);
    sh=(uSun*vec4(pos,1.)).xyz*0.5+0.5;
    vec3 un=normalize(n/max(abs(size),vec3(.0001)));
    if(uFilm>.5)normal=rot*un;
    vec3 U=abs(un.x)>.86||material==7.&&abs(un.z)<.8?vec3(0,0,1):vec3(1,0,0);
    U=normalize(U-dot(U,un)*un);
    tangent=rot*U;
    mapUV=vec2(dot(metres,U),dot(metres,cross(un,U)));
    vec3 prior=pos-uDt*(velocity+cross(spin,pos-at));
    prevClip=uPrev*vec4(prior,1.);
    gl_Position=uVP*vec4(pos,1.);
  }`;
  const common=`#version 300 es
  precision highp float;
  precision highp sampler2D;
  uniform vec3 uEye;
  uniform vec2 uStorm,uVel;
  uniform sampler2D uNoise;
  uniform float uRadius,uLevel,uFlash,uTime,uQuality,uBurst,uNight;
  uniform float uFilm,uHalf;
  layout(location=0) out vec4 outC;
  vec3 encodeScene(vec3 c){c=max(vec3(0.),c);return uHalf>.5?c:sqrt(c*.125);}
  vec3 decodeScene(vec3 c){return uHalf>.5?c:c*c*8.;}
  float rn(vec2 p){return texture(uNoise,p/256.).x;}
  `;
  const sunDepth=program(vsrc,`#version 300 es
  precision highp float;
  void main(){}`);
  const opaque=program(vsrc,common+finishGLSL);
  const lightPools=makeGroundLights(gl,program);
  const quad=`#version 300 es
    out vec2 uv;
    void main(){uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(uv*2.-1.,0.,1.);}`;
  const radiance=makeRadiance(gl,program,tex,common,quad,hdr);
  const optics=makeOptics(gl,program,tex,common,quad,hdr);
  const resolve=program(quad,common+`
    uniform mat3 uRay;
    uniform sampler2D uScene,uDepth;
    uniform vec2 uRes;
    uniform float uNear,uFar,uRain,uInside;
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
      if(uFilm>.5){
        float aa=clamp(1.34*scale/uRes.y,.14,.46);
        float streak=1.-smoothstep(.0,aa,abs(f.x-a.x));
        return streak*smoothstep(.78,1.,a.y)*(1.-smoothstep(.0,.19+.20*a.x,abs(f.y-.5)));
      }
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
    float viewZ(vec2 p){
      float d=texture(uDepth,p).r;
      return uNear*uFar/(uFar-(uFar-uNear)*d);
    }
    // Paired taps cancel the slope of an unoccluded wall. Reject contours
    // beyond a metre or two so the horizon never grows a black outline.
    float contact(vec2 p,float z){
      if(z>305.||uQuality<.58)return 1.;
      float px=clamp(uRes.y*.68/z,1.28,13.);
      float span=clamp(z*.014,.31,1.65);
      float occ=0.;
      vec2 a=vec2(.91,.41);
      for(int i=0;i<4;i++){
        vec2 d=a*(px*(.45+.26*float(i)))/uRes;
        vec2 gap=z-vec2(viewZ(p+d),viewZ(p-d));
        vec2 weight=1.-smoothstep(vec2(span),vec2(span*2.5),abs(gap));
        vec2 near=clamp((gap-.018)/span,-1.,1.)*weight;
        occ+=max(0.,near.x+near.y);
        a=mat2(.707,.707,-.707,.707)*a;
      }
      return 1.-.46*clamp(occ*.42,0.,1.)*(1.-smoothstep(172.,305.,z));
    }
    // Approximate extinction from the mean altitude along the sightline.
    // Denser curtains wash out the far county on the rainy side only.
    vec3 atmosphere(vec3 c,vec3 p,vec3 rd,float d){
      float alt=max(0.,.5*(uEye.y+p.y));
      float base=exp(-alt*.006);
      float back=max(0.,dot(rd,sDisk));
      float gold=pow(back,9.)*(1.-uNight);
      vec3 mist=horizon(rd);
      mist=mist*mist*mix(vec3(.86,.98,1.08),vec3(1.12,1.055,.95),gold);
      float curtain=smoothstep(.22,.86,rd.x)*smoothstep(150.,750.,d);
      float t=max(0.,d-22.)*(.00053+.00073*base+.00073*curtain);
      vec3 haze=1.-exp(-t*vec3(.86,.94,1.04));
      haze=max(haze,vec3(smoothstep(1200.,3110.,d)));
      return mix(c,mist,haze);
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
      float wet=0.;
      if(z>=1.){
        c=sky(uEye,rd);
        if(uFilm>.5){c=max(c,vec3(0.));c*=c;}
        d=6000.;
      } else {
        vec4 scene=texture(uScene,pixel);
        c=scene.rgb*scene.rgb*3.;
        wet=1.-scene.a;
        vec3 pt=uEye+rd*d;
        vec3 mist=horizon(rd);
        float amount=1.-exp(-max(0.,d-33.)*.00118);
        amount=max(amount,smoothstep(1220.,3300.,d));
        if(uFilm>.5){
          c=decodeScene(scene.rgb)*contact(pixel,d/length(raw));
          c=atmosphere(c,pt,rd,d);
        }else c=mix(c,mist,amount);
        for(int i=0;i<4;i++){
          vec4 pulse=uPulse[i];
          vec3 q=pulse.xyz-uEye;
          float along=clamp(dot(rd,q),0.,d);
          vec3 sep=rd*along-q;
          c+=vec3(.40,.97,1.)*pulse.w*102./(22.+dot(sep,sep));
        }
      }
      vec4 plume=tornado(uEye,rd,d);
      if(uFilm>.5){
        // The volume integrates premultiplied artist-space colors.
        vec3 v=plume.rgb/max(.001,plume.a);
        c=mix(c,v*v,plume.a);
      }else c=c*(1.-plume.a)+plume.rgb;
      vec2 sc=gl_FragCoord.xy/uRes.y;
      if(uRain>0.1&&(uInside<.5||d>2.)){
        float gain=uFilm>.5?.119+.51*sqrt(min(1.,c.g))+.17*uFlash:1.;
        c+=vec3(.63,.74,.86)*gain*uRain*(.086*drizzle(sc,164.,8.)+.061*drizzle(sc,278.,11.));
      }
      if(uFilm>.5){
        outC=vec4(encodeScene(c+bead.z*.43),wet*(1.-plume.a));
        return;
      }
      if(uQuality>.06){
        outC=vec4(sqrt(max(vec3(.0),(c+bead.z)/3.)),wet*(1.-plume.a));
        return;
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
    const motion=gl.createBuffer();gl.bindBuffer(AB,motion);
    for(let i=0;i<2;i++){
      gl.vertexAttribPointer(7+i,3,F,false,24,i*12);
      gl.vertexAttribDivisor(7+i,1);
    }
    meshes[name]={vao,buffer,motion,stream:new Float32Array(cap*6),motionSize:0,count:0,capacity:0,num:verts.length/6,arr:new Float32Array(cap*16)};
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
  primitive('cabin',f=>{
    const p=(x,y,z)=>[x*(y>0?.92:1),y,z*(y>0?.74:1)];
    for(const i of [-1,1]){
      f(p(-1,-1,i),p(1,-1,i),p(1,1,i),p(-1,1,i));
      f(p(i,-1,-1),p(i,-1,1),p(i,1,1),p(i,1,-1));
      f(p(-1,i,-1),p(1,i,-1),p(1,i,1),p(-1,i,1));
    }
  },512);
  primitive('crown',f=>{
    const ring=(i,y,r)=>{
      const t=i%7,a=t*2*Math.PI/7+y*.6;
      r*=.99+.12*Math.sin(t*21+y*7);
      return [r*Math.cos(a),y+.12*Math.cos(t*3+y*5),r*Math.sin(a)];
    };
    for(let i=0;i<7;i++){
      let a=ring(i,-.58,.73),b=ring(i+1,-.58,.73);
      f([-.08,-1,0],a,b);
      for(const y of [.03,.66]){
        const r=y>.5?.65:1,c=ring(i,y,r),d=ring(i+1,y,r);
        f(a,b,c);f(c,b,d);a=c;b=d;
      }
      f(a,b,[.085,1,-.09]);
    }
  },4096);
  // Near-tree silhouettes get a sparse, perforated layer of sprigs.
  // Phyllotaxis distributes the clusters without visible latitude rings.
  primitive('sprigs',f=>{
    for(let i=0;i<39;i++){
      const t=i*2.39996,y=(i+.45)/19.5-1,r=Math.sqrt(1-y*y);
      const c=Math.cos(t),s=Math.sin(t),len=.91+.066*Math.sin(t*1.4);
      const point=(x,z)=>[c*(r*len-y*z)-s*x,y*len+z*r,s*(r*len-y*z)+c*x];
      f(point(-.36,-.34),point(.36,-.34),point(.35,.43),point(-.35,.43));
    }
  },512);
  let cameraX=0,cameraZ=0,leafRange=0;
  const all=Object.values(meshes);
  function put(shape,x,y,z,w,h,d,color,ry=0,rx=0,rz=0,glow=0,role=null,mat=0){
    if(shape==='crown'&&(x-cameraX)**2+(z-cameraZ)**2<leafRange)
      put('sprigs',x,y,z,w,h,d,color,ry,rx,rz,0,role,15);
    const b=meshes[shape], i=b.count++*16;
    if(i===b.arr.length){let n=new Float32Array(i*2);n.set(b.arr);b.arr=n}
    if(temporal){
      const j=(b.count-1)*6;
      if(j>=b.stream.length){const bigger=new Float32Array(j*2);bigger.set(b.stream);b.stream=bigger}
      const v=b.stream;
      if(role&&typeof role==='object'){
        const wx=role.wx||0,wy=role.wy||0,wz=role.wz||0;
        const dx=role.parts?x-role.x:0,dy=role.parts?y-role.y:0,dz=role.parts?z-role.z:0;
        v[j]=(role.vx||0)+wy*dz-wz*dy;
        v[j+1]=(role.vy||0)+wz*dx-wx*dz;
        v[j+2]=(role.vz||0)+wx*dy-wy*dx;
        v[j+3]=wx;v[j+4]=wy;v[j+5]=wz;
      }else v[j]=v[j+1]=v[j+2]=v[j+3]=v[j+4]=v[j+5]=0;
    }
    const a=b.arr;
    a[i]=x;a[i+1]=y;a[i+2]=z;a[i+3]=w;a[i+4]=h;a[i+5]=d;
    const cy=Math.cos(ry),sy=Math.sin(ry),cx=Math.cos(rx),sx=Math.sin(rx),cz=Math.cos(rz),sz=Math.sin(rz);
    a[i+6]=cy*cz;a[i+7]=sz;a[i+8]=-sy*cz;
    a[i+9]=-cy*sz*cx+sy*sx;a[i+10]=cz*cx;a[i+11]=sy*sz*cx+cy*sx;
    a[i+12]=((color>>16)&255)/255;a[i+13]=((color>>8)&255)/255;a[i+14]=(color&255)/255;a[i+15]=glow+mat*4;
  }
  function powerLines(s,eye,visible,q){
    // Wind bows the spans. A tripped feeder drops at the failing end.
    for(const a of s.objects){
      if(a.utilityNext==null || !visible(a.x,a.z,90))continue;
      const b=s.objects[a.utilityNext];
      const dist=Math.hypot(eye[0]-a.x,eye[2]-a.z,eye[1]);
      if(dist>200+370*q)continue;
      const da=a.destroyed?s.time-a.failedAt:0,db=b.destroyed?s.time-b.failedAt:0;
      const fall=Math.max(da,db);
      if(fall>=1.4)continue;
      const pitch=Math.min(1,3*s.radius/(10+Math.hypot(s.x-a.x,s.z-a.z)));
      const swing=pitch*Math.sin(s.time*3.3+a.phase)*1.3;
      const n=dist>220?3:7,thick=(.041+dist*.00167)*Math.min(1,2.4-fall*1.7);
      for(let k=0;k<2;k++){
        const [x,y,z]=a.contacts[k],[X,Y,Z]=b.contacts[k];
        const dx=X-x,dz=Z-z,l=Math.hypot(dx,dz);
        let px=x+y*a.leanX,py=Math.max(0,y-7*da*da),pz=z+y*a.leanZ;
        for(let i=1;i<=n;i++){
          const t=i/n,u=1-t,curve=4*t*u;
          const nx=x+dx*t+y*(u*a.leanX+t*b.leanX)-dz/l*swing*curve;
          const ny=Math.max(.1,y-curve*(l*.032+pitch*.3)-7*(da*da*u+db*db*t));
          const nz=z+dz*t+y*(u*a.leanZ+t*b.leanZ)+dx/l*swing*curve;
          const len=Math.hypot(nx-px,ny-py,nz-pz);
          put('box',(px+nx)*.5,(py+ny)*.5,(pz+nz)*.5,thick,thick,len+.01,dist<95?0x24272c:0x444b55,
            Math.atan2(nx-px,nz-pz),-Math.asin((ny-py)/len));
          px=nx;py=ny;pz=nz;
        }
      }
    }
  }
  function upload(){
    for(const b of all)if(b.count){
      gl.bindBuffer(AB,b.buffer);
      if(b.capacity<b.arr.length){gl.bufferData(AB,b.arr.byteLength,gl.DYNAMIC_DRAW);b.capacity=b.arr.length}
      gl.bufferSubData(AB,0,b.arr,0,b.count*16);
      if(temporal){
        gl.bindBuffer(AB,b.motion);
        if(b.motionSize<b.stream.length){gl.bufferData(AB,b.stream.byteLength,gl.DYNAMIC_DRAW);b.motionSize=b.stream.length}
        gl.bufferSubData(AB,0,b.stream,0,b.count*6);
      }
      if(b.moving!==temporal){
        gl.bindVertexArray(b.vao);
        for(let i=7;i<=8;i++)if(temporal)gl.enableVertexAttribArray(i);else gl.disableVertexAttribArray(i);
        b.moving=temporal;
      }
    }
  }
  function batches(isDepth){
    for(const b of all)if(b.count&&(!isDepth||b!==meshes.plane&&b!==meshes.sprigs)){
      // Roads are thin, coplanar layers sorted bottom-up. Resolve them in
      // paint order instead of relying on sub-centimetre depth precision.
      if(b===meshes.plane)gl.depthFunc(gl.ALWAYS);
      gl.bindVertexArray(b.vao);gl.drawArraysInstanced(gl.TRIANGLES,0,b.num,b.count);
      if(b===meshes.plane)gl.depthFunc(gl.LEQUAL);
    }
    gl.bindVertexArray(null);
  }
  const vp=(eye,right,up,forward,sx,sy,a,b,ortho=false)=>new Float32Array([
    right[0]*sx,up[0]*sy,forward[0]*a,ortho?0:forward[0],
    right[1]*sx,up[1]*sy,forward[1]*a,ortho?0:forward[1],
    right[2]*sx,up[2]*sy,forward[2]*a,ortho?0:forward[2],
    -dot(eye,right)*sx,-dot(eye,up)*sy,b-dot(eye,forward)*a,ortho?1:-dot(eye,forward)
  ]);
  const grass=makePrairie(gl,program),chaff=makeChaff(gl);
  let bw=0,bh=0,lastTown=null,scenery=[],vehicle=null,mirrors=null;
  const sunF=norm([.60,-.388,.695]),sunR=norm(cross(sunF,[0,1,0])),sunU=cross(sunR,sunF);
  // One low-resolution rear camera feeds all three pieces of mirror glass.
  // Draw from the tailgate to keep the bed out of the wide side-mirror view.
  // Reuse the county geometry and storm shaders, without a second simulation,
  // history buffer, shadow pass or post-processing chain.
  function rearView(){
    const w=320,h=128,raw=gl.createFramebuffer(),view=gl.createFramebuffer();
    function target(fbo,unit,depth=false){
      gl.bindFramebuffer(FB,fbo);const t=tex(unit,depth?gl.NEAREST:gl.LINEAR);
      gl.texImage2D(T,0,depth?gl.DEPTH_COMPONENT24:gl.RGBA8,w,h,0,depth?DEP:gl.RGBA,depth?gl.UNSIGNED_INT:U8,null);
      gl.framebufferTexture2D(FB,depth?gl.DEPTH_ATTACHMENT:gl.COLOR_ATTACHMENT0,T,t,0);
    }
    target(raw,20);target(raw,21,true);target(view,22);
    let last=null;
    return (opts,bind,sun)=>{
      const {rig,time,night,flash}=opts;
      if(!opts.inside)return;
      if(last&&last.rig===rig&&time>=last.time&&time-last.time<(opts.quality>.25?.078:.15)
        &&Math.abs(last.night-night)<.1&&Math.abs(last.flash-flash)<.2)return;
      last={rig,time,night,flash};
      const c=Math.cos(rig.heading),s=Math.sin(rig.heading),back=[-s,0,c],right=[c,0,s];
      const eye=[rig.x-3.15*s,1.92,rig.z+3.15*c];
      const near=.23,far=6000;
      const mat=vp(eye,right,[0,1,0],back,1/.78,1/.312,(far+near)/(far-near),-2*far*near/(far-near));
      function rearUniforms(shader){
        const l=bind(shader);
        gl.uniform3fv(l.uEye,eye);gl.uniform2f(l.uRes,w,h);
        gl.uniform1f(l.uQuality,0);gl.uniform1f(l.uFilm,0);
        return l;
      }
      gl.bindFramebuffer(FB,raw);gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      const surface=rearUniforms(opaque);
      gl.uniformMatrix4fv(surface.uVP,false,mat);gl.uniformMatrix4fv(surface.uSun,false,sun);
      batches(false);
      gl.bindFramebuffer(FB,view);gl.disable(gl.DEPTH_TEST);
      const l=rearUniforms(resolve);
      gl.uniform1f(l.uNear,near);gl.uniform1f(l.uInside,0);gl.uniform1f(l.uRain,0);
      gl.uniformMatrix3fv(l.uRay,false,[c*.78,0,s*.78,0,.312,0,...back]);
      gl.uniform1i(l.uScene,20);gl.uniform1i(l.uDepth,21);
      gl.uniform4fv(l['uPulse[0]'],opts.pulses);gl.drawArrays(gl.TRIANGLES,0,3);
      gl.enable(gl.DEPTH_TEST);
    };
  }
  function render(town,s,cam,opts){
    const {eye,aim,fov}=cam, {w,h,flash,time,quality:q,rain,pulses}=opts;
    film=!opts.legacy&&q>.06;
    temporal=film&&q>.57&&!opts.still;
    if(bw!==w||bh!==h||allocatedHDR!==(film&&hdr)||temporal!==hasMotion){resize(w,h);bw=w;bh=h}
    const fwd=norm(minus(aim,eye)),right=norm(cross(fwd,[0,1,0])),up=cross(right,fwd);
    if(cam.roll){
      const c=Math.cos(cam.roll),s=Math.sin(cam.roll);
      for(let i=0;i<3;i++){
        const r=right[i];
        right[i]=r*c-up[i]*s;up[i]=up[i]*c+r*s;
      }
    }
    const ty=Math.tan(fov*Math.PI/360),tx=ty*w/h;
    const near=opts.inside?.085:eye[1]<6?.2:Math.min(3,eye[1]*.018+.32),far=6000;
    const matrix=vp(eye,right,up,fwd,1/tx,1/ty,(far+near)/(far-near),-2*far*near/(far-near));
    const ray=new Float32Array([...right.map(x=>x*tx),...up.map(x=>x*ty),...fwd]);
    // Subpixel offsets must be applied to the view rays as well as geometry.
    // Never reuse history after an orbit cut, restart, lightning or a new view.
    const dt=prev?time-prev.time:0;
    const reuse=!!(prev&&temporal&&prev.sim===s&&dt>=0&&dt<=.115&&Math.abs(flash-prev.flash)<.16
      &&Math.abs((opts.night||0)-prev.night)<.095&&dot(prev.fwd,fwd)>.984
      &&Math.abs(prev.fov-fov)<3&&Math.hypot(...minus(eye,prev.eye))<26&&prev.chase===opts.chase&&prev.inside===opts.inside);
    if(!reuse)seq=0;
    const phase=seq++%8;
    const jx=reuse?([0,-.25,.25,-.375,.125,-.125,.375,-.4375][phase])*2/w:0;
    const jy=reuse?([-.1667,.1667,-.3889,-.0556,.2778,-.2778,.0556,.3889][phase])*2/h:0;
    for(let i=0;i<16;i+=4){
      matrix[i]+=jx*matrix[i+3];
      matrix[i+1]+=jy*matrix[i+3];
    }
    for(let i=0;i<3;i++)ray[i+6]-=jx*ray[i]+jy*ray[i+3];
    const oldMatrix=reuse?prev.matrix:matrix;
    const dJx=reuse?jx-prev.jx:0,dJy=reuse?jy-prev.jy:0;
    const span=130+s.radius*3.2;
    const sun=vp([s.x,15,s.z],sunR,sunU,sunF,1/span,1/span,1/800,0,true);
    // Keep stationary roofs on the same shadow texel as the camera moves.
    if(film){sun[12]=Math.round(sun[12]*1024)/1024;sun[13]=Math.round(sun[13]*1024)/1024}
    for(let b of all)b.count=0;
    // A single 12 km triangle loses precision at grazing angles on some GPUs.
    for(let x=-5600;x<=5600;x+=800)for(let z=-5600;z<=5600;z+=800)
      put('plane',x,0,z,800,1,800,0,0,0,0,-1);
    const drawRange= q<.25?770:q<.6?1110:1550;
    const rearX=opts.inside?-Math.sin(opts.rig.heading):0,rearZ=opts.inside?Math.cos(opts.rig.heading):0;
    function visible(x,z,r=2,object){
      // Only the truck camera needs a clear line all the way to the bed.
      // At low altitude the scout can brush through a single tree crown.
      if(opts.drone&&object?.kind==='tree'&&eye[1]<object.height+.5&&
         (x-eye[0])**2+(z-eye[2])**2<(object.r+.4)**2)return false;
      if(opts.rig&&!opts.drone&&object?.kind==='tree'){
        const dx=opts.rig.x-eye[0],dz=opts.rig.z-eye[2];
        const t=Math.min(1,Math.max(0,((x-eye[0])*dx+(z-eye[2])*dz)/(dx*dx+dz*dz+.001)));
        const miss=(x-eye[0]-dx*t)**2+(z-eye[2]-dz*t)**2;
        if(miss<(object.r*.97+.39)**2)return false;
      }
      const dx=x-eye[0],dz=z-eye[2],dist2=dx*dx+dz*dz;
      if(opts.inside&&dist2<(240+r)**2&&Math.abs(dx*rearZ-dz*rearX)<.78*(dx*rearX+dz*rearZ)+2*r)return true;
      if(dist2>(drawRange+r)*(drawRange+r)&&r<9)return false;
      const ahead=dx*fwd[0]+dz*fwd[2]-eye[1]*fwd[1];
      return Math.abs(dx*right[0]-eye[1]*right[1]+dz*right[2])<=Math.max(0,ahead)*tx+2*r+60 && ahead>-r-60 || Math.abs(s.x-x)<span&&Math.abs(s.z-z)<span;
    }
    if(town!==lastTown){lastTown=town;scenery=town.scenery.slice().sort((a,b)=>a[2]-b[2])}
    for(let a of scenery)if(visible(a[1],a[3],Math.max(a[4],a[6])))put(...a);
    cameraX=eye[0];cameraZ=eye[2];leafRange=q>.25&&eye[1]<90?(87+52*q)**2:0;
    const detailSq=(135+175*q)**2;
    s.draw(put,visible,(x,z)=>(x-eye[0])**2+(z-eye[2])**2<detailSq);
    powerLines(s,eye,visible,q);
    if(opts.rig)drawRig(put,opts.rig,opts.quiet);
    upload();
    if(dirty){
      gl.activeTexture(gl.TEXTURE1);gl.bindTexture(T,scarMap);gl.texImage2D(T,0,gl.RGBA,gl.RGBA,U8,scars);dirty=false;
    }
    function bind({p,loc:l}){
      gl.useProgram(p);
      if(l.uEye)gl.uniform3fv(l.uEye,eye);
      if(l.uStorm)gl.uniform2f(l.uStorm,s.x,s.z);
      if(l.uVel)gl.uniform2f(l.uVel,s.vx,s.vz);
      for(const [k,v] of Object.entries({uNoise:0,uTrack:1,uShadow:2,uScene:3,uDepth:4,uPool:5,uDome:13,uFinish:14,uMotion:15}))if(l[k])gl.uniform1i(l[k],v);
      for(const [k,v] of Object.entries({uFilm:+film,uHalf:+(film&&hdr),uDt:reuse?dt:0,uNight:opts.night||0,uQuality:q,uTime:time,uLevel:s.level,uFlash:flash,uRadius:s.radius,uBurst:s.burst,uNear:near,uFar:far,uRain:rain}))if(l[k])gl.uniform1f(l[k],v);
      if(l.uPrev)gl.uniformMatrix4fv(l.uPrev,false,oldMatrix);
      if(l.uRes)gl.uniform2f(l.uRes,w,h);
      return l;
    }
    if(film)radiance(bind,opts,s,eye);
    lightPools(s,visible,pulses,opts.rig);
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(true);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);
    if(q>.06){
      gl.bindFramebuffer(FB,shadowFb);gl.viewport(0,0,SH,SH);gl.clear(gl.DEPTH_BUFFER_BIT);
      const l=bind(sunDepth);gl.uniformMatrix4fv(l.uVP,false,sun);
      gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.3,1);batches(true);gl.disable(gl.POLYGON_OFFSET_FILL);
    }
    if(opts.rig){
      mirrors??=rearView();
      mirrors(opts,bind,sun);
    }
    gl.bindFramebuffer(FB,mainFb);gl.viewport(0,0,w,h);
    if(temporal)gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const l=bind(opaque);gl.uniformMatrix4fv(l.uVP,false,matrix);gl.uniformMatrix4fv(l.uSun,false,sun);batches(false);
    let glass;
    if(opts.rig){
      vehicle??=makeVehicle(gl,program,tex,common);
      glass=vehicle(opts,matrix,bind,reuse);
    }
    if(temporal)gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    grass(town,s,matrix,sun,eye,opts,film,hdr);
    chaff(matrix,s,q,flash,film,hdr,opts.night||0);
    gl.bindFramebuffer(FB,null);gl.disable(gl.DEPTH_TEST);
    if(q>.06)optics.begin(w,h,film,temporal);
    const u=bind(resolve);
    gl.uniform1f(u.uInside,opts.inside?1:0);
    gl.uniformMatrix3fv(u.uRay,false,ray);
    gl.uniform2f(u.uRes,w,h);
    gl.uniform4fv(u["uPulse[0]"],pulses);
    gl.drawArrays(gl.TRIANGLES,0,3);
    if(glass)glass();
    if(q>.06)optics.end(bind,ray,{film,temporal,reuse,dt,jx,jy,dJx,dJy,blur:opts.blur!==false});
    prev=temporal?{matrix,jx,jy,time,flash,sim:s,fov,eye:eye.slice(),fwd,night:opts.night||0,chase:opts.chase,inside:opts.inside}:null;
    return all.reduce((a,m)=>a+m.count,0);
  }
  return {render,track,clear};
};
