// Each instance paints an ellipse on the ground in county coordinates.
// RGB holds additive light. Alpha holds the contact shadow, so the field can
// follow a moving pickup or a collapsed barn without a second shadow camera.
function makeGroundLights(gl,program){
  const {p}=program(`#version 300 es
    layout(location=0) in vec4 rect;
    layout(location=1) in vec2 axes;
    layout(location=2) in vec4 energy;
    out vec2 delta;
    flat out vec4 col;
    void main(){
      delta=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;
      vec2 shift=mat2(axes.y,-axes.x,axes)*rect.zw*delta;
      gl_Position=vec4((rect.xy+shift)/1024.,0.,1.);
      col=energy;
    }`,`#version 300 es
    precision highp float;
    in vec2 delta;
    flat in vec4 col;
    out vec4 pixel;
    void main(){
      float d=dot(delta,delta);
      float a=max(0.,1.-d);
      pixel=vec4(col.rgb*a*a/(1.+d*3.),col.w*a*a);
    }`);
  const target=gl.TEXTURE_2D,fb=gl.createFramebuffer(),texture=gl.createTexture();
  gl.activeTexture(gl.TEXTURE5);gl.bindTexture(target,texture);
  gl.texImage2D(target,0,gl.RGBA8,1536,1536,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,target,texture,0);
  const buf=gl.createBuffer(),vao=gl.createVertexArray();
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf);
  const instances=new Float32Array(10000*10);
  gl.bufferData(gl.ARRAY_BUFFER,instances.byteLength,gl.DYNAMIC_DRAW);
  for(let i=0;i<3;i++){
    gl.vertexAttribPointer(i,i===1?2:4,gl.FLOAT,false,40,[0,16,24][i]);
    gl.enableVertexAttribArray(i);gl.vertexAttribDivisor(i,1);
  }
  gl.bindVertexArray(null);
  let cursor;
  function add(x,z,w,h,sin,cos,r,g,b,a){
    if(cursor>=instances.length)return;
    instances[cursor++]=x;instances[cursor++]=z;
    instances[cursor++]=w;instances[cursor++]=h;
    instances[cursor++]=sin;instances[cursor++]=cos;
    instances[cursor++]=r;instances[cursor++]=g;
    instances[cursor++]=b;instances[cursor++]=a;
  }
  return function(s,visible,pulses,rig){
    cursor=0;
    for(const o of s.objects){
      if(o.destroyed&&!o.structural || !visible(o.x,o.z,o.r+25))continue;
      const {kind,x,z,sy,cy,r}=o;
      if(o.structural){
        const m=o.destroyed?.68:1;
        add(x,z,r*1.86,r*1.86,0,1,0,0,0,.86*m);
        if(!o.dark && !o.stage){
          if(kind==='shop'){
            for(const part of o.trimmed)if(part[11]>.92&&part[2]<6&&part[4]>1)
              add(part[1],part[3],8,8,0,1,.81,.48,.145,0);
            add(x,z+r*.79,14,11,0,1,.62,.28,.079,0);
          }
          for(const part of o.parts)if(part[11]>.2 && part[2]<4.8){
            add(part[1],part[3],5.4,5.4,0,1,.28,.125,.033,0);
          }
        }
      }else if(kind==='tree'){
        add(x,z,r*2.35,r*2.35,0,1,0,0,0,.60);
        add(x,z,2.2,2.2,0,1,0,0,0,.85);
      }else if(kind==='car'){
        add(x,z,2.65,5.5,sy,cy,0,0,0,1.2);
        if(o.traffic){
          add(x+sy*12,z+cy*12,5.7,12.6,sy,cy,.66,.58,.36,0);
          add(x+sy*5,z+cy*5,2.9,5,sy,cy,.48,.42,.34,0);
          add(x-sy*3,z-cy*3,2.3,3.8,sy,cy,.48,.035,.012,0);
        }
      }else if(kind==='pole'){
        const l=o.trimmed[o.trimmed.length-1];
        add(x,z,2.7,2.7,0,1,0,0,0,.7);
        if(l[11]>.9)add(l[1]+o.leanX*l[2],l[3]+o.leanZ*l[2],19,19,0,1,1.,.54,.17,0);
      }
    }
    if(rig){
      const {x,z,heading}=rig,sx=Math.sin(heading),cz=-Math.cos(heading);
      add(x,z,2.05,4.8,sx,cz,0,0,0,1.4);
      for(const i of [-1,1]){
        add(x+sx*17-i*cz*1.9,z+cz*17+i*sx*1.9,7.8,22,sx,cz,.46,.52,.46,0);
        add(x+sx*6-i*cz,z+cz*6+i*sx,3.1,6,sx,cz,.42,.39,.26,0);
      }
      add(x-sx*3.3,z-cz*3.3,3,3.3,sx,cz,rig.brake?.83:.32,.027,.01,0);
      for(const p of rig.probes)add(p.x,p.z,2,2,0,1,.75,.37,.064,.64);
    }
    for(let k=0;k<16;k+=4){
      const f=pulses[k+3];
      if(f>0)add(pulses[k],pulses[k+2],40,40,0,1,.8*f,2*f,3*f,0);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.viewport(0,0,1536,1536);
    gl.disable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(p);gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf);
    gl.bufferSubData(gl.ARRAY_BUFFER,0,instances,0,cursor);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,cursor/10);
    gl.bindVertexArray(null);gl.disable(gl.BLEND);
    gl.clearColor(0,0,0,1);
  };
}
