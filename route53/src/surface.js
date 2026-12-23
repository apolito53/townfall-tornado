// Materials use local metres on moving parts, so they stay attached when
// a wall, car or shed is torn out of the landscape. The county noise tile
// is shared by the ground, clouds, ripple patterns and damage scar.
const finishGLSL=imageLightGLSL+`
    in vec2 mapUV;
    flat in vec3 tangent;
    in vec4 prevClip;
    uniform vec2 uRes;
    layout(location=1) out vec4 outMotion;
    uniform sampler2D uShadow,uTrack,uPool;
    in vec3 pos,normal,sh,local,metres;
    in vec2 card;
    in vec4 paint;
    flat in float material;
    flat in vec3 dimensions;
    const vec3 light=vec3(-.619,.45,-.643);
    const vec3 disk=vec3(-.568,.09,-.818);
    float sat(float v){return clamp(v,0.,1.);}
    float grit(vec2 p){return textureLod(uNoise,(p+.5)/256.,0.).x;}
    // A periodic seam with a gradual fade below the pixel footprint.
    float seam(float x,float width){
      float f=max(.001,fwidth(x));
      return (1.-smoothstep(width-f*.55,width+f*.55,abs(fract(x+.5)-.5)))*(1.-smoothstep(.23,.95,f));
    }
    vec3 field(vec2 p){
      vec2 q=mat2(.999,.034,-.034,.999)*p;
      vec2 grid=vec2(140.,205.);
      vec2 cell=floor((q+42.)/grid);
      vec3 pick=textureLod(uNoise,(cell+0.5)/256.,0.).rgb;
      vec2 border=abs(fract((q+42.)/grid)-.5)*grid;
      float hedge=1.-smoothstep(.2,2.7,min(grid.x*.5-border.x,grid.y*.5-border.y));
      float wheat=smoothstep(.36,.8,pick.g);
      float rows=mix(q.x,q.y,step(.5,pick.b));
      float mask=smoothstep(0.,85.,max(max(-p.x-240.,p.x-165.),max(-p.y-277.,p.y-411.)));
      mask*=smoothstep(37.,90.,length(p-vec2(19.,463.)));
      float row=sin(rows*2.7)*.061*(1.-smoothstep(.08,1.8,fwidth(rows)));
      row+=.031*sin(rows*.38)+.019*sin(rows*1.33);
      row-=.17*seam((abs(mod(rows+12.,24.)-12.)-1.)/24.,.012);
      vec3 crop=mix(vec3(.31,.422,.176),vec3(.745,.539,.218),wheat)*(.82+pick.r*.31+row-hedge*.39);
      vec3 turf=mix(vec3(.31,.425,.19),vec3(.53,.55,.29),grit(p*.017))*(.98+row*.46);
      return mix(turf,crop,mask);
    }
    float crownNoise(vec3 p){
      vec2 u=p.xz+floor(p.y)*vec2(13.,37.);
      return mix(grit(u),grit(u+vec2(13.,37.)),fract(p.y));
    }
    float sunShadow(float direct){
      if(uQuality<.06||any(greaterThan(abs(sh-.5),vec3(.5))))return 1.;
      float z=sh.z-.00016-.00037*(1.-direct);
      vec2 f=fract(sh.xy*2048.-.5);
      vec2 p=sh.xy-f/2048.;
      vec2 h=vec2(1./2048.,0.);
      float a=step(z,texture(uShadow,p).r);
      float b=step(z,texture(uShadow,p+h.xy).r);
      float c=step(z,texture(uShadow,p+h.yx).r);
      float dd=step(z,texture(uShadow,p+h.xx).r);
      float pen=mix(mix(a,b,f.x),mix(c,dd,f.x),f.y);
      if(uFilm>.5&&uQuality>.57&&pen>.0&&pen<1.){
        vec2 o=h.xx*1.23;
        float b0=step(z,texture(uShadow,sh.xy+o.xy).r)+step(z,texture(uShadow,sh.xy-o.xy).r);
        float b1=step(z,texture(uShadow,sh.xy+vec2(o.x,-o.y)).r)+step(z,texture(uShadow,sh.xy-vec2(o.x,-o.y)).r);
        pen=mix(pen,.25*(b0+b1),.37);
      }
      return mix(pen,1.,smoothstep(.38,.5,max(abs(sh.x-.5),abs(sh.y-.5))));
    }
    vec3 skylight(vec3 r){
      float gold=pow(max(dot(r,disk),0.),6.);
      vec3 dusk=mix(vec3(.41,.53,.67),vec3(1.21,.75,.36),gold);
      vec3 moon=mix(vec3(.095,.18,.32),vec3(.32,.49,.81),gold);
      vec3 sky=mix(dusk,moon,uNight);
      float m=smoothstep(-.12,.04,r.y);
      return sky*(.08+.92*m)*(1.-smoothstep(.1,1.,r.y)*.66);
    }
    void main(){
      vec3 P=pos;
      vec3 N=normalize(normal);
      vec3 eye=uEye-P;
      float d=length(eye);
      vec3 V=eye/max(.01,d);
      vec3 color=paint.rgb;
      float glow=max(0.,paint.a);
      int mat=int(material);
      float near=1.-smoothstep(30.,210.,d);
      vec2 xy=P.xz;
      vec2 uv=vec2(dimensions.z>dimensions.x?metres.z:metres.x,metres.y);
      float dist=length(xy-uStorm)/max(1.,uRadius);
      vec2 s=xy*.0028+uTime*vec2(.021,-.014);
      float deck=.64+.52*grit(s)+.18*grit(s*3.);
      float natural=deck*(.37+.63*smoothstep(.36,3.25,dist));
      float ao=mix(.68,1.,smoothstep(-.5,.37,local.y));
      vec3 env=vec3(0.);
      float spec=.038,shiny=28.,wet=0.;
      bool ground=P.y<.17 && N.y>.7;
      // Encode motion in pixels. A signed root curve keeps the subpixel range
      // precise without requiring another floating point render target.
      vec2 shift=gl_FragCoord.xy-(.5+.5*prevClip.xy/max(.01,prevClip.w))*uRes;
      vec2 speed=sign(shift)*sqrt(min(abs(shift)/96.,vec2(1.)));
      outMotion=vec4((128.+speed*126.)/255.,0.,1.);
      vec2 coord=ground?xy:mapUV;
      int layer=paint.a<-.5?2:mat;
      if(mat==10)coord*=vec2(.53,.625);
      else if(mat==8)coord*=vec2(.39,.475);
      else if(mat==7)coord*=vec2(.41,.31);
      else if(mat==5)coord*=vec2(.6,.34);
      else coord*=ground?.54:.81;
      vec4 nr=vec4(.5,.5,.64,.5);
      if(uFilm>.5)nr=texture(uFinish,vec3(coord,float(layer)));
      vec4 pools=vec4(0.);
      if(P.y<14.)pools=texture(uPool,xy/2048.+.5)*(1.-smoothstep(970.,1020.,max(abs(xy.x),abs(xy.y))));
      if(ground){
        ao=1.-.68*pools.a;
        vec2 drift=textureLod(uNoise,xy/2700.,0.).rg-.5;
        float scar=texture(uTrack,(xy+drift*7.)/2400.+.5).r;
        float n=grit(xy*.21);
        float grain=grit(xy*1.47);
        float tiny=grit(xy*12.89);
        float fine=(grain-.5)*.24+(tiny-.5)*.33*near;
        if(paint.a<-.5 || mat==2){
          color=paint.a<-.5?field(xy):color;
          vec2 gust=xy-uStorm;
          float wave=grit(xy*vec2(.091,.19)-uTime*vec2(1.31,.5))-.5;
          float fold=grit(xy*.044+vec2(-.22*uTime,.39*uTime))-.5;
          float patches=grit(xy*.035)-.5;
          vec3 earth=vec3(.45,.345,.197)*(.76+.4*grain);
          color=mix(color,earth,smoothstep(.77,1.05,n+.31*patches+.12*fold)*.7);
          color*=1.+fine+.22*(n-.5)+.29*patches+wave*.18+fold*.19;
          spec=.026+.025*wave;
        }else if(mat==1 || mat==3 || mat==13){
          // Wet patches keep a dry rim. Double wheel tracks darken the lane.
          float low=grit(xy*.061);
          float puddle=smoothstep(.49,.69,.53*n+low*.37+grain*.10+tiny*.066);
          float tar=mat==3?.34:mat==13?.42:1.;
          if(mat==1){
            float lane=abs(dimensions.x>dimensions.z?metres.z:metres.x);
            float track=abs(abs(lane-.24*min(dimensions.x,dimensions.z))-.93);
            color*=.78-.14*(1.-smoothstep(.05,.58,track));
            color*=1.-.21*seam(lane/4.+(n-.5)*.025,.006);
          }
          if(mat==3)color*=.85-.16*max(seam(xy.x*.26,.012),seam(xy.y*.26,.012));
          color*=(.96+fine+.3*(n-.5)+.18*(low-.5))*(1.-.3*puddle);
          float ripples=(.85+.24*grain+.32*(tiny-.5)*near);
          float fresnel=pow(1.-sat(V.y),3.);
          if(uFilm>.5){
            // The painted lines break up reflections without punching through the puddle.
            tar=mat==3?.36:mat==13?.59:1.;
            puddle=smoothstep(.49,.64,.53*n+low*.37+grain*.10+tiny*.066);
            color*=1.+.24*(nr.a-.5);
            ripples=.92+.12*grain+.13*(tiny-.5)*near;
          }
          wet=tar*(.08+.32*puddle+.32*fresnel+.21*fresnel*puddle)*ripples;
          if(uFilm>.5){
            wet=tar*(.035+.39*puddle+.179*fresnel+.38*fresnel*puddle)*ripples;
          }else env=skylight(reflect(-V,N))*wet*.30;
          spec=(.16+.21*puddle)*tar*ripples;shiny=40.;
        }
        color=mix(color,vec3(.24,.153,.092)*(.42+.92*grain+.44*n),smoothstep(.025,.83,scar)*.94);
        wet*=1.-.93*scar;
      }else if(mat==4 || mat==15){
        float tuft=crownNoise(metres*1.63);
        float leaf=crownNoise(metres*5.26);
        float blade=grit((metres.xy+metres.z*.86)*11.);
        if(mat==15){
          if(.43*dot(card,card)+.73*leaf+.38*blade+.25*tuft>.98)discard;
          N=normalize(local);
        }
        vec3 outward=normalize(local+vec3(.004,.03,.005));
        N=normalize(mix(N,outward,.71)+vec3(tuft-.5,leaf-.5,.5-blade)*.97);
        float rim=1.-abs(dot(N,V));
        if(uQuality>.25 && rim>.34 && near>.18 && tuft*.43+leaf*.57<rim*.52-.06)discard;
        float dapples=.33+.51*tuft+.38*leaf+.33*blade;
        color*=dapples*(.82+.27*local.y);
        ao=.62+.36*smoothstep(-.4,.25,local.y);
        spec=.017;
        env=color*vec3(.9,.72,.36)*smoothstep(.0,.89,dot(-V,disk))*(.32+rim)*.39*(1.-uNight);
      }else if(mat==6 || mat==14){
        vec3 r=reflect(-V,N);
        vec3 sky=skylight(r);
        float width=max(dimensions.x,dimensions.z);
        float split=seam((uv.x/width+.5)*max(1.,round(width/1.93)),.03);
        if(width<3.8)split=0.;
        float pane=grit(vec2(floor(uv.x*.53),floor(uv.y*.5))+floor(P.xz*.03));
        float blinds=1.-.20*seam(uv.y*6.,.12);
        glow*=blinds*(.7+.55*pane)*(1.-split);
        // Office bands are separate rooms. Cut their circuit as soon as
        // the block loses power or a pane detaches from its frame.
        if(mat==6 && width>5. && paint.a>=0.){
          vec2 room=vec2(floor((uv.x/width+.5)*round(width/1.93)),
            floor(pos.y-metres.y+.5)+floor(width*14.));
          vec2 lamp=textureLod(uNoise,(room+.5)/256.,0.).gb;
          float lit=smoothstep(.72,.81,lamp.x);
          vec3 bulb=mix(vec3(.95,.49,.18),vec3(.42,.73,1.),step(.68,lamp.y));
          float power=lit*(.35+.73*lamp.y)*blinds*(1.-split);
          env+=bulb*power*(.33+.68*uNight);
          glow*=.29+.69*lit;
        }
        if(uFilm<.5)env+=sky*(.28+.27*pane+.26*pow(1.-sat(dot(N,V)),3.))*(1.-.87*split);
        spec=.6;shiny=100.;
        color*=.48;
      }else if(mat==7){
        float slope=(abs(metres.x)+.35*metres.y)*2.48;
        vec2 tile=vec2(metres.z*1.64+.5*mod(floor(slope),2.),slope);
        float joint=max(seam(tile.y,.07),seam(tile.x,.033));
        color*=1.01+near*(.23*(grit(floor(tile))-.5)-.31*joint);
        env=skylight(reflect(-V,N))*.095;
        spec=.16;shiny=53.;
      }else if(mat==8||mat==10){
        float board=uv.y*(mat==8?3.8:5.);
        float brick=uv.x*2.12+.5*mod(floor(board),2.);
        float joint=seam(board,.072);
        if(mat==10)joint=max(joint,seam(brick,.046));
        color*=1.+near*(.17*(grit(floor(vec2(brick,board)))-.5)-.235*joint);
        ao*=1.-.22*smoothstep(.25,.5,local.y);
      }else if(mat==5 || mat==12){
        color*=.73+.46*grit(uv*vec2(9.,.96))+.094*grit(uv*14.);
        spec=.016;
      }else if(mat==9||mat==11){
        vec3 r=reflect(-V,N);
        env=skylight(r)*(.085+.31*pow(1.-sat(dot(V,N)),2.));
        spec=mat==9?.36:.54;shiny=79.;
      }
      float lambert=sat(dot(N,light));
      float shade=sunShadow(lambert);
      if(uFilm>.5){
        // Artist colors are approximately gamma 2. All BRDF terms, emissive
        // lighting, reflections and bloom combine in scene-linear space.
        vec3 T=ground?vec3(1,0,0):tangent;
        vec3 B=ground?vec3(0,0,1):cross(N,T);
        float damp=ground?clamp(wet*1.52,0.,1.):0.;
        vec2 bump=nr.xy*2.-1.;
        float weave=ground?.7:.52;
        if(mat==4||mat==15)weave=.14;
        vec3 Nb=normalize(N+(bump.x*T+bump.y*B)*weave*(1.-damp*.94)*near);
        float rough=clamp(mix(nr.z,.085,damp*.96)+.12*(1.-near),.082,.98);
        bool window=mat==6||mat==14;
        bool leaf=mat==4||mat==15;
        float metallic=mat==9?.69:mat==11?.19:0.;
        float varnish=window?.075:mat==11?.062:ground?.024:.038;
        vec3 base=max(color,vec3(.005));
        base*=base;
        vec3 f0=mix(vec3(varnish),base,metallic);
        vec3 L=normalize(vec3(-.567,.345,-.816));
        vec3 H=normalize(L+V);
        float nv=max(.025,dot(Nb,V)),nl=sat(dot(Nb,L)),nh=sat(dot(Nb,H));
        vec3 F=fresnel5(f0,sat(dot(V,H)));
        float a=max(.027,rough*rough);
        vec3 diffuse=(1.-F)*base*(1.-metallic);
        vec3 specular=microfacet(a,nh,nv,nl,F);
        vec3 key=mix(vec3(2.48,1.41,.675),vec3(.13,.22,.505),uNight);
        vec3 R=reflect(-V,Nb);
        vec3 skySpec=radiance(R,rough*(6.4-rough*.6));
        vec3 ambientSky=radiance(normalize(Nb+vec3(0,.34,0)),5.7);
        vec3 skyFill=mix(vec3(.154,.224,.303),vec3(.021,.036,.077),uNight);
        vec3 irradiance=skyFill*(.76+.24*Nb.y)+min(vec3(.42),ambientSky)*.71;
        // Cavity light survives the penumbra but fades underneath parked cars.
        // Filter subpixel road grain under the wide sun. The sharp sun
        // disk comes from the reflection ray and must not be added twice.
        if(ground)specular*=mat==1||mat==3||mat==13?.14:.55;
        if(leaf)specular*=.23;
        vec3 lit=diffuse*irradiance*(.68+.32*natural)*ao;
        lit+=key*natural*shade*nl*(diffuse+min(vec3(2.4),3.14159*specular))*(.34+.66*ao);
        vec3 film=fresnel5(f0,nv);
        film=mix(film,f0,rough*rough);
        if(window)film=mix(film,vec3(1.),.31*(1.-.84*glow));
        if(ground)film*=.42;
        lit+=skySpec*film*(1.-.62*rough)*ao*mix(.39,1.,shade);
        if(leaf){
          float edge=pow(1.-sat(dot(N,V)),2.);
          lit+=color*vec3(.62,.335,.048)*(.08+edge)*pow(sat(dot(L,-V)),3.)*(1.-uNight)*shade;
        }
        if(window)lit+=env*env;
        vec3 pool=pools.rgb*(1.-smoothstep(.4,10.,P.y));
        lit+=pool*pool*(.23+uNight*.79)*(base*1.1+vec3(.17+wet*.69));
        float watts=glow*(mat==6?2.44:2.12);
        lit+=paint.rgb*paint.rgb*watts*(.56+glow);
        lit+=uFlash*vec3(.37,.55,.95)*(.28+.31*Nb.y+base);
        lit+=vec3(.0014,.0024,.0048)+uNight*vec3(.0009,.0016,.0018);
        outC=vec4(encodeScene(lit),1.-sat(wet));
        return;
      }
      vec3 ambient=mix(vec3(.376,.469,.603),vec3(.126,.191,.354),uNight)*(.86+.17*N.y);
      vec3 direct=mix(vec3(1.36,.91,.535),vec3(.24,.409,.77),uNight)*natural*shade;
      vec3 c=color*(ambient+direct*lambert)*ao;
      vec3 H=normalize(light+V);
      c+=direct*spec*pow(sat(dot(N,H)),shiny);
      c+=env*mix(.55,1.,shade)*ao;
      c+=pools.rgb*(1.-smoothstep(.4,10.,P.y))*(.18+uNight*.82)*(color*.86+vec3(.18+wet*.62));
      c+=color*glow*(mat==6?3.08:1.46);
      if(glow>0.)c+=paint.rgb*glow*.58;
      c+=uFlash*(vec3(.20,.285,.5)*(.57+.36*N.y)+color*vec3(.31,.39,.65));
      c+=vec3(.005,.009,.017);
      outC=vec4(sqrt(max(c,vec3(.0))/3.),1.-sat(wet));
    }`;
