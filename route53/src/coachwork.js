// A small metre-based mesh builder for parts that need detail at arm's length.
// Static trim, the wheel, and the moving sleeves have separate vertex buffers.
function coachwork(){
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
  const mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
  const norm=a=>mul(a,1/(Math.hypot(...a)||1));
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const axis=[[1,0,0],[0,1,0],[0,0,1]],zero=[0,0,0];
  let basis=axis,origin=zero,data=new Float32Array(12*3072),count=0;
  function rotate(p){
    if(basis===axis)return p;
    const [x,y,z]=basis;
    return [0,1,2].map(i=>x[i]*p[0]+y[i]*p[1]+z[i]*p[2]);
  }
  function group(center,[x=0,y=0,z=0],fn){
    const old=basis,start=origin;
    const a=Math.cos(x),b=Math.sin(x),c=Math.cos(y),d=Math.sin(y),e=Math.cos(z),f=Math.sin(z);
    origin=add(origin,rotate(center));
    basis=[rotate([c*e,c*f,-d]),rotate([b*d*e-a*f,b*d*f+a*e,b*c]),rotate([a*d*e+b*f,a*d*f-b*e,a*c])];
    fn();origin=start;basis=old;
  }
  function vertex(p,n,c,g,uv=zero){
    p=rotate(p);n=rotate(n);
    if(count>=data.length){const larger=new Float32Array(data.length*2);larger.set(data);data=larger}
    data[count++]=origin[0]+p[0];data[count++]=origin[1]+p[1];data[count++]=origin[2]+p[2];
    data[count++]=n[0];data[count++]=n[1];data[count++]=n[2];
    data[count++]=(c>>16&255)/255;data[count++]=(c>>8&255)/255;data[count++]=(c&255)/255;
    data[count++]=g;data[count++]=uv[0];data[count++]=uv[1];
  }
  function tri(a,b,c,color,glow=0,n=null){
    const f=n?null:norm(cross(sub(b,a),sub(c,a)));
    vertex(a,f||n[0],color,glow);vertex(b,f||n[1],color,glow);vertex(c,f||n[2],color,glow);
  }
  function quad(a,b,c,d,color,glow=0){
    tri(a,b,c,color,glow);tri(c,d,a,color,glow);
  }
  function panel(w,h,channel,top=0,bottom=1){
    const corners=[[-w,h,0],[w,h,0],[w,-h,0],[-w,-h,0]],uv=[[0,top],[1,top],[1,bottom],[0,bottom]];
    for(const i of [0,3,1,1,3,2])vertex(mul(corners[i],.5),axis[2],0xffffff,channel,uv[i]);
  }
  function box(p,size,color,rotation=zero,bevel=0,glow=0){
    const half=mul(size,.5),r=Math.min(bevel,Math.min(...half)*.96);
    // Six inset faces, twelve bevel strips, eight corner triangles.
    function draw(){
      const point=(i,s)=>[0,1,2].map(k=>s[k]*(half[k]-(i===k?0:r)));
      for(let i=0;i<3;i++)for(const side of [-1,1]){
        const j=(i+1)%3,k=(i+2)%3;
        function corner(y,z){const s=[];s[i]=side;s[j]=y;s[k]=z;return s}
        const a=corner(-1,-1),b=corner(1,-1),c=corner(1,1),d=corner(-1,1);
        quad(point(i,a),point(i,b),point(i,c),point(i,d),color,glow);
        if(r)for(const s of [a,b]){
          const t=s.slice();t[k]=1;
          quad(point(i,s),point(i,t),point(j,t),point(j,s),color,glow);
        }
        if(r&&i===0)for(const s of [a,b,c,d])tri(point(0,s),point(1,s),point(2,s),color,glow);
      }
    }
    group(p,rotation,draw);
  }
  function ringStrip(first,next,color,glow){
    for(let j=0;j<first.length;j++){
      const k=(j+1)%first.length,a=first[j],b=first[k],c=next[k],d=next[j];
      for(const v of [a,b,c,c,d,a])vertex(v[0],v[1],color,glow);
    }
  }
  function oval(center,radii,color,rotation=zero,glow=0,segments=16){
    group(center,rotation,()=>{
      const rows=Math.max(5,Math.ceil(segments*.5));
      let last;
      for(let i=0;i<=rows;i++){
        const a=Math.PI*(i/rows-.5),ring=[];
        for(let j=0;j<segments;j++){
          const u=j*2*Math.PI/segments,v=[Math.cos(u)*Math.cos(a),Math.sin(a),Math.sin(u)*Math.cos(a)];
          ring.push([v.map((x,k)=>x*radii[k]),norm(v.map((x,k)=>x/radii[k]))]);
        }
        if(last)ringStrip(last,ring,color,glow);
        last=ring;
      }
    });
  }
  function tube(points,radius,color,segments=10,glow=0){
    const n=points.length,loop=n>2&&Math.hypot(...sub(points[0],points[n-1]))<1e-6;
    let side,first,last;
    for(let i=0;i<n;i++){
      const p=points[i],r=typeof radius==='number'?radius:radius[i];
      const dir=norm(sub(points[i===n-1?loop?1:i:i+1],points[i===0?loop?n-2:0:i-1]));
      if(!side)side=Math.abs(dir[1])>.9?axis[0]:axis[1];
      const u=norm(cross(dir,side));side=cross(u,dir);
      const ring=[];
      for(let j=0;j<segments;j++){
        const a=j*2*Math.PI/segments,v=add(mul(side,Math.cos(a)),mul(u,Math.sin(a)));
        ring.push([add(p,mul(v,r)),v]);
      }
      if(i===0)first=ring;
      if(last)ringStrip(last,loop&&i===n-1?first:ring,color,glow);
      if(!loop&&(i===0||i===n-1))for(let j=0;j<segments;j++)
        tri(p,ring[j][0],ring[(j+1)%segments][0],color,glow);
      last=ring;
    }
  }
  const rod=(a,b,r,c,r2=r,segments=12,glow=0)=>tube([a,b],[r,r2],c,segments,glow);
  return {box,tri,quad,rod,tube,oval,panel,group,reset(){count=0},vertices(){return data.subarray(0,count)}};
}
