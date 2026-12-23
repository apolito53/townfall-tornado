// A tuft is rooted on a jittered county grid. Its tips follow a travelling
// gust, bent toward the moving funnel. Short lawns and ripening wheat share
// the same atlas but the road mask and damage scar suppress them both.
function makePrairie(gl,program){
  const {p,loc:l}=program(`#version 300 es
    precision highp float;
    precision highp sampler2D;
    uniform vec3 eye;
    uniform vec2 storm,origin;
    uniform float time,radius,night,flash,reach,surge;
    uniform int side;
    uniform mat4 vp,sun;
    uniform sampler2D noiseMap,planting,damage,shadowMap,pools;
    out vec2 uv;
    out vec3 light;
    void main(){
      // Keep the same spacing when switching quality. Only range changes.
      vec2 cell=floor(eye.xz*2.)+vec2(gl_InstanceID%side,gl_InstanceID/side)-float(side/2);
      vec4 seed=texelFetch(noiseMap,ivec2(cell)&255,0);
      vec2 root=(cell+seed.xy)*.50;
      vec4 clip=vp*vec4(root.x,0.,root.y,1.);
      gl_Position=vec4(-2.,-2.,0.,1.);
      if(clip.w<-.7||abs(clip.x)>clip.w+1.8||abs(clip.y)>clip.w+1.8)return;
      float dist=length(root-eye.xz);
      if(dist>reach)return;
      vec2 land=textureLod(planting,(root-origin)/256.+.5,0.).rg;
      if(land.x<.77)return;
      float fieldMask=smoothstep(0.,85.,max(max(-root.x-240.,root.x-165.),max(-root.y-277.,root.y-411.)));
      fieldMask*=smoothstep(37.,90.,length(root-vec2(19.,463.)));
      float crop=land.y*fieldMask;
      if(land.y<.5 && (dist>23. || seed.y>.51))return;
      float scar=textureLod(damage,root/2400.+.5,0.).x;
      vec4 soil=textureLod(noiseMap,(root*.26+.5)/256.,0.);
      float vigor=smoothstep(.095,.83,soil.x+seed.z*.32-scar*2.5);
      if(vigor<.04)return;
      vec2 core=storm-root;
      // Use the simulation's surge and inward/tangential proportions. The
      // lighter stems respond to wind outside the structural damage zone.
      float speed=clamp(radius*(1.86+1.15*surge)/max(1.,length(core)),.0,1.);
      vec2 force=mat2(.468,.884,-.884,.468)*core/max(length(core),.1);
      vec2 wind=mix(vec2(.98,.23),force,smoothstep(.06,.72,speed));
      // Advect a fixed wind front. Multiplying the rotating force by total
      // elapsed time would make the wave texture jump as the storm moves.
      vec2 wave=textureLod(noiseMap,(root*.24-vec2(1.24,.36)*time)/256.,0.).xy;
      float sway=clamp(.79*speed+wave.x*.41+wave.y*.1+.09*seed.w,.06,.974);
      float reachHere=mix(23.,reach,land.y);
      float fade=(1.-smoothstep(reachHere*.66,reachHere,dist))*(1.-smoothstep(14.,28.,eye.y));
      float h=fade*vigor*(.55+.34*soil.y+.56*seed.z)*mix(.144,.445+.36*fieldMask,land.y);
      vec2 corner=vec2(gl_VertexID&1,gl_VertexID>>1);
      vec2 width=normalize(vec2(vp[0].x,vp[2].x));
      vec2 xy=root+width*(corner.x-.5)*(.31+.315*land.y+.21*seed.w);
      xy+=(corner.x-.5)*vec2(-width.y,width.x)*(.41*seed.w-.205);
      xy+=corner.y*h*(wind*sway+width*(seed.x-.5)*.14);
      vec3 pt=vec3(xy.x,.026-land.y*.031+corner.y*h*sqrt(1.-sway*sway),xy.y);
      vec2 row=vec2(floor(seed.z*3.999),step(.78,crop+soil.w*.86));
      uv=(row+corner)/vec2(4.,2.);
      gl_Position=vp*vec4(pt,1.);
      // Use the county's own parcel seed, so transitions to the flat field
      // beyond the verge have the same soil and grain colors.
      vec2 q=mat2(.999,.034,-.034,.999)*root;
      vec2 field=floor((q+42.)/vec2(140.,205.));
      vec3 pick=textureLod(noiseMap,(field+.5)/256.,0.).rgb;
      float ripe=smoothstep(.36,.8,pick.g)*crop;
      vec3 base=mix(vec3(.426,.508,.229),vec3(.692,.538,.216),ripe);
      base+=vec3(.14,.035,-.019)*(soil.y-.42);
      base*=.74+seed.w*.31+.32*soil.z;
      vec3 sh=(sun*vec4(pt,1.)).xyz*.5+.5;
      float shade=1.;
      if(all(lessThan(abs(sh-.5),vec3(.50))))
        shade=step(sh.z-.00047,textureLod(shadowMap,sh.xy,0.).x);
      vec4 pool=textureLod(pools,root/2048.+.5,0.);
      vec3 key=mix(vec3(.74,.483,.28),vec3(.136,.24,.42),night);
      vec3 ambient=mix(vec3(.37,.46,.59),vec3(.134,.205,.357),night);
      light=base*(ambient+key*shade*(1.-.54*speed))*(1.-pool.a*.61);
      light+=pool.rgb*(.14+.44*night)+vec3(.38,.46,.67)*flash;
      light*=mix(.71,1.22+.34*wave.x,corner.y);
    }`,`#version 300 es
    precision highp float;
    precision highp sampler2D;
    uniform sampler2D blades;
    in vec2 uv;
    in vec3 light;
    uniform float encodeHDR,develop;
out vec4 color;
    void main(){
      vec4 b=texture(blades,uv,-.94);
      if(b.a<.24)discard;
      vec3 c=light*(.715+.51*b.r+.21*b.g);
      color=vec4(develop<.5?sqrt(c/3.):encodeHDR>.5?c*c:c*.35355339,1.);
    }`);
  const T=gl.TEXTURE_2D;
  function map(unit,size,h){
    const c=document.createElement('canvas');
    c.width=size;c.height=h;
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(T,gl.createTexture());
    gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(T,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(T,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(T,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    return c.getContext('2d');
  }
  const grass=map(12,512,256);
  let seed=53;
  const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  // Draw eight different tufts. The second row carries seed heads.
  for(let j=0;j<8;j++){
    grass.setTransform(1,0,0,1,(j%4)*128,(j>>2)*128);
    for(let i=0;i<29;i++){
      const x=13+rand()*102, top=32+rand()*74, y=top*(1-.56*Math.abs(x-64)/64);
      const bend=(rand()-.5)*30+(x-64)*.16;
      const tip=Math.max(2,Math.min(126,x+bend)),w=.68+rand()*1.47;
      grass.fillStyle='rgb('+Math.floor(60+rand()*195)+',0,0)';
      grass.beginPath();grass.moveTo(x-w,0);
      grass.quadraticCurveTo(x-w,y*.73,tip,y);
      grass.quadraticCurveTo(x+w,y*.63,x+w,0);grass.fill();
      if(j>=4&&i%5===0){
        grass.fillStyle='#ff0';
        grass.beginPath();grass.ellipse(tip,y,1.39,7,-bend*.018,0,Math.PI*2);grass.fill();
      }
    }
  }
  gl.texImage2D(T,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,grass.canvas);
  gl.generateMipmap(T);
  gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  const mask=map(11,512,512);
  gl.activeTexture(gl.TEXTURE0);
  let ox,oz,county;
  // Cache just 256 m around the roadside camera. Red is plantable area,
  // green distinguishes full-height field vegetation from mown turf.
  function refresh(town,sim,eye){
    county=town;ox=Math.round(eye[0]/64)*64;oz=Math.round(eye[2]/64)*64;
    mask.setTransform(2,0,0,2,256-ox*2,256-oz*2);
    mask.fillStyle='#ff0';mask.fillRect(ox-128,oz-128,256,256);
    for(const turf of [true,false]){
      mask.fillStyle=turf?'#f00':'#000';
      for(const a of town.scenery){
        if((a[13]===2)!==turf)continue;
        const w=a[4]/2+.34,d=a[6]/2+.34;
        if(Math.abs(a[1]-ox)>128+w+d || Math.abs(a[3]-oz)>128+w+d)continue;
        mask.save();mask.translate(a[1],a[3]);mask.rotate(-a[8]);
        mask.fillRect(-w,-d,2*w,2*d);mask.restore();
      }
    }
    for(const o of sim.objects)if(o.structural&&Math.abs(o.x-ox)<175&&Math.abs(o.z-oz)<175){
      const r=o.r*.85;
      mask.fillRect(o.x-r,o.z-r,r*2,r*2);
    }
    gl.activeTexture(gl.TEXTURE11);
    gl.texImage2D(T,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,mask.canvas);
    gl.activeTexture(gl.TEXTURE0);
  }
  return function drawGrass(town,sim,matrix,sun,eye,opts,film,hdr){
    if(opts.quality<.25||eye[1]>=28)return;
    if(town!==county||Math.abs(eye[0]-ox)>70||Math.abs(eye[2]-oz)>70)refresh(town,sim,eye);
    const side=opts.quality>.6?152:104;
    gl.useProgram(p);gl.uniform1f(l.develop,+film);gl.uniform1f(l.encodeHDR,+hdr);
    gl.uniformMatrix4fv(l.vp,false,matrix);
    gl.uniformMatrix4fv(l.sun,false,sun);
    gl.uniform3fv(l.eye,eye);gl.uniform2f(l.origin,ox,oz);
    gl.uniform2f(l.storm,sim.x,sim.z);gl.uniform1f(l.radius,sim.radius);
    gl.uniform1f(l.time,opts.time);gl.uniform1f(l.night,opts.night||0);gl.uniform1f(l.flash,opts.flash);
    gl.uniform1f(l.surge,Math.sin(Math.PI*sim.burst));
    gl.uniform1f(l.reach,side*.25);gl.uniform1i(l.side,side);
    gl.uniform1i(l.noiseMap,0);gl.uniform1i(l.damage,1);gl.uniform1i(l.shadowMap,2);
    gl.uniform1i(l.pools,5);gl.uniform1i(l.planting,11);gl.uniform1i(l.blades,12);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,side*side);
  };
}
