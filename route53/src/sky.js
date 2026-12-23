// The cloud base is a sheared ring around the tornado. Lowering the deck
// toward the storm gives the underside parallax during a roadside pass.
const skyGLSL = `
vec4 sField(vec2 p) {
    return textureLod(uNoise, (p+.5)*(1./256.),0.);
}
vec4 sSoft(vec2 p) {
    vec2 f=fract(p);
    return sField(floor(p)+f*f*(3.-2.*f));
}
mat2 sTurn(float a) {
    float c=cos(a), s=sin(a);
    return mat2(c,s,-s,c);
}
float sCloud(vec2 p) {
    const mat2 m=mat2(1.52,-1.45,1.45,1.52);
    float n=.53*sSoft(p).x;
    p=m*p;
    n+=.265*sField(p).y;
    p=m*p;
    n+=.141*sField(p).z;
    p=m*p;
    if(uQuality>.25) n+=.064*sField(p).w;
    else n+=.032;
    return n-.5;
}
const vec3 sDisk=vec3(-.568,.09,-.818);
float sSun(vec3 rd) {
    float a=max(0., dot(rd,sDisk));
    a*=a;
    return a*a;
}

const vec3 sAmber=vec3(1.,.61,.32);
vec3 sClear(float sun){
    return mix(vec3(.341,.46,.523),vec3(1.07,.728,.394),sun);
}
// Moonlight reflected through the same gap as the sunset.
vec3 sMoonlit(vec3 c) {
    float l=dot(c,vec3(.38,.47,.15));
    return mix(c,vec3(.024,.028,.076) + l*vec3(.166,.298,.49),uNight);
}
vec3 horizon(vec3 rd){
    return sMoonlit(sClear(sSun(rd)))
           + vec3(.24,.29,.39)*uFlash;
}

float sMoonAndStars(vec3 rd,float ray,vec2 angle,float coverage){
    vec2 skyPos=vec2(atan(rd.x,rd.z),rd.y)*34.;
    vec4 star=sField(floor(skyPos));
    float dist=length(fract(skyPos)-.2-.6*star.xy);
    float size=max(.036,32./uRes.y);
    float stars=(1.-smoothstep(.0,size*1.6,dist))*smoothstep(.897,1.,star.z)*.54;
    float moon=0.;
    if(ray>.9995) {
        vec2 p=angle*49.;
        float border=dot(p,p);
        float dust=sCloud(4.*p);
        moon=(1.-smoothstep(.92,1.06,border))*(.96-.11*border-.21*p.x-.37*max(-.1,dust+.12));
    }
    return mix(stars,moon,smoothstep(.998,.9995,ray))*(1.-.84*coverage);
}

// Main channel and diminishing side branches occupy a narrow strip.
// The large-scale displacement stays coherent during a return stroke.
vec3 sChannel(vec2 dir,vec2 strike,float y,float seed,float grain) {
    float crossRay=dot(dir,vec2(-strike.y,strike.x));
    float dist=crossRay-.20*y;
    float light=max(0.,dot(dir,strike))*(1.-smoothstep(.16,.43,y));
    float corona=exp(-dist*dist*30.);
    float arc=0.;
    if(abs(dist)<.29 && light>0.){
        vec2 l=vec2(24.*y,seed+uTime*.083);
        vec3 drift=sField(l).xyz-.5;
        vec3 jag=.012*(sField(l*4.24).xyz-.5)+.0045*(sField(l*12.73).xyz-.5)
                +.0014*(sField(l*27.4).xyz-.5);
        vec3 warp=drift*.035+jag;
        float d=dist+warp.x;
        float w=max(.00064,.91/uRes.y);
        float k1=max(0.,.152-y),k2=max(0.,.087-y);
        float f1=abs(d+k1*.71+1.23*warp.y*smoothstep(0.,.06,k1));
        float f2=abs(d-k2*1.11+1.24*warp.z*smoothstep(0.,.035,k2));
        float f3=abs(d-(k1-.036)*1.09-warp.y*smoothstep(0.,.027,k1-.036))+.6*max(0.,.036-k1);
        float f4=abs(d+(k2-.025)*.67-warp.z*smoothstep(0.,.018,k2-.025))+.6*max(0.,.025-k2);
        float branches=exp(-min(f1,f3)*1.19/w)*(1.-smoothstep(.034,.116,k1))
                      +exp(-min(f2,f4)*1.27/w)*(1.-smoothstep(.013,.065,k2));
        float fade=1.-smoothstep(.114,.242+.032*grain,y);
        arc=fade*(2.4*exp(-abs(d)/w)+.43*exp(-abs(d)*133.)+1.02*branches);
    }
    return light*(vec3(.44,.50,.67)*corona*(.90+grain)+vec3(.81,.88,1.)*arc);
}

vec3 sLightning(vec2 dir,vec2 off,float y,float grain) {
    vec2 nearStrike=normalize(vec2(.639+.158*sin(uTime*.134),-1.)-off*.34);
    vec2 farStrike=normalize(vec2(1.,-.304+.167*sin(uTime*.233))-off*.24);
    vec3 upper=vec3(.24,.31,.41)*(.59+.57*grain);
    vec3 mainArc=sChannel(dir,nearStrike,y,3.,grain);
    // A shorter, more distant channel lights the rain on the eastern flank.
    vec3 fork=sChannel(dir.yx,farStrike.yx,y*1.22,51.,grain);
    return uFlash*(upper+mainArc+(.71+.19*sin(uTime*3.3))*fork);
}

// Only shade the distant stratus and rain in gaps below the shelf.
vec3 sGap(vec3 rd,vec2 dir,vec2 off,vec2 wind,float sun,out float stars){
    float y=rd.y;
    float ray=max(0.,dot(rd, normalize(sDisk)));
    float glow=exp((ray-1.)*40.);
    vec3 c=mix(sClear(sun),vec3(.138,.238,.344),smoothstep(-.01,.33,y));
    c+=sAmber*glow*.43;
    // Distant stratus streaks with lit edges against the golden gap.
    vec2 mid=rd.xz/(y+.13)+off*.15;
    float streak=sCloud(mid*1.8+wind)+(uQuality>.55?.34*sCloud(mid*9.4+wind*2.):0.);
    float light=smoothstep(-.06,.17,y)*smoothstep(.0,.15,streak+.063);
    vec3 stratus=mix(vec3(.28,.363,.476),vec3(.715,.334,.19),sun);
    c=mix(c,stratus+sAmber*sun*(1.53-2.3*y-2.4*streak)*.34,.77*light);
    c+=(1.-uNight)*vec3(1.,.95,.81)*smoothstep(.99978,.99988,ray);
    vec2 angle=vec2(dot(rd.xz,vec2(-sDisk.z,sDisk.x)),y-.09*ray);
    stars=0.;
    if(uNight>.001) stars=sMoonAndStars(rd,ray,angle,light);
    // Wind shear fans the rain into inclined curtains.
    vec2 side=vec2(-dir.y,dir.x);
    vec2 az=dir+side*y*(.211+.095*rd.x)+off*.23;
    vec2 q=az*5.7+wind*.5;
    float shaft=sSoft(q).y*.60+sField(q*3.125).r*.24+sField(q*12.4).b*.16;
    float rain=smoothstep(.256,.84,shaft+.21*rd.x-.155*sun);
    rain*=.56+.24*sField(q*31.).z+.14*sField(q*87.).w;
    vec3 wet=vec3(.079,.147,.202)+smoothstep(.011,.21,y)*vec3(.135,.176,.212);
    wet+=sAmber*sun*(.239+.22*(1.-rain));
    c=mix(c,wet,rain*(.47+.53*smoothstep(-.02,.107,y+.05*streak)));
    if(uQuality>.55){
        // Radial streaks of light through breaks in the deck.
        vec2 ruv=angle*inversesqrt(dot(angle,angle)+.0001)*9.5-.022*uTime;
        float beam=sSoft(ruv).g*.75+.25*sField(ruv*5.2).w;
        c+=sAmber*(beam-.17)*exp((ray-1.)*9.)*smoothstep(.016,.085,length(angle))*.34;
    }
    stars*=1.-rain;
    return c;
}

vec3 sky(vec3 ro, vec3 rd) {
    if(rd.y<=0.) return horizon(rd);
    float t=uTime;
    vec2 off=(ro.xz-uStorm)*.001;
    float y=rd.y;
    vec2 dir=rd.xz*inversesqrt(dot(rd.xz,rd.xz)+.00001);
    vec2 wind=vec2(-.013,-.003)*t;
    float sun=sSun(rd);

    // Polar direction from the storm centre to the ray's cloud-base hit.
    // This form avoids a division by a nearly horizontal y.
    float base=max(.07,.461-ro.y*.001);
    vec3 unit=normalize(vec3(base*rd.xz+off*y,base*y));
    float alt=unit.z;
    mat2 drift=sTurn(.017*t+.22*alt+.16*smoothstep(.23,.68,alt));
    vec2 flow=drift*unit.xy*5.2/(1.+1.42*alt);
    vec3 eddy=sSoft(flow*1.51+wind).xyz-.5;
    vec2 uv=flow+.27*eddy.xy;
    float roll=sCloud(uv*2.7+wind*.5);
    float curl=sCloud(uv*8.3+eddy.yz*.52+wind*1.5);
    float grit=uQuality>.25?sCloud(uv*39.+wind*3.+roll):.0;
    float f=roll+.4*curl+.19*grit;
    float r=alt-.021*rd.x+.032*eddy.z+.008*curl;
    float edge=r-.117-.066*sun+.099*f;
    vec3 bank=mix(vec3(.093,.147,.176),vec3(.372,.232,.161),sun);
    bank+=.076-.31*f+(.31*sun+.026)*exp(-abs(edge)*65.)*sAmber;
    vec3 c=bank;
    float stars=0.;
    if(edge<.022){
        vec3 skyGap=sGap(rd,dir,off,wind,sun,stars);
        skyGap+=sAmber*sun*.34*exp(-abs(edge+.026)*16.);
        c=mix(skyGap,bank,smoothstep(-.013,.022,edge));
    }
    // Offset one sample toward the sun to light the folded cloud edge.
    float ridge=r-.174-.079*sun+.075*roll+.023*curl+.02*grit;
    float secondary=r-.249-.097*sun+.053*f;
    vec2 dlit=drift*sDisk.xz;
    float higher=uQuality>.55?sCloud(uv*2.7+wind*.5+.435*dlit):roll+.35*curl;
    float occ=clamp((f-higher)*1.51-.2*f+.41,0.,1.);
    float peak=sin(r*36.-4.15*roll+2.55*eddy.x+1.34*curl)*.5+.5;
    vec3 deck=vec3(.049,.099,.145)+vec3(.116,.13,.146)*peak;
    deck+=vec3(.109,.159,.181)*(occ+curl*.54+grit*.33);
    deck-=.10*f+.08*eddy.y;
    float shade=1.-smoothstep(-.031,.31,secondary);
    deck+=sAmber*sun*(.018+shade*(.11+.2*occ));
    deck+=mix(vec3(.043,.093,.124),sAmber*.57,sun)*exp(-abs(ridge)*29.)*(.4+occ-.3*grit);
    c=mix(c,deck,smoothstep(-.016,.014,ridge));
    c+=mix(vec3(.067,.096,.124),sAmber*.33,sun)*exp(-abs(secondary)*48.);
    // The darker wall cloud rotates with the inner circulation.
    float duct=alt-.373-.07*sun+.076*roll+.045*curl+.027*grit+.065*eddy.x;
    vec3 inner=vec3(.029,.069,.113)+occ*vec3(.18,.21,.25)+.095*peak-.21*f+.098*curl;
    inner+=.064*vec3(.4,.81,.94)*smoothstep(.67,.97,peak+.37*f+.16*grit);
    c=mix(c,inner,smoothstep(-.046,.007,duct));

    c=sMoonlit(c)+uNight*vec3(.88,.95,1.)*stars*(1.-smoothstep(-.04,.01,edge));
    if(uFlash>.004) c+=sLightning(dir,off,y,f+.43*eddy.x);
    return mix(horizon(rd),c,smoothstep(0.,.045-.027*sun,y));
}
`;
