// The simulation owns damaging fragments. This draw call adds light material
// that tumbles through the near-ground wind without entering collision lists.
function makeChaff(gl) {
  const vertex = `#version 300 es
precision highp float;
precision highp int;
uniform highp usampler2D uAtlas;
uniform mat4 uView;
uniform vec2 uOrigin;
uniform vec2 uDrift;
uniform float uTurn;
uniform float uRadius;
uniform float uFlash;
out vec3 vColor;

uint scramble(uint i) {
  uint n = i * 747796405u + 2891336453u;
  uint b = ((n >> ((n >> 28u) + 4u)) ^ n) * 277803737u;
  return (b >> 22u) ^ b;
}
vec4 rnd(uint n) {
  return vec4((uvec4(n) >> uvec4(0,8,16,24)) & 255u) / 256.;
}

void main() {
  const float tau = 6.283185307;
  uint id = uint(gl_InstanceID);
  vec4 r = rnd(scramble(id + 30477u));
  vec4 shape = rnd(scramble(id + 1037u));
  ivec2 size = textureSize(uAtlas, 0);
  int track = gl_InstanceID % size.y;
  int material = track % 5;
  float seconds = float(texelFetch(uAtlas, ivec2(0,track),0).w) * (24./65535.);
  float life = uTurn * (.83 + .36*r.x)/seconds + r.y;
  float age = fract(life);

  // Change entry azimuth only while the previous fleck has shrunk away.
  float a = tau*fract(r.z + floor(life)*.618034);
  float c = cos(a), s = sin(a);
  float f = age * float(size.x-1);
  int i = min(int(f),size.x-2);
  vec3 p = mix(vec3(texelFetch(uAtlas,ivec2(i,track),0).xyz),
               vec3(texelFetch(uAtlas,ivec2(i+1,track),0).xyz),fract(f)) / 65535.;
  vec2 offset = mat2(c,-s,s,c) * ((p.xz-.5)*7.) * (.85 + .34*r.w) * uRadius;
  float h = p.y * 6. * uRadius * (.71 + .59*shape.w);
  vec2 tilt = clamp(uDrift/40.,vec2(-1),vec2(1)) * h * .16 * (1.-.35*min(1.,h/400.));
  vec2 xz = uOrigin + offset - tilt - uDrift * (.035 + age * .13);
  vec3 center = vec3(xz.x, h+.035, xz.y);

  // Tangential flight with independent roll and pitch, including thin
  // splinters and sheets turning edge-on as they catch the light.
  float spin = uTurn * (1.3 + 3.8*shape.x) + tau*shape.z;
  float yaw = a + spin*.47;
  vec3 tangent = normalize(vec3(offset.y,.14*uRadius,-offset.x));
  vec3 dir = normalize(.58*tangent + vec3(cos(yaw),.62*cos(1.725*spin),sin(yaw)));
  vec3 axis = normalize(vec3(dir.z,0.,-dir.x));
  vec3 side = cos(spin)*axis + sin(spin)*cross(dir,axis);
  vec3 normal = cross(dir,side);
  vec2 dims;
  vec3 base;
  if (material==0) {
    dims = vec2(.37,.24);
    base = mix(vec3(.49,.41,.31),vec3(.92,.91,.83),shape.w);
  } else if (material==1) {
    dims = vec2(.24,.14);
    base = mix(vec3(.15,.21,.085),vec3(.66,.46,.13),shape.z);
  } else if (material==2) {
    dims = vec2(.93,.102);
    base = mix(vec3(.33,.20,.105),vec3(.88,.68,.36),shape.x);
  } else if (material==3) {
    dims = vec2(.66,.31);
    base = mix(vec3(.095,.105,.12),vec3(.39,.23,.15),shape.z);
  } else {
    dims = vec2(.21,.145);
    base = vec3(.24,.16,.092);
  }

  vec2 uv = vec2(gl_VertexID & 1,gl_VertexID >> 1)-.5;
  uv.x += (shape.z-.5)*uv.y*.49;
  uv.y *= 1. + uv.x*(shape.x-.5);
  float span = (.49 + .91*shape.y*shape.y) * (.99+.022*uRadius);
  span *= smoothstep(0.,.07,age) * (1.-smoothstep(.76,1.,age));
  vec3 pos = center + span*(dir*dims.x*uv.x + side*dims.y*uv.y);
  gl_Position = uView * vec4(pos,1.);
  float sun = abs(dot(normal,normalize(vec3(-.62,.45,-.64))));
  vec3 lit = base*(vec3(.42,.47,.54)+vec3(.62,.51,.38)*sun);
  vColor = lit + vec3(.52,.63,.76)*uFlash*(.26+.51*sun);
}`;
  const fragment = `#version 300 es
precision highp float;
in vec3 vColor;
uniform float encodeHDR,develop;
out vec4 color;
uniform float moon;
void main(){
  vec3 c=max(vColor,vec3(0.));
  if(develop>.5)c*=mix(vec3(1.),vec3(.26,.41,.73),moon);
  color=vec4(develop<.5?sqrt(c/3.):encodeHDR>.5?c*c:c*.35355339,1.);
}`;

  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const stage = gl.createShader(type);
    gl.shaderSource(stage, source);
    gl.compileShader(stage);
    if (!gl.getShaderParameter(stage, gl.COMPILE_STATUS)) {
      throw new Error('Chaff shader: ' + gl.getShaderInfoLog(stage));
    }
    gl.attachShader(program, stage);
    gl.deleteShader(stage);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error('Chaff program: ' + gl.getProgramInfoLog(program));
  }
  const loc = name => gl.getUniformLocation(program, name);
  const develop=loc('develop'),encodeHDR=loc('encodeHDR'),moon=loc('moon');
  const view = loc('uView'), radius = loc('uRadius'), flashLoc = loc('uFlash');
  const origin = loc('uOrigin'), drift = loc('uDrift'), turn = loc('uTurn');
  const vao = gl.createVertexArray(), texture = gl.createTexture();
  const raw = atob(chaffAtlas.data);
  const samples = new Uint16Array(raw.length/2);
  for (let i=0; i<samples.length; i++) {
    samples[i] = raw.charCodeAt(i*2) | (raw.charCodeAt(i*2+1)<<8);
  }
  gl.useProgram(program);
  gl.uniform1i(loc('uAtlas'), 6);
  gl.activeTexture(gl.TEXTURE6);
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16UI,chaffAtlas.width,chaffAtlas.height,
    0,gl.RGBA_INTEGER,gl.UNSIGNED_SHORT,samples);
  gl.activeTexture(gl.TEXTURE0);

  let clock = 0, last = 0;
  function drawChaff(viewProj,sim,quality,flash,film,hdr,night) {
    // Integrate the phase. Multiplying total elapsed time by varying wind
    // speed directly would make every fragment teleport during a level-up.
    const r = Math.max(1,sim.radius);
    const rate = (sim.mph || 108)*.44704/r * (1+.49*(sim.burst || 0));
    if (sim.time<last || sim.time-last>1) clock = sim.time*rate;
    else clock += (sim.time-last)*rate;
    last = sim.time;
    gl.useProgram(program);
    gl.bindVertexArray(vao);
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.uniform1f(develop,+film);gl.uniform1f(encodeHDR,+hdr);gl.uniform1f(moon,night);
    gl.uniformMatrix4fv(view,false,viewProj);
    gl.uniform2f(origin,sim.x,sim.z);
    gl.uniform2f(drift,sim.vx || 0,sim.vz || 0);
    gl.uniform1f(turn,clock);
    gl.uniform1f(radius,r);
    gl.uniform1f(flashLoc,flash || 0);
    const count = Math.round((520 + 10*r)*(.57+.43*quality));
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,count);
    gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE0);
  }
  drawChaff.dispose = () => {
    gl.deleteTexture(texture);
    gl.deleteVertexArray(vao);
    gl.deleteProgram(program);
  };
  return drawChaff;
}
