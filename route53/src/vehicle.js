// Cab and driver use the same camera, depth buffer and temporal history as
// the rest of the county. Vertex positions stay in local metres until draw.
function makeVehicle(gl,program,tex,common){
  const vertex=`#version 300 es
    precision highp float;
    layout(location=0) in vec3 point;
    layout(location=1) in vec3 normal;
    layout(location=2) in vec4 paint;
    layout(location=3) in vec2 uv;
    uniform mat3 frame,priorFrame,joint,lastJoint;
    uniform mat4 projection,uPrev;
    uniform vec3 at,oldAt,offset,oldOffset;
    out vec3 N,P,L;
    out vec4 color,prior;
    out vec2 st;
    void main(){
      L=offset+joint*point;
      P=at+frame*L;
      N=frame*joint*normal;
      st=uv;
      color=paint;
      prior=uPrev*vec4(oldAt+priorFrame*(oldOffset+lastJoint*point),1.);
      gl_Position=projection*vec4(P,1.);
    }`;
  const material=program(vertex,common+`
    in vec3 N,P,L;
    in vec4 color,prior;
    in vec2 st;
    layout(location=1) out vec4 outMotion;
    uniform vec2 uRes;
    uniform sampler2D instruments,radar,rear;
    uniform vec3 back;
    const vec3 sun=vec3(-.568,.13,-.818);
    void main(){
      vec2 shift=gl_FragCoord.xy-(.5+.5*prior.xy/max(.01,prior.w))*uRes;
      vec2 speed=sign(shift)*sqrt(min(abs(shift)/96.,vec2(1.)));
      outMotion=vec4((128.+speed*126.)/255.,0.,1.);
      vec3 v=normalize(uEye-P),n=normalize(N);
      if(dot(n,v)<0.)n=-n;
      vec3 refl=reflect(-v,n);
      float sky=.5+.5*n.y;
      float facing=max(dot(n,sun),0.);
      float edge=pow(clamp(1.-dot(v,n),0.,1.),3.);
      float roofShade=smoothstep(1.75,2.36,L.y)*(1.-smoothstep(.82,1.1,abs(L.x)));
      float occlusion=(.52+.48*smoothstep(.67,1.57,L.y))*(1.-.37*roofShade);
      float paint=step(.34,color.r-color.b);
      float grain=texture(uNoise,(L.xy+L.z*vec2(.72,1.17))*2.2).x-.5;
      vec3 env=mix(vec3(.62,.56,.54),vec3(1.04,1.19,1.33),sky);
      env+=vec3(1.,.64,.26)*(facing*(.61+.47*paint)+.18*smoothstep(.2,.86,-L.x));
      env=mix(env,vec3(.28,.38,.58)*(.65+sky*.67),uNight);
      env+=vec3(.98,1.13,1.4)*uFlash*(.56+.56*sky);
      vec3 c=color.rgb*env*occlusion*(1.+grain*.15);
      // Grazing window light, dashboard spill and the narrow rolled edges of trim.
      float lobe=pow(max(0.,dot(refl,sun)),36.);
      c+=(vec3(.37,.52,.68)*(.075+.17*edge)*smoothstep(-.1,.82,refl.y)
        +vec3(1.,.67,.29)*lobe*.36)*(1.-.71*uNight);
      c+=vec3(.07,.12,.15)*edge;
      c+=vec3(.03,.14,.135)*uNight/(1.+18.*dot(L-vec3(-.2,1.53,-.77),L-vec3(-.2,1.53,-.77)));
      if(color.a>0.)c=mix(c,color.rgb*max(1.,color.a),min(1.,color.a));
      if(color.a< -2.5){
        vec3 display=color.a< -3.5?texture(radar,st).rgb:texture(instruments,st).rgb;
        c=display*(1.15-.13*uNight)+vec3(.017,.027,.036)*(1.+edge);
      }else if(color.a< -1.5){
        // Sample different fields of view on the convex door mirrors.
        vec3 ray=vec3(dot(refl,vec3(back.z,0.,-back.x)),refl.y,dot(refl,back));
        float side=step(1.,abs(L.x));
        vec2 tap=ray.xy/max(.22,ray.z);
        tap.x+=sign(L.x)*side*.15;
        tap.y-=.046;
        vec2 coords=.5+tap*vec2(.641,1.603);
        vec3 image=texture(rear,clamp(coords,vec2(.002),vec2(.998))).rgb;
        c=mix(vec3(.10,.19,.25),image,.85*smoothstep(.15,.7,ray.z))+.035;
      }
      outC=vec4(uFilm>.5?encodeScene(c*c):sqrt(max(c,vec3(0.))/3.),1.);
    }`);
  // Transparent panes are shaded over the sky and tornado after the volume
  // pass. Test against the opaque depth texture so drops stay on the glass.
  const glass=program(vertex,common+`
    in vec3 N,P,L;
    in vec4 color;
    uniform sampler2D uDepth;
    uniform float phase,dry,inside,quiet;
    float cleared(vec2 p){
      float angle=atan(p.y,p.x);
      if(angle<.03||angle>1.46||length(p)<.228||length(p)>.872)return 0.;
      float pass=acos(clamp(1.-2.*(angle-.03)/1.43,-1.,1.))/6.283185;
      float since=phase>=1.-pass?phase-1.+pass:phase>=pass?phase-pass:phase+pass;
      return 1.-smoothstep(.0,.39,since+dry);
    }
    void main(){
      float depth=texelFetch(uDepth,ivec2(gl_FragCoord.xy),0).r;
      if(gl_FragCoord.z>depth)discard;
      vec3 n=normalize(N),v=normalize(uEye-P),r=reflect(-v,n);
      float grazing=1.-abs(dot(n,v));
      float roof=step(2.38,L.y),front=step(.5,color.r);
      vec3 sky=mix(vec3(.55,.67,.76),vec3(.10,.22,.35),smoothstep(-.1,.5,r.y));
      vec3 c=mix(sky,vec3(.045,.13,.19),inside*.58+.25*roof);
      c=c*(1.-uNight*.74)+uFlash*vec3(.36,.44,.54);
      float opacity=mix(.19+.33*grazing,.032+.093*grazing,inside)+.13*roof;
      if(inside>.5&&quiet<.5){
        vec2 pane=roof>.5?L.xz:vec2(color.g>.5?L.z:L.x,(L.y-1.43)*1.1194);
        vec2 q=pane*26.;
        vec4 seed=textureLod(uNoise,(floor(q)+.5)/256.,0.);
        float t=fract(uTime*(.14+.082*seed.w)+seed.z);
        vec2 d=fract(q)-(.17+.66*seed.xy);
        d.y+=smoothstep(.61,1.,t)*.22;
        d.y*=.83;
        float size=(.034+.111*seed.w)*smoothstep(0.,.18,t)*(1.-smoothstep(.84,1.,t));
        if(front>.5){
          vec2 blade=pane-vec2(0.,.044);
          size*=1.-max(cleared(blade+vec2(.927,0.)),cleared(blade+vec2(.023,0.)));
        }
        vec2 h=d/max(.003,size);
        float bead=(1.-smoothstep(.48,1.,dot(h,h)))*smoothstep(.03,.10,size);
        float highlight=1.-smoothstep(.06,.59,length(h-vec2(-.26,.38)));
        c=mix(c,vec3(.018,.039,.064)+vec3(.84,.94,1.)*highlight,bead);
        opacity+=bead*.37;
      }
      vec3 rgb=uFilm>.5?encodeScene(c*c):uQuality>.06?sqrt(c/3.):c;
      outC=vec4(rgb,min(.93,opacity));
    }`);
  const instruments=makeCluster(),gauges=tex(18),screen=tex(19);
  const target=gl.TEXTURE_2D,ab=gl.ARRAY_BUFFER;
  function upload(unit,t,image){
    gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(target,t);
    gl.texImage2D(target,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    gl.generateMipmap(target);
    gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  }
  const m=coachwork();
  function mesh(build){
    const vao=gl.createVertexArray(),buffer=gl.createBuffer();
    gl.bindVertexArray(vao);gl.bindBuffer(ab,buffer);
    for(let i=0;i<4;i++){
      gl.vertexAttribPointer(i,[3,3,4,2][i],gl.FLOAT,false,48,[0,12,24,40][i]);
      gl.enableVertexAttribArray(i);
    }
    m.reset();build(m);
    const data=m.vertices();
    gl.bufferData(ab,data,gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return {vao,count:data.length/12};
  }
  const body=mesh(m=>{buildCabin(m);buildDash(m);buildJacket(m)});
  const head=mesh(buildOccupant),wheel=mesh(buildSteering),blade=mesh(buildWiper);
  const sleeves=[0,1,2,3].map(i=>mesh(m=>buildSleeve(m,i)));
  const panes=mesh(m=>{
    for(const [base,top,front] of [[-1.405,-.94,true],[1.13,.96,false]]){
      m.quad([-1.055,1.43,base],[1.055,1.43,base],[.985,2.355,top],[-.985,2.355,top],front?0xff0000:0);
    }
    for(const s of [-1,1])m.quad([s*1.055,1.43,-1.405],[s*1.055,1.43,1.13],[s*.985,2.355,.96],[s*.985,2.355,-.94],0x00ff00);
    m.quad([-.785,2.389,-.57],[.785,2.389,-.57],[.785,2.389,.62],[-.785,2.389,.62],0);
  });
  const zero=[0,0,0],identity=[1,0,0,0,1,0,0,0,1];
  function rotate(tilt,turn){
    const c=Math.cos(tilt),s=Math.sin(tilt),a=Math.cos(turn),b=Math.sin(turn);
    return [a,b*c,b*s, -b,a*c,a*s, 0,-s,c];
  }
  let last,scan;
  function pose(opts){
    const {rig,quiet}=opts;
    const wiper=quiet?0:rig.wiper%1;
    return {...truckFrame(rig,quiet),wiper,arms:driverPose(rig.steer),
      wheel:rotate(STEERING.tilt,-rig.steer*STEERING.lock),
      blade:rotate(Math.atan2(.465,.925),.03+.715*(1.-Math.cos(wiper*2*Math.PI)))};
  }
  return function vehicle(opts,matrix,bind,reuse){
    const {rig,night,radar}=opts,current=pose(opts),before=reuse&&last?last:current;
    last=current;
    if(instruments.update(rig,night))upload(18,gauges,instruments.canvas);
    if(scan!==radar.revision){upload(19,screen,radar.map);scan=radar.revision}
    function start(shader){
      const l=bind(shader);
      gl.uniformMatrix4fv(l.projection,false,matrix);
      gl.uniformMatrix3fv(l.frame,false,current.axes);
      gl.uniform3fv(l.at,current.origin);
      return l;
    }
    function draw(l,batch,at=zero,joint=identity,prior=identity,oldAt=at){
      gl.uniformMatrix3fv(l.joint,false,joint);
      if(l.lastJoint)gl.uniformMatrix3fv(l.lastJoint,false,prior);
      gl.uniform3fv(l.offset,at);
      if(l.oldOffset)gl.uniform3fv(l.oldOffset,oldAt);
      gl.bindVertexArray(batch.vao);gl.drawArrays(gl.TRIANGLES,0,batch.count);
    }
    const l=start(material);
    gl.uniform1i(l.instruments,18);gl.uniform1i(l.radar,19);gl.uniform1i(l.rear,22);
    gl.uniform3f(l.back,-Math.sin(rig.heading),0,Math.cos(rig.heading));
    gl.uniformMatrix3fv(l.priorFrame,false,before.axes);gl.uniform3fv(l.oldAt,before.origin);
    draw(l,body);if(!opts.inside)draw(l,head);
    draw(l,wheel,STEERING.center,current.wheel,before.wheel);
    for(let i=0;i<sleeves.length;i++){
      const arm=current.arms[i],old=before.arms[i];
      draw(l,sleeves[i],arm.offset,arm.joint,old.joint,old.offset);
    }
    for(const x of [-.927,-.023])draw(l,blade,[x,1.485,-1.41],current.blade,before.blade);
    gl.bindVertexArray(null);
    return ()=>{
      const l=start(glass);
      gl.uniform1f(l.phase,current.wiper);gl.uniform1f(l.dry,rig.dryTime);
      gl.uniform1f(l.inside,+opts.inside);gl.uniform1f(l.quiet,+opts.quiet);
      gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ZERO,gl.ONE);
      draw(l,panes);
      gl.disable(gl.BLEND);gl.bindVertexArray(null);
    };
  };
}
