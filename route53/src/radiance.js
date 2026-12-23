// A small HDR panorama captured from the live weather. The sun is separated
// from the indirect lobe in the BRDF. Mip levels approximate specular spread.
// Unit 13 is the panorama. Unit 14 is a mipmapped normal / roughness array.
function makeRadiance(gl,program,tex,common,quad,hdr){
  const T=gl.TEXTURE_2D,A=gl.TEXTURE_2D_ARRAY,FB=gl.FRAMEBUFFER;
  const W=256,H=128;
  const dome=tex(13),fb=gl.createFramebuffer();
  gl.texParameteri(T,gl.TEXTURE_WRAP_S,gl.REPEAT);
  gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texStorage2D(T,9,hdr?gl.RGBA16F:gl.RGBA8,W,H);
  gl.bindFramebuffer(FB,fb);
  gl.framebufferTexture2D(FB,gl.COLOR_ATTACHMENT0,T,dome,0);
  if(gl.checkFramebufferStatus(FB)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Sky buffer unavailable');
  gl.bindFramebuffer(FB,null);
  const capture=program(quad,common+`
    in vec2 uv;
    uniform vec2 uRes;
  `+skyGLSL+`
    void main(){
      vec2 a=(uv-.5)*vec2(6.2831853,3.1415927);
      vec3 v=vec3(sin(a.x)*cos(a.y),sin(a.y),cos(a.x)*cos(a.y));
      vec3 c=sky(vec3(uEye.x,3.,uEye.z),v);
      vec3 ground=mix(vec3(.29,.264,.193),vec3(.057,.087,.142),uNight);
      c=mix(c,ground,smoothstep(.0,.21,-v.y));
      vec3 l=max(c,vec3(0.));
      l=l*l;
      outC=vec4(uHalf>.5?l:sqrt(l*.125),1.);
    }`);
  // Derive tangent-space normals by centred differences from periodic
  // height fields. Roughness comes from the same aggregate, grain or seam.
  const size=128,N=size*size;
  const data=new Uint8Array(N*4*16),h=new Float32Array(N);
  let seed=25319;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const limit=x=>Math.max(0,Math.min(1,x));
  const seam=(v,w)=>limit(1-Math.min(v%1,1-v%1)/w);
  for(let m=0;m<16;m++){
    for(let i=0;i<N;i++){
      const x=(i&127)/128,y=(i>>7)/128;
      const n=rand()-.5,b=rand()-.5;
      const lines=Math.sin(6.2831853*(x*22+.38*Math.sin(y*6.2831853)+.18*Math.cos(31.41593*x)));
      let rise=n*.17,r=.69+b*.14;
      if(m===1||m===13||m===3){
        rise=n*.34+b*.23+(n<-.43?-.17:0.);
        r=(m===3?.81:m===13?.45:.63)+rise*.37+b*.16;
      }else if(m===5||m===12){
        rise=lines*.23+n*.18;r=.71+lines*.09+b*.14;
      }else if(m===6||m===14){
        rise=.026*Math.sin(12.56637*y)+n*.005;r=.09+b*.045;
      }else if(m===7||m===8||m===10){
        const v=y*8,u=x*4+Math.floor(v)*.5;
        const gap=Math.max(seam(v,.095),m===8?0:seam(u,.05));
        rise=n*(m===8?.042:.174)-gap*.54;
        r=(m===8?.54:m===7?.59:.77)+gap*.13+b*.13;
      }else if(m===9||m===11){
        rise=(n*.022+lines*.026)*(m===9?1:.29);r=(m===9?.32:.184)+b*.072;
      }else if(m===2||m===4||m===15){
        rise=.6*n;r=.88+b*.18;
      }
      h[i]=rise;
      data[4*(m*N+i)+2]=Math.round(255*limit(r));
      data[4*(m*N+i)+3]=Math.round(255*limit(rise+.5));
    }
    for(let i=0;i<N;i++){
      const j=4*(m*N+i),row=i&~127;
      data[j]=Math.round(255*limit(.5+.5*(h[row|((i-1)&127)]-h[row|((i+1)&127)])));
      data[j+1]=Math.round(255*limit(.5+.5*(h[(i-128)&(N-1)]-h[(i+128)&(N-1)])));
    }
  }
  gl.activeTexture(gl.TEXTURE0+14);
  gl.bindTexture(A,gl.createTexture());
  gl.texStorage3D(A,8,gl.RGBA8,size,size,16);
  gl.texSubImage3D(A,0,0,0,0,size,size,16,gl.RGBA,gl.UNSIGNED_BYTE,data);
  gl.texParameteri(A,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.generateMipmap(A);
  let stamp=-100,night=-1,flash=0,px=0,pz=0;
  return (bind,opts,s,eye)=>{
    const t=opts.time,n=opts.night||0,x=eye[0]-s.x,z=eye[2]-s.z;
    if(t>=stamp&&t-stamp<.21&&Math.abs(n-night)<.05&&Math.abs(flash-opts.flash)<.1
      &&Math.hypot(px-x,pz-z)<32)return;
    stamp=t;night=n;flash=opts.flash;px=x;pz=z;
    gl.bindFramebuffer(FB,fb);
    gl.viewport(0,0,W,H);
    gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);
    const l=bind(capture);
    gl.uniform2f(l.uRes,W,H);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.bindFramebuffer(FB,null);
    gl.activeTexture(gl.TEXTURE0+13);gl.bindTexture(T,dome);
    gl.generateMipmap(T);
  };
}

const imageLightGLSL=`
  uniform sampler2D uDome;
  uniform highp sampler2DArray uFinish;
  vec3 radiance(vec3 v,float lod){
    vec2 st=vec2(atan(v.x,v.z+.000001)*.15915494,asin(clamp(v.y,-1.,1.))*.31830989)+.5;
    vec3 e=textureLod(uDome,st,lod).rgb;
    return uHalf>.5?e:e*e*8.;
  }
  vec3 fresnel5(vec3 f0,float cosA){
    float r=clamp(1.-cosA,0.,1.);
    return f0+(1.-f0)*r*r*r*r*r;
  }
  // Trowbridge-Reitz distribution, height-correlated Smith masking.
  vec3 microfacet(float a,float nh,float nv,float nl,vec3 F){
    float a2=a*a;
    float b=1.+nh*nh*(a2-1.);
    float D=a2/(3.14159265*b*b);
    float gv=nl*sqrt(nv*nv*(1.-a2)+a2);
    float gl=nv*sqrt(nl*nl*(1.-a2)+a2);
    return D*F*(.5/max(.0001,gv+gl));
  }
`;
