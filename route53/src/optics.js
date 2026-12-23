// Scene and history are RGBA16F where supported. On portable WebGL 2
// use sqrt(linear radiance / 8), keeping extra precision in the shadows.
function makeOptics(gl,program,tex,common,quad,hdr){
  const fb=gl.FRAMEBUFFER,target=gl.TEXTURE_2D;
  const screen=common+`
    in vec2 uv;
    uniform vec2 uRes;
    uniform sampler2D uImage,uGlow;
    vec3 unpackLight(vec3 c){return c*c*3.;}
    vec3 imageAt(vec2 p){return unpackLight(texture(uImage,p).rgb);}
  `;
  const extract=program(quad,screen+`
    // Soft knee preserves the hue of lit windows in the clipped cores.
    vec3 readHighlight(vec2 p){return decodeScene(texture(uImage,p).rgb);}
    vec3 highlight(vec2 p){
      vec3 c=uFilm>.5?readHighlight(p):imageAt(p);
      if(uFilm>.5){
        float y=dot(c,vec3(.32,.54,.14));
        return c*(smoothstep(.28-uNight*.18,1.18,y)/(.74+.29*y));
      }
      float y=max(c.x,max(c.y,c.z));
      float m=smoothstep(.55-uNight*.16,1.24,y);
      return c*m/(.75+y*.5);
    }
    void main(){
      vec2 s=1./uRes;
      vec3 l=highlight(uv+s)+highlight(uv-s)+highlight(uv+vec2(s.x,-s.y))+highlight(uv+vec2(-s.x,s.y));
      outC=vec4(l*.25,1.);
    }`);
  const blur=program(quad,screen+`
    uniform vec2 uAxis;
    vec3 pairAt(float d){
      vec2 o=uAxis*d;
      return texture(uGlow,uv+o).rgb+texture(uGlow,uv-o).rgb;
    }
    void main(){
      vec3 c=texture(uGlow,uv).rgb*.20;
      c+=pairAt(1.4)*.224+pairAt(3.3)*.113+pairAt(6.2)*.047+pairAt(10.3)*.016;
      outC=vec4(c,1.);
    }`);
  const finish=program(quad,screen+`
    uniform mat3 uRay;
    uniform sampler2D uHot;
    const vec3 luma=vec3(.265,.62,.115);
    // Carry the same sky, funnel and lights into broken road reflections.
    // Reflect the sightline about the local water plane, then reproject it.
    vec3 pavement(vec3 c,float wet){
      vec3 r=uRay*vec3(uv*2.-1.,1.);
      float angle=-normalize(r).y;
      if(angle<.001||angle>.85)return c;
      r.y=-r.y;
      vec2 a=vec2(dot(r,uRay[0])/dot(uRay[0],uRay[0]),dot(r,uRay[1])/dot(uRay[1],uRay[1]));
      vec2 p=.5+.5*a/max(.05,dot(r,uRay[2]));
      float coverage=smoothstep(.0,.135,min(min(p.x,1.-p.x),1.-p.y));
      if(coverage<.001)return c;
      vec2 ripple=texture(uNoise,gl_FragCoord.xy*vec2(.14,2.88)/256.).rg-.5;
      p+=ripple*vec2(.011,.058)*smoothstep(.0,.22,angle);
      vec2 off=vec2(.001,.005);
      vec3 reflection=imageAt(p)*.4+(imageAt(p-off)+imageAt(p+off))*.30;
      reflection+=texture(uGlow,p).rgb*.65;
      return mix(c,reflection*vec3(.88,.91,1.),wet*coverage*.81);
    }
    // Work in the encoded space for edge detection so hard highlights
    // don't pull the neighbouring dark pixels too far toward white.
    vec3 soften(vec3 c){
      vec2 s=1./uRes;
      vec3 n=texture(uImage,uv+vec2(0,s.y)).rgb;
      vec3 e=texture(uImage,uv+vec2(s.x,0)).rgb;
      vec3 w=texture(uImage,uv-vec2(s.x,0)).rgb;
      vec3 b=texture(uImage,uv-vec2(0,s.y)).rgb;
      vec3 avg=(n+b+w+e)*.25;
      vec2 grad=vec2(dot(n-b,luma),dot(w-e,luma));
      float strength=abs(dot(c-avg,luma));
      float blend=.48*smoothstep(.026,.14,strength);
      if(strength<.026)return c;
      vec2 dir=grad/(.019+max(abs(grad.x),abs(grad.y)));
      vec3 edge=.5*(texture(uImage,uv+s*dir*.64).rgb+texture(uImage,uv-s*dir*.64).rgb);
      return mix(c,mix(avg,edge,.56),blend);
    }
    vec3 film(vec3 v){
      vec3 tail=max(vec3(0.),v-.74);
      return min(v,.74)+tail/(1.+tail*3.43);
    }
    void main(){
      vec4 src=texture(uImage,uv);
      vec3 c=unpackLight(soften(src.rgb));
      if(src.a>.012)c=pavement(c,src.a);
      vec3 halo=texture(uGlow,uv).rgb;
      vec2 s=vec2(1.0,0.)/uRes;
      vec3 streak=texture(uHot,uv).rgb*.14;
      for(int i=1;i<=3;i++){
        vec2 dx=s*(float(i)*float(i)*4.4);
        streak+=(texture(uHot,uv+dx).rgb+texture(uHot,uv-dx).rgb)*(.077/float(i));
      }
      float dark=1.-smoothstep(.15,.93,dot(c,luma));
      c+=(halo*(.25+uNight*.74)+streak*(.285+uNight*.75))*(.55+.59*dark);
      vec2 v=uv-.5;
      c*=1.055-.49*dot(v,v);
      c+=vec3(.002,.009,.014)*dark;
      c=mix(vec3(dot(c,luma)),c,1.055-uNight*.072);
      c=(c-.23)*(1.073-uNight*.036)+.23;
      c+=uNight*vec3(.012,.01,.018);
      c=film(c);
      c+=(texture(uNoise,gl_FragCoord.xy/256.).r-.5)*.012;
      outC=vec4(c,1.);
    }`);
  const resolve=program(quad,screen+reconstructGLSL);
  const grade=program(quad,screen+printGLSL);
  const slots=[7,8,9,10,16,17].map(unit=>({unit,tex:tex(unit),fbo:gl.createFramebuffer()}));
  function allocate(t,w,h,wide=false){
    if(t.w===w&&t.h===h&&t.wide===wide)return;
    t.w=w;t.h=h;t.wide=wide;
    gl.bindFramebuffer(fb,t.fbo);gl.activeTexture(gl.TEXTURE0+t.unit);
    gl.bindTexture(target,t.tex);
    gl.texImage2D(target,0,wide?gl.RGBA16F:gl.RGBA8,w,h,0,gl.RGBA,wide?gl.HALF_FLOAT:gl.UNSIGNED_BYTE,null);
    gl.framebufferTexture2D(fb,gl.COLOR_ATTACHMENT0,target,t.tex,0);
    if(gl.checkFramebufferStatus(fb)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Camera buffer unavailable');
  }
  function begin(w,h,film,temporal){
    allocate(slots[0],w,h,film&&hdr);
    for(let i=1;i<4;i++)allocate(slots[i],Math.ceil(w/4),Math.ceil(h/4));
    if(film){
      allocate(slots[4],w,h,hdr);
      allocate(slots[5],temporal?w:1,temporal?h:1,hdr);
    }
    gl.bindFramebuffer(fb,slots[0].fbo);gl.viewport(0,0,w,h);
  }
  function end(bind,ray,frame){
    const [full,hot,xBlur,glow,history,prev]=slots;
    let input=full;
    function pass(prog,dst,source,dx=0,dy=0){
      gl.bindFramebuffer(fb,dst?dst.fbo:null);gl.viewport(0,0,dst?dst.w:full.w,dst?dst.h:full.h);
      const l=bind(prog);
      if(l.uImage)gl.uniform1i(l.uImage,input.unit);
      if(l.uGlow)gl.uniform1i(l.uGlow,source.unit);
      if(l.uHot)gl.uniform1i(l.uHot,hot.unit);
      if(l.uAxis)gl.uniform2f(l.uAxis,dx/hot.w,dy/hot.h);
      if(l.uRay)gl.uniformMatrix3fv(l.uRay,false,ray);
      if(l.uHistory)gl.uniform1i(l.uHistory,prev.unit);
      if(l.uHistoryWeight)gl.uniform1f(l.uHistoryWeight,frame.reuse?.786:0);
      if(l.uSteady)gl.uniform1f(l.uSteady,+frame.reuse);
      if(l.uShutter)gl.uniform1f(l.uShutter,frame.reuse&&frame.blur&&frame.dt>0?Math.min(.45,.0067/frame.dt):0);
      if(l.uJitter)gl.uniform2f(l.uJitter,frame.jx,frame.jy);
      if(l.uJitterShift)gl.uniform2f(l.uJitterShift,frame.dJx,frame.dJy);
      gl.drawArrays(gl.TRIANGLES,0,3);
    }
    if(frame.film){
      pass(resolve,history);
      input=history;
      if(frame.temporal){slots[4]=prev;slots[5]=history}
    }
    pass(extract,hot);
    pass(blur,xBlur,hot,1,0);
    pass(blur,glow,xBlur,0,.92);
    pass(frame.film?grade:finish,null,glow);
  }
  return {begin,end};
}
