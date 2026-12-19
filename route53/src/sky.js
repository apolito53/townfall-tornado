// The distant cloud deck lives in sky space. The rotating shelf below it
// uses world-space coordinates so it has parallax in the roadside camera.
const skyGLSL = `
float sSun(vec3 rd) {
    float a = max(0., dot(rd, vec3(-.568,.09,-.818)));
    a *= a;
    return a * a;
}
vec3 horizon(vec3 rd) {
    return mix(vec3(.418,.51,.583), vec3(1.12,.753,.464), sSun(rd))
         + vec3(.27,.31,.4) * uFlash;
}
vec4 sField(vec2 pos) {
    return textureLod(uNoise, (pos + .5) * (1./256.), 0.);
}
mat2 sTurn(float a) {
    float c=cos(a), s=sin(a);
    return mat2(c,s,-s,c);
}
float sCloud(vec2 p) {
    mat2 m = mat2(1.64,-1.32,1.32,1.64);
    float n = .49*sField(p).x;
    p=m*p;
    n += .27*sField(p).y;
    p=m*p;
    n += .142*sField(p).z;
    p=m*p;
    n += .068*sField(p).x;
    if(uQuality>.35) n += .038*sField(m*p).w;
    return n;
}

vec3 sky(vec3 ro, vec3 rd) {
    if(rd.y<=0.) return horizon(rd);
    float y = rd.y;
    vec2 off = (ro.xz-uStorm)*.001;
    float t = uTime;
    float sun = sSun(rd);
    float ray = dot(rd, normalize(vec3(-.568,.09,-.818)));
    float glow = exp(min(0.,(ray-1.)*46.));
    vec3 warm = vec3(1.,.64,.34);
    vec3 col = mix(horizon(rd), vec3(.23,.38,.50), smoothstep(-.07,.35,y));
    col += warm * (glow*.46 + 1.2*smoothstep(.99974,.99987,ray));
    vec2 dir = rd.xz * inversesqrt(dot(rd.xz,rd.xz)+.0001);
    vec2 wind = vec2(.023,.003)*t;

    // Distant high stratus and warm gaps under the overhang.
    vec2 p = rd.xz/(y+.09) + off*.18;
    float cloud = sCloud(p*vec2(1.7,1.9)-wind+1.);
    float rim = y - sun*.066 + (cloud-.5)*.24;
    vec3 stratus = mix(vec3(.3,.398,.498), vec3(.85,.565,.383), sun);
    stratus += (cloud-.5)*.32 + warm*sun*.33*(1.-smoothstep(.04,.135,rim));
    col = mix(col, stratus, smoothstep(.01,.067,rim)*.93);

    // Rain curtains on the distant right flank. Noise stretches along
    // falling paths, with a small skew to suggest shear.
    vec2 az = dir + vec2(-dir.y,dir.x)*y*(.09+.04*rd.x);
    vec2 q = (az + off*.24)*4.-wind*.18;
    float shaft = sField(q).r*.58 + sField(q*3.12).g*.28 +
                  sField(q*8.8).b*.14;
    float rain = smoothstep(.365,.75,shaft+.18*rd.x-.22*sun);
    rain *= (.73+.16*sField(q*27.).r+.11*sField(q*109.).b)*(1.-smoothstep(.09,.44,y));
    col = mix(col,vec3(.21,.29,.37) + y*.24,rain*.98);

    // The strongest cell drifts with the rain band. Short pulses trace
    // nearly the same path, while later strokes find another channel.
    float charge = 0.;
    if(uFlash>.005){
        vec2 bolt = normalize(vec2(.42+.192*sin(t*.073),-1.) - off*.29);
        float dx = dot(rd.xz, vec2(-bolt.y,bolt.x));
        float jitter = sField(vec2(y*27.,3.+t*.08)).r*.035 +
                    sField(vec2(y*102.,17.+t*.08)).r*.017 +
                    sField(vec2(y*319.,13.+t*.08)).r*.007 - .03;
        float x = dx - .18*y + jitter;
        float stem = abs(x);
        float fork = abs(x + min(y-.105,0.)*.64 + jitter*.84) + .0015;
        float d = min(stem,fork+smoothstep(.025,.068,.10-y)*.08);
        d = min(d,abs(x-min(y-.066,0.)*.58-jitter*.73)+.002+.1*smoothstep(.018,.044,.066-y));
        float f = uFlash * max(0.,dot(dir,bolt)) * (1.-smoothstep(.165,.42,y));
        charge = f * exp(-dx*dx*30.);
        col += vec3(.76,.85,1.)*f*(.18*exp(-dx*dx*33.) + .37*exp(-d*88.)+
                1.8*exp(-d*720.));
    }

    // Anvil base, with a spiralling, lower wall cloud near the funnel.
    float base = max(.04,(420.-ro.y)*.001);
    vec2 v = off + rd.xz * (base/max(.044,y));
    float r = length(v);
    float angle = -.018*t - 1.55*log(1.+r);
    vec2 uv = sTurn(angle)*v*(1.12/(1.+r*.29));
    vec2 drift = sField(uv*2.95+.025*t).rg-.5;
    float billow = sCloud(uv*4.25 + drift*.69 + vec2(0.,t*.054));
    float detail = sCloud(uv*19.9+drift*1.4 - t*.095);
    float edge = r*(1.+sun*.30-.07*rd.x)
               + 1.26*(billow-.5) + .44*(detail-.5) + drift.x*.38;
    float layer = sin(edge*5.86 - 3.3*billow - .4);
    float bands = layer*.054 + pow(abs(sin(.6 + edge*3.0 - 1.5*billow)),8.)*.066;
    vec3 under = vec3(.075,.13,.18) + vec3(.11,.13,.135)*smoothstep(.04,2.7,edge);
    under += (.5-billow)*.22 + (detail-.5)*.115 + bands;
    under += warm*sun*(.10+.38*smoothstep(.1,3.2,edge));
    float rimLight = smoothstep(2.0,2.8,edge);
    under += (vec3(.035,.067,.085) + warm*sun*(.31+detail*.52))*rimLight;
    under += vec3(.34,.42,.49)*(uFlash*.72+.88*charge)*(.25+billow);
    // Shelf front. It curls back upon itself and receives side lighting
    // in the golden gap while the high cells shade its lower face.
    float arc = y - (.09+.062*sun+.016*rd.x*rd.x - .052*off.y + .04*off.x)
               + (.49-cloud)*.062 + .023*drift.x + .035*(detail-.5);
    vec3 lip = mix(vec3(.295,.38,.44), vec3(.836,.592,.423),sun);
    lip += (cloud-.49)*.22 + (detail-.47)*.13 - .105;
    lip += (.075 + .21*sun)*(1.-smoothstep(-.01,.019,arc));
    lip -= .12*smoothstep(0.,.054,arc);
    lip += (.72*uFlash+charge) * vec3(.32,.4,.5);
    col = mix(col,lip,smoothstep(-.016,.014,arc));
    float bank = (1.-smoothstep(2.39,2.9,edge))*smoothstep(.025,.06,y);
    col = mix(col,under,bank);
    // Side lighting on banks of low scud moving under the main cell.
    vec2 scud = rd.xz/(.21+y)*2.8 + off*.4 - wind*1.64;
    float shreds = uQuality>.35 ? sCloud(scud*1.34 + 12.) : .5;
    vec3 lower = vec3(.115,.158,.217)+warm*.44*sun + uFlash*vec3(.19,.26,.3);
    lower += (shreds-.45)*.2;
    float wisp = smoothstep(.568,.77,shreds - .28*sun + .08*(detail-.5))
                *smoothstep(.022,.118,y)*(1.-smoothstep(.135,.282,y));
    col = mix(col,lower,wisp*.73);
    return mix(horizon(rd),col,smoothstep(0.,.043,rd.y));
}
`;
