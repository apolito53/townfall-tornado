// Raymarch the wind-sheared condensation column up to the storm deck.
// Dust stays grounded even as the upper circulation trails behind.
const stormGLSL = `
vec3 tNoise(vec3 p) {
    vec3 cell=floor(p), f=fract(p);
    f=f*f*(3.0-2.0*f);
    vec2 st=cell.xy+f.xy+cell.z*vec2(37.0,61.0)+.5;
    return mix(textureLod(uNoise,st/256.,0.).rgb,
               textureLod(uNoise,(st+vec2(37.,61.))/256.,0.).rgb,f.z);
}

mat2 tSpin(float angle) {
    float c=cos(angle),s=sin(angle);
    return mat2(c,s,-s,c);
}

vec4 tornado(vec3 ro, vec3 rd, float dist) {
    const float deck=400.;
    const vec2 sun=vec2(-.764,-.645);
    float R=max(uRadius,4.), level=clamp(uLevel*.2,0.,1.);
    vec2 base=ro.xz-uStorm;
    float along=dot(rd.xz,rd.xz), towards=-dot(base,rd.xz);
    float ty=1./(abs(rd.y)<.00001?.00001:rd.y);
    vec2 slab=vec2(-ro.y,deck-ro.y)*ty;
    float travel=max(0.,min(slab.x,slab.y)),stop=min(dist,max(slab.x,slab.y));
    if (travel>=stop) return vec4(0.);
    float radialT=clamp(towards/max(.00001,along),travel,stop);
    float nearest=length(base+rd.xz*radialT);
    float maxY=max(ro.y+rd.y*travel,ro.y+rd.y*stop);
    // Conservative convex envelope. Skip rays that cannot touch the clouds.
    float maxRad=R*2.42+maxY*(.46+1.2*pow(clamp(maxY/deck,0.,1.),3.));
    if(nearest>maxRad) return vec4(0.);
    float halfChord=sqrt(max(0.,maxRad*maxRad-nearest*nearest)/max(along,.00001));
    travel=max(travel,radialT-halfChord);
    stop=min(stop,radialT+halfChord);

    float jitter=textureLod(uNoise,gl_FragCoord.xy/256.,0.).x;
    float quality=clamp(uQuality,0.,1.);
    bool detail=quality>.57;
    float clock=uTime*1.18;
    float sea=R*.32+4.;
    float multi=smoothstep(.61,.86,level);
    float twirl=-clock*.53;
    vec2 follower1=vec2(cos(twirl),sin(twirl));
    vec2 follower2=tSpin(2.68+.49*sin(twirl*.86))*follower1;
    float pulse=.68+.32*cos(1.94+1.62*twirl);
    float amplitude=.65+.16*level+.13*uBurst;
    vec2 lean=clamp(uVel/40.,vec2(-1.),vec2(1.))*.16;
    float tilt=length(lean);

    // Keep the lighting palette outside the ray loop.
    vec3 ambient=mix(vec3(.056,.082,.126),vec3(.026,.034,.074),uNight);
    vec3 skyLight=mix(vec3(.54,.586,.616),vec3(.178,.24,.38),uNight);
    vec3 direct=mix(vec3(.46,.264,.105),vec3(.31,.48,.63),uNight);
    vec3 silver=mix(vec3(.133,.146,.158),vec3(.071,.098,.142),uNight);
    vec3 dirt=mix(vec3(.091,.037,.018),vec3(.047,.034,.026),uNight);
    vec3 dustTint=mix(vec3(.87,.665,.49),vec3(.8,.75,.66),uNight);
    vec3 ceiling=mix(vec3(.116,.156,.203),vec3(.047,.062,.123),uNight);
    vec3 haze=mix(vec3(.51,.56,.61),vec3(.105,.145,.21),uNight);
    direct*=.69+.34*smoothstep(-.55,.82,dot(rd.xz,sun));

    vec4 result=vec4(0.);
    int budget=int(25.+quality*19.);
    for (int i=0;i<44;i++) {
        if(i>=budget || travel>=stop || result.a>.972) break;
        float h=clamp(ro.y+rd.y*travel,0.,deck), a=h/deck;
        float flare=h*(.079+.79*a*a*a);
        float core=R*amplitude+flare;
        float bend=h*((1.-.73*a)*(.218-.12*level)+tilt*(1.-.35*a));
        float radius=max(core*1.55,multi>0. ? 2.04*R-.36*h : 0.);
        float bound=max(radius,R*(2.35-.48*h/sea))+bend;
        float axis=length(base+travel*rd.xz);
        float gap=axis-bound;
        if(gap>core*.27) {
            if(travel>=radialT && rd.y<=0. && axis>2.36*R) break;
            travel+=gap/(1.+max(rd.y,0.)*(.7+5.*a*a*a))+.12*core;
            continue;
        }
        // Spend fewer samples in the low-density outer dust cloud.
        float stride=core*mix(.211,.111,quality);
        if(axis>radius+bend) stride*=1.6;
        stride=min(max(.38,stride),stop-travel);
        float t=travel+stride*(.29+.42*jitter);
        travel+=stride;

        h=max(.0,ro.y+t*rd.y);
        a=h/deck;
        flare=h*(.079+.79*a*a*a);
        float rise=log(1.+h/(R+15.));
        vec2 sway=vec2(sin(rise*3.3-.45*uTime),cos(rise*4.2-.53*uTime));
        vec2 center=(sway*.82+vec2(-.29,.18))*h*(1.-.73*a)*(.18-.10*level)-lean*h*(1.-.35*a);
        vec2 v=base+rd.xz*t-center;
        float d=length(v);
        core=R*(amplitude+.067*sin(6.7*rise-.74*clock))+flare;
        float rho=d/core;
        float dustD=d/R, height=h/R, y=h/sea;
        bool skirt=y<1.7 && dustD<2.36-.42*y;
        bool suction=multi>0. && height<2. && dustD<2.12-.21*height;
        if(rho>1.55 && !skirt && !suction) continue;

        // Carry the billows up the column. In the comoving frame each
        // strand twists with altitude and shears inward near the surface.
        vec2 dir=v/max(d,.001);
        float lift=rise-.144*clock;
        vec2 helix=tSpin(.44*clock+3.6*rise+.29*rho)*dir;
        mat2 stream=tSpin(.97*clock-1.32*rise-.54*rho);
        vec2 swirl=stream*v/core;
        vec3 form=vec3(swirl*2.34,lift*4.5);
        vec3 n=tNoise(form)-.5;
        vec3 m=tNoise(vec3((helix*(.76+.24*rho)+n.xy*.17)*7.6,lift*11.+n.z*1.73))-.5;
        vec3 f=textureLod(uNoise,(vec2(swirl.x-.43*swirl.y,lift*5.7+.18*swirl.y)+
            n.xy*.48+m.yz*.27)*vec2(13.,24.)/256.,0.).rgb-.5;
        float cloud=.52*n.x+.325*m.y+.175*f.y;
        float edge=1.-rho+cloud;
        float ridge=n.z*.28+m.z*.63+f.x*.24;
        float strand=smoothstep(.04,.37,ridge)*smoothstep(-.52,-.04,edge);
        float body=(smoothstep(-.13,.24,edge)+.43*strand)*smoothstep(.0,.2+R*.1,h)
                  *(1.-smoothstep(1.27,1.55,rho));

        // Secondary vortices form on separate paths and fold into the core.
        float fingers=0., collar=0.;
        vec2 normal=dir;
        if(suction) {
            float wave=sin(6.*height-1.62*clock);
            mat2 arc=tSpin(-height*(.38+.23*height)+.071*wave);
            vec2 orb=v/R-n.xy*.154;
            float lane=1.63-.27*height-.38*smoothstep(.48,1.77,height);
            vec2 g=orb-arc*follower1*(lane-.037*wave);
            vec2 j=orb-arc*follower2*(lane-.091+.106*wave);
            bool smaller=dot(g,g)>dot(j,j);
            vec2 side=smaller?j:g;
            float r=length(side);
            float strength=multi*(1.-smoothstep(1.23,2.,height));
            float width=.164+.142*height+.101*m.z+.064*n.x;
            if(smaller) {
                strength*=pulse;
                width*=.87;
            }
            fingers=(1.-smoothstep(.023,width,r+.032*f.y))*strength;
            body+=fingers*1.82;
            collar=(1.-smoothstep(.08,.36,r))*strength*(1.-smoothstep(.1,.5,height));
            normal=mix(dir,side/max(r,.01),fingers);
        }

        // The inflow wraps tight near the core. Dust tongues outside the
        // debris cloud follow slower spirals, feeding rolls at the lip.
        float dust=0., roll=0.;
        if(skirt) {
            vec3 curl=n;
            if(detail) {
                vec2 inflow=tSpin(.42*clock-1.31*dustD+.24*y)*dir;
                curl=tNoise(vec3(inflow*3.5,(dustD+.52*y+.45*clock)*3.4))-.5;
            }
            float ring=1.-smoothstep(.02,1.34,abs(dustD-.86)+.49*y);
            float dustEdge=ring-.24*y+n.y*.33+m.x*.36+f.z*.24+curl.x*.64+collar*.57;
            dust=smoothstep(.07,.6,dustEdge)*smoothstep(0.,.47,h)
                *(1.-smoothstep(1.78,2.36,dustD+.42*y))*(1.-smoothstep(1.07,1.7,y));
            roll=dust*(curl.x*.22+curl.y*.34+.11*(y-.4));
        }
        float opacity=(body*5.25 + dust*1.38)*stride/core;
        if(opacity<.001) continue;

        // Trace a short distance toward the light through the broad
        // billows to shade the folds. Thin wisps catch the light first.
        float facing=dot(normal,sun);
        float occlusion=0.;
        if(detail && rho<1.46) {
            float sampleCloud=tNoise(form+vec3(.72*(stream*sun),.126)).x-.5;
            occlusion=(sampleCloud-n.x)*(1.-fingers)*(1.-smoothstep(1.33,1.46,rho));
        }
        float shade=clamp(facing*.45+.46+cloud*.44+ridge*.27-.44*occlusion,0.,1.);
        float eclipse=smoothstep(.0,.59,-dot(dir,sun))*fingers;
        vec3 col=mix(ambient,skyLight,smoothstep(-.08,1.,shade)*(1.-.46*eclipse));
        float light=(1.-.92*eclipse)*smoothstep(-.32,.55,facing+.14*strand-.7*occlusion)
                    *smoothstep(-.46,.15,-edge-.13*occlusion);
        col+=direct*light;
        col+=silver*(strand+.88*m.y+f.x+.18*ridge+roll*4.);
        float soil=clamp(dust*.79 + (1.-smoothstep(.12,sea*2.,h))*(.97+n.y*.55),0.,1.);
        col=mix(col,col*dustTint+dirt,soil);
        col=mix(col,ceiling,smoothstep(.49,.96,a)*.90);
        col+=uFlash*vec3(.36,.46,.6)*(.23+shade+1.2*a);
        col=mix(col,haze,smoothstep(260.,1800.,t)*.45);
        float weight=(1.-result.a)*(1.-exp(-opacity*(1.-smoothstep(.68,1.,a))));
        result+=vec4(max(col,vec3(.012)),1.)*weight;
    }
    return result;
}
`;
