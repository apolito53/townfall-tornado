// Bounded front-to-back integration of a wind-sheared condensation column.
// The dust annulus stays attached to the ground as the upper vortex advects.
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
    float maxRad=R*2.35+maxY*(.46+1.2*pow(clamp(maxY/deck,0.,1.),3.));
    if(nearest>maxRad) return vec4(0.);
    float halfChord=sqrt(max(0.,maxRad*maxRad-nearest*nearest)/max(along,.00001));
    travel=max(travel,radialT-halfChord);
    stop=min(stop,radialT+halfChord);

    float jitter=textureLod(uNoise,gl_FragCoord.xy/256.,0.).x;
    float quality=clamp(uQuality,0.,1.);
    float clock=uTime*1.18;
    float sea=R*.305+4.2;
    float multi=smoothstep(.61,.86,level);
    float twirl=-clock*.53;
    vec2 follower1=vec2(cos(twirl),sin(twirl));
    vec2 follower2=tSpin(2.61+.36*sin(twirl*.76))*follower1;
    float width=.65+level*.16;
    float amplitude=width+.13*uBurst;
    vec2 lean=clamp(uVel/40.,vec2(-1.),vec2(1.))*.16;
    vec4 result=vec4(0.);
    int budget=int(25.+quality*19.);
    for (int i=0;i<44;i++) {
        if(i>=budget || travel>=stop || result.a>.98) break;
        float h=clamp(ro.y+rd.y*travel,0.,deck), a=h/deck;
        float flare=h*(.079+.79*a*a*a);
        float core=R*amplitude+flare;
        float dustH=1.-smoothstep(0.,sea*1.55,h);
        float bend=h*(1.-.73*a)*(.18-.10*level);
        float bound=max(core*1.50+R*max(multi*.51,dustH*1.16),R*multi*1.85)+bend+h*.18;
        float gap=length(base+travel*rd.xz)-bound;
        if (gap>core*.35) {
            if(travel>=radialT && rd.y<=0.) break;
            travel+=gap/(1.+max(rd.y,0.)*(.7+5.*a*a*a))+.12*core;
            continue;
        }
        float stride=max(.38,core*mix(.205,.108,quality));
        stride=min(stride,stop-travel);
        float t=travel+stride*(.20+.60*jitter);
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
        dustH=1.-smoothstep(0.,sea*1.55,h);
        if(rho>1.54 && (dustH<.001 || d>R*2.15) && (multi<=.0 || d>R*1.85 || h>R*2.)) continue;

        // A helical, upward-moving coordinate frame. Radial shear teases
        // horizontal streaks from the same billows that carve the silhouette.
        vec2 dir=v/max(d,.001);
        vec2 swirl=tSpin(clock-1.89*rise-.53*rho)*v/core;
        vec3 p=vec3(swirl,rise*4.4-.79*clock);
        vec3 n=tNoise(p*vec3(2.23,2.23,.91));
        vec3 m=tNoise((p+n*.29)*vec3(6.33,6.33,4.5)+clock*.09);
        vec3 f=textureLod(uNoise,(vec2(swirl.x-.43*swirl.y,p.z*1.46+.18*swirl.y)+
            (n.xy-.5)*.57+(m.yz-.5)*.23)*vec2(11.,23.)/256.,0.).rgb;
        float cloud=(n.x-.5)*.53+(m.y-.5)*.3+(f.y-.5)*.20;
        float edge=1.-rho+cloud;
        float body=smoothstep(-.15,.26,edge)*smoothstep(.0,.2+R*.1,h);
        float strand=max(0.,(f.x*.29+m.z*.37+n.z*.48)-.54)*smoothstep(-.43,.0,edge);
        body+=strand*1.26;

        // Short-lived satellite fingers on a wider orbit. The tips
        // bend inward and merge with the cloud above the debris skirt.
        float dustD=d/R;
        float fingers=0.;
        if(multi>.0 && h<R*2. && dustD<1.85) {
            float height=h/R;
            vec2 orb=tSpin(-height*.61)*(v/R)-(n.xy-.5)*.13;
            float lane=1.52-.28*height;
            vec2 g=orb-follower1*lane, j=orb-follower2*(lane-.14);
            float strandDist=sqrt(min(dot(g,g),dot(j,j)));
            float strength=multi*(1.-smoothstep(1.24,2.,height));
            fingers=(1.-smoothstep(.02,.19+.12*height,strandDist+(m.z-.5)*.15))*strength;
            body+=fingers*1.41;
        }
        float rim=1.-smoothstep(.10,1.18,abs(dustD-.84));
        float dust=smoothstep(-.08,.38,rim*dustH+n.y*.51+m.x*.31+f.x*.18-.75);
        dust*=dustH*smoothstep(0.,.6,h);
        float opacity=(body*4.89 + dust*1.62)*stride/core;
        if(opacity<.001) continue;

        // Radial optical depth, broad warm backlight and cool skylight.
        float facing=dot(dir,vec2(-.764,-.645));
        float shade=clamp(facing*.50+.47+cloud*.41+(n.z-.5)*.32+(m.x-.5)*.19,0.,1.);
        vec3 col=mix(vec3(.055,.079,.106),vec3(.57,.605,.62),shade);
        col=mix(col,vec3(.128,.145,.18),.42*fingers);
        float light=smoothstep(-.20,.62,facing)*smoothstep(-.56,.08,-edge);
        col+=vec3(.39,.232,.09)*light*(1.-.7*fingers);
        col+=vec3(.21,.215,.20)*(m.y-.45)+vec3(.178,.17,.155)*(f.x-.49);
        col+=vec3(.23,.22,.20)*strand;
        float soil=clamp(dust*.82 + (1.-smoothstep(.0,sea*2.,h))*(.95+n.y*.55),0.,1.);
        col=mix(col,col*vec3(.89,.68,.51)+vec3(.076,.034,.018),soil);
        col=mix(col,vec3(.125,.161,.20),smoothstep(.49,.96,a)*.90);
        col+=uFlash*vec3(.38,.46,.60)*(.25+shade+1.2*a);
        col=mix(col,vec3(.51,.56,.61),smoothstep(260.,1800.,t)*.45);
        float weight=(1.-result.a)*(1.-exp(-opacity*(1.-smoothstep(.68,1.,a))));
        result+=vec4(max(col,vec3(.02)),1.)*weight;
    }
    return result;
}
`;
