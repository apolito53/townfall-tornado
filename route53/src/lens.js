// The history is linear light plus log camera depth. Keep its color before
// bloom, shutter integration, grain and tone mapping, so none feed back.
const lensGLSL=`
  uniform sampler2D uMotion,uDepth;
  uniform mat3 uRay;
  uniform mat4 uPrev;
  uniform vec2 uJitter;
  uniform float uNear,uFar,uHistoryWeight,uShutter;
  const vec3 weights=vec3(.2126,.7152,.0722);
  vec2 pixelVelocity(vec2 st){
    vec2 m=(texture(uMotion,st).rg*255.-128.)/126.;
    return m*abs(m)*96.;
  }
  float rangeZ(vec2 p){
    return uNear*uFar/(uFar-(uFar-uNear)*texture(uDepth,p).r);
  }
  vec3 readColor(vec2 p){return decodeScene(texture(uImage,p).rgb);}
`;

const reconstructGLSL=lensGLSL+`
  uniform sampler2D uHistory;
  // March the reflected ray in projected coordinates using perspective-
  // correct differences. Thin poles need bisection at the first depth crossing.
  vec3 reflectRoad(vec3 c,float wet,vec3 r,float depth){
    float angle=-normalize(r).y;
    if(angle<.007||angle>.86||depth>430.)return c;
    vec2 road=uEye.xz+depth*r.xz;
    vec3 v=vec3(r.x,-r.y,r.z);
    float k=dot(v,uRay[2]);
    if(k<.085)return c;
    vec2 d=vec2(dot(v,uRay[0])/dot(uRay[0],uRay[0]),dot(v,uRay[1])/dot(uRay[1],uRay[1]));
    vec2 endpoint=.5+.5*(d/k+uJitter);
    vec2 line=endpoint-uv;
    float hit=0.,m=0.,last=.015;
    vec2 p=endpoint;
    // The volume has no opaque depth. Intersect the plane through its axis
    // to anchor its reflection near the shoulder behind the traffic.
    vec2 offset=uStorm-road;
    float tStorm=dot(offset,r.xz)/max(.01,dot(r.xz,r.xz));
    if(tStorm>0.&&length(offset-r.xz*tStorm)<uRadius*2.4+90.)
      p=uv+line*(k*tStorm/(depth+k*tStorm));
    int steps=uQuality>.57?15:7;
    for(int i=0;i<15;i++){
      if(i>=steps)break;
      float f=(float(i)+1.)/float(steps);
      m=.03+f*(1.26-.30*f);
      vec2 q=uv+m*line;
      if(any(lessThan(q,vec2(.0)))||any(greaterThan(q,vec2(1.))))break;
      float sampleZ=rangeZ(q);
      float z=depth/(1.-m);
      if(sampleZ<z-.018&&sampleZ>depth-.13){
        for(int j=0;j<4;j++){
          float mid=(last+m)*.5;
          float probe=rangeZ(uv+mid*line);
          if(probe<depth/(1.-mid)&&probe>depth-.17)m=mid;else last=mid;
        }
        vec2 h=uv+m*line;
        float tap=rangeZ(h);
        float dz=abs(depth/(1.-m)-tap);
        hit=1.-smoothstep(.24+tap*.071,.67+tap*.37,dz);
        p=mix(p,h,hit);
        break;
      }
      last=m;
    }
    float coverage=smoothstep(0.,.056,min(min(p.x,1.-p.x),min(p.y,1.-p.y)));
    if(coverage<.002)return c;
    // Ripples have a fixed position in the county. Longer reflections break
    // into wider streaks while the base of a post remains pinned to its feet.
    vec2 wave=textureLod(uNoise,road*vec2(4.2,21.)/256.,0.).xy-.5;
    vec2 grooves=textureLod(uNoise,road*vec2(.78,5.3)/256.,0.).zw-.5;
    float width=mix(.52,.79,1.-wet)*smoothstep(.002,.16,angle)*clamp(length(uv-p)*6.,.04,1.);
    if(depth<36.&&wet>.38&&uQuality>.57){
      // Small concentric impacts, tied to fixed points on the road surface.
      vec2 cell=road*1.48;
      vec3 impact=textureLod(uNoise,(floor(cell)+.5)/256.,0.).xyz;
      float age=fract(uTime*1.65+impact.z);
      vec2 delta=fract(cell)-(.29+.42*impact.xy);
      float ring=length(delta)-age*.31;
      float envelope=(1.-smoothstep(.009,.064,abs(ring)))*(1.-age);
      wave+=delta*sin(95.*ring)*envelope*9.;
    }
    p+=(wave+.43*grooves)*vec2(.009,.055)*width;
    vec2 off=vec2(.001,.007)*width;
    vec3 refl=readColor(p)*.54+(readColor(p-off)+readColor(p+off))*.23;
    float fresnel=.021+.979*pow(max(.0,1.-angle),5.);
    float film=clamp(wet*(.54+.49*fresnel),.0,.92)*coverage;
    film*=1.-smoothstep(160.,420.,depth);
    return mix(c,refl*vec3(.83,.92,1.),film);
  }
  vec3 toYCoCg(vec3 c){return vec3(.25*(c.r+c.b)+.5*c.g,.5*(c.r-c.b),.5*c.g-.25*(c.r+c.b));}
  vec3 toRGB(vec3 a){return vec3(a.x+a.y-a.z,a.x+a.z,a.x-a.y-a.z);}
  void main(){
    vec4 source=texture(uImage,uv);
    vec3 c=decodeScene(source.rgb);
    vec3 ray=uRay*vec3(uv*2.-1.,1.);
    float depth=rangeZ(uv);
    if(source.a>.019)c=reflectRoad(c,source.a,ray,depth);
    vec2 texel=1./uRes;
    vec3 col=sqrt(max(c,vec3(0.)));
    float depthCode=log2(1.+depth)/13.;
    if(uHistoryWeight>.0){
      vec4 clip=uPrev*vec4(uEye+ray*depth,1.);
      vec2 flow=pixelVelocity(uv);
      vec2 prior=uv-flow*texel;
      // Sky has only camera rotation. A missing vector is also possible
      // for a grass blade, where camera reprojection is the better estimate.
      if(depth>5000.||max(abs(flow.x),abs(flow.y))>94.)prior=.5+.5*clip.xy/max(.02,clip.w);
      if(clip.w>.0&&all(greaterThan(prior,texel))&&all(lessThan(prior,1.-texel))){
        vec4 prev=texture(uHistory,prior);
        float disagree=abs(prev.a-log2(1.+clip.w)/13.);
        float valid=1.-smoothstep(.0032,.014,disagree);
        vec3 old=sqrt(decodeScene(prev.rgb));
        // Clamp in luminance/chroma space, in the local pixel footprint.
        vec3 center=toYCoCg(col),lo=center,hi=center;
        for(int i=0;i<4;i++){
          vec2 d=i==0?vec2(1,0):i==1?vec2(-1,0):i==2?vec2(0,-1):vec2(0,1);
          vec3 tap=toYCoCg(sqrt(readColor(uv+texel*d)));
          lo=min(lo,tap);hi=max(hi,tap);
        }
        vec3 margin=.032*(hi-lo)+vec3(.004,.002,.002);
        vec3 history=toRGB(clamp(toYCoCg(old),lo-margin,hi+margin));
        float mismatch=abs(dot(old-col,weights));
        float reactive=1.-.81*smoothstep(.044,.27,mismatch);
        float weight=valid*reactive*uHistoryWeight*mix(1.,.6,smoothstep(1.,25.,length(flow)));
        // The view-independent sky has no tracking for dust or condensation.
        if(depth>5000.)weight*=.71;
        if(source.a>.05)weight*=.78;
        col=mix(col,history,weight);
      }
    }
    outC=vec4(encodeScene(col*col),depthCode);
  }`;

const printGLSL=lensGLSL+`
  uniform sampler2D uHot;
  uniform float uSteady;
  uniform vec2 uJitterShift;
  vec3 develop(vec3 light){
    // A toe, an almost linear middle in exposure and a soft shoulder.
    vec3 x=max(vec3(0.),light);
    vec3 mapped=x*(2.03*x+.385)/(x*(2.05*x+1.06)+.407);
    return sqrt(max(mapped,vec3(0.)));
  }
  void main(){
    vec4 center=texture(uImage,uv);
    vec3 c=decodeScene(center.rgb);
    vec2 px=1./uRes;
    vec3 n=readColor(uv+vec2(.0,px.y)),s=readColor(uv-vec2(.0,px.y));
    vec3 w=readColor(uv-vec2(px.x,.0)),e=readColor(uv+vec2(px.x,.0));
    vec3 avg=.25*(n+s+w+e);
    float edge=abs(dot(sqrt(c)-sqrt(avg),weights));
    if(uSteady>.5)c=max(c*.82,c+clamp(c-avg,-.13,.13)*.115);
    else c=mix(c,avg,.21*smoothstep(.045,.26,edge));
    if(uShutter>.0){
      vec2 vel=pixelVelocity(uv)-uJitterShift*uRes*.5;
      float speed=length(vel);
      if(speed>1.12&&speed<94.&&center.a<.925){
        vec2 travel=vel*min(uShutter,6.5/speed)*px;
        vec3 accum=c;
        float amount=1.;
        for(int i=-2;i<=2;i++){
          if(i==0)continue;
          vec2 at=uv+float(i)*.4*travel;
          vec4 other=texture(uImage,at);
          float gate=1.-smoothstep(.003,.026,abs(center.a-other.a));
          float weight=gate*(1.-.21*abs(float(i)));
          accum+=decodeScene(other.rgb)*weight;
          amount+=weight;
        }
        c=mix(c,accum/amount,.74*smoothstep(1.12,6.,speed));
      }
    }
    // Soft halation and a faint horizontal glare limited to hot sources.
    vec3 bloom=texture(uGlow,uv).rgb;
    vec3 streak=texture(uHot,uv).rgb*.18;
    for(int i=1;i<=3;i++){
      vec2 d=vec2(float(i*i)*4.5*px.x,0.);
      streak+=(texture(uHot,uv+d).rgb+texture(uHot,uv-d).rgb)*(.068/float(i));
    }
    c+=(.135+.16*uNight)*bloom+(.075+.117*uNight)*streak;
    vec2 v=uv-.5;
    c*=1.104-.65*dot(v,v);
    c*=mix(vec3(1.045,1.007,.979),vec3(1.,1.04,1.055),uNight);
    vec3 color=develop(c);
    color=mix(vec3(dot(color,weights)),color,1.064-.12*uNight);
    color=(color-.21)*1.068+.21;
    color+=vec3(.0,.008,.018)*(1.-smoothstep(.02,.49,dot(color,weights)));
    color+=(texture(uNoise,gl_FragCoord.xy/256.).r-.5)*.008;
    outC=vec4(color,1.);
  }`;
