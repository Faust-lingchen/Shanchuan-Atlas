// A port may lie exactly on a coast edge. Start the raster search in
// incident dry land, without snapping or moving the original endpoint.
function routeLandCell([x,y],{W,H,land}){
  for(const j of Number.isInteger(y)?[y,y-1]:[Math.floor(y)]){
    for(const i of Number.isInteger(x)?[x,x-1]:[Math.floor(x)]){
      if(i>=0&&j>=0&&i<W&&j<H&&land[j*W+i])return j*W+i;
    }
  }
  return -1;
}
// Self-contained for the offline Blob worker. Each search stays near the
// drawn centreline. Raster costs propose paths, never replace saved routes.
function searchTerrainRoutes({W,H,land,domain,meters,step,legs,radius,wet,grade,kind,growth=false,corridor=false}){
  const rail=kind==="rail",fast=grade==="fast"||grade==="express";
  const profiles=[
    {key:"trace",lateral:24,grade:.52,relief:.28,water:13},
    {key:"gentle",lateral:1.6,grade:3.6,relief:1.15,water:24},
    {key:"short",lateral:.36,grade:.10,relief:.05,water:6}
  ];
  if(growth)profiles.shift();
  const results=profiles.map(({key})=>({key,parts:[]}));
  const moves=[];
  for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++){
    const d=Math.hypot(x,y);
    if(d>0&&d<2.3&&d!==2)moves.push([x,y,d]);
  }
  const cell=(x,y)=>Math.min(H-1,Math.max(0,Math.floor(y)))*W+Math.min(W-1,Math.max(0,Math.floor(x)));
  function field(path){
    let l=W,t=H,r=0,b=0;
    for(const [x,y] of path){l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);b=Math.max(b,y);}
    const x0=Math.max(0,Math.floor(l-radius-1)),y0=Math.max(0,Math.floor(t-radius-1));
    const X=Math.min(W,Math.ceil(r+radius+1))-x0,Y=Math.min(H,Math.ceil(b+radius+1))-y0;
    const stride=Math.max(1,Math.ceil(Math.sqrt(X*Y/380000))),nx=Math.ceil(X/stride),ny=Math.ceil(Y/stride),n=nx*ny;
    const at=([x,y])=>Math.min(ny-1,Math.floor((y-y0)/stride))*nx+Math.min(nx-1,Math.floor((x-x0)/stride));
    const point=i=>[Math.min(W-.5,x0+(i%nx+.5)*stride),Math.min(H-.5,y0+(Math.floor(i/nx)+.5)*stride)];
    function endpoint(p){
      if(wet)return at(p);
      const i=routeLandCell(p,{W,H,land});
      return i<0?-1:at([i%W+.5,Math.floor(i/W)+.5]);
    }
    const start=path[0],end=path.at(-1),a=endpoint(start),z=endpoint(end);
    const band=new Float32Array(n).fill(1e8);
    // Chamfer distance to the original curve, in search cells.
    for(let i=1;i<path.length;i++){
      const p=path[i-1],q=path[i],dx=q[0]-p[0],dy=q[1]-p[1],m=Math.max(1,Math.ceil(Math.hypot(dx,dy)*2/stride));
      for(let j=0;j<=m;j++)band[at([p[0]+dx*j/m,p[1]+dy*j/m])]=0;
    }
    for(const sign of [1,-1]){
      for(let k=0;k<n;k++){
        const i=sign>0?k:n-1-k,x=i%nx,j=i-sign*nx;
        const prev=sign>0?x>0:x<nx-1,next=sign>0?x<nx-1:x>0;
        if(prev)band[i]=Math.min(band[i],band[i-sign]+1);
        if(j>=0&&j<n)band[i]=Math.min(band[i],band[j]+1,
          prev?band[j-sign]+Math.SQRT2:1e8,next?band[j+sign]+Math.SQRT2:1e8);
      }
    }
    const state=new Uint8Array(n),height=new Float32Array(n),side=new Float32Array(n);
    const norm=(rail?1.55:fast?2:3)*10*step;
    for(let i=0;i<n;i++){
      const f=band[i]*stride/radius;
      if(f>1)continue;
      band[i]=f*f;
      const [x,y]=point(i),j=cell(x,y);
      if(domain&&!domain[j])continue;
      if(!land[j]){if(wet)state[i]=2;continue;}
      state[i]=1;height[i]=meters[j];
      const gap=Math.max(2,stride);
      let high=0,low=0,water=0;
      for(const [dx,dy] of [[gap,0],[-gap,0],[0,gap],[0,-gap]]){
        const k=cell(x+dx,y+dy);
        if(!land[k]){water++;continue;}
        const dz=meters[k]-height[i];high+=Math.max(0,dz);low+=Math.max(0,-dz);
      }
      // Low ridges and valley floors are preferred to exposed slopes.
      side[i]=Math.min(6,(low+.22*high)/(4*gap*norm))+(wet ? .25 : 1.2)*water;
    }
    return {a,z,n,nx,ny,point,stride,side,band,state,height,norm,start,end};
  }
  // The grid's 16 headings can add doglegs to a nearly straight, flat
  // connector. Keep the exact chord only within one cell of the sketch,
  // on continuous land with negligible relief. Curves are checked again
  // after joining the legs, since the final tangents can move a span.
  function levelChord(path){
    const a=path[0],b=path.at(-1),dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy);
    if(d<1)return false;
    let prev=0;
    for(const [x,y] of path){
      const s=((x-a[0])*dx+(y-a[1])*dy)/d;
      if(s<prev-1e-6||Math.abs((x-a[0])*dy-(y-a[1])*dx)>d)return false;
      prev=s;
    }
    const n=Math.ceil(d*2),eps=step*(rail?1:2);
    let low=Infinity,high=-Infinity;
    for(let j=0;j<n;j++){
      const t=(j+.5)/n,x=a[0]+dx*t,y=a[1]+dy*t;
      for(const k of [cell(x,y),cell(x-1,y),cell(x+1,y),cell(x,y-1),cell(x,y+1)]){
        if(!land[k]||domain&&!domain[k])return false;
        low=Math.min(low,meters[k]);high=Math.max(high,meters[k]);
        if(high-low>eps)return false;
      }
    }
    return true;
  }
  let budget=2200000;
  function search(f,profile){
    const {a,z,n,nx,ny,point,stride,side,band,state,height,norm,start,end}=f;
    if(!state[a]||!state[z])return null;
    if(a===z)return [start,end];
    const gx=z%nx,gy=Math.floor(z/nx);
    const cost=new Float64Array(n).fill(Infinity),parent=new Int32Array(n).fill(-1);
    const closed=new Uint8Array(n),heap=[],keys=[];
    function push(i,key){
      let p=heap.length;
      while(p){
        const j=(p-1)>>1;
        if(keys[j]<=key)break;
        heap[p]=heap[j];keys[p]=keys[j];p=j;
      }
      heap[p]=i;keys[p]=key;
    }
    function pop(){
      const top=heap[0],v=heap.pop(),key=keys.pop();
      if(!heap.length)return top;
      let p=0;
      for(;;){
        let j=2*p+1;if(j>=heap.length)break;
        if(j+1<heap.length&&keys[j+1]<keys[j])j++;
        if(key<=keys[j])break;
        heap[p]=heap[j];keys[p]=keys[j];p=j;
      }
      heap[p]=v;keys[p]=key;return top;
    }
    cost[a]=0;push(a,0);
    while(heap.length){
      const i=pop();if(closed[i])continue;
      if(--budget<0)throw Error("budget");
      if(i===z){
        const path=[end];
        for(let j=parent[i];j!==a;j=parent[j])path.push(point(j));
        path.push(start);return path.reverse();
      }
      closed[i]=1;
      const x=i%nx,y=Math.floor(i/nx),p=parent[i];
      const ux=p<0?0:x-p%nx,uy=p<0?0:y-Math.floor(p/nx),prev=Math.hypot(ux,uy);
      for(const [dx,dy,d] of moves){
        const xx=x+dx,yy=y+dy;
        if(xx<0||yy<0||xx>=nx||yy>=ny)continue;
        const j=i+dy*nx+dx;
        if(!state[j]||closed[j]||cost[i]+d>=cost[j])continue;
        if(d>1){
          // A long diagonal may not skip the narrow isthmus or water cell.
          const k=i+Math.sign(dx),l=i+Math.sign(dy)*nx;
          if(Math.abs(dx)===2?(!state[k]||!state[j-Math.sign(dx)]):
            Math.abs(dy)===2?(!state[l]||!state[j-Math.sign(dy)*nx]):(!state[k]||!state[l]))continue;
        }
        if(stride>1&&(!wet||domain)){
          const [ax,ay]=point(i),[bx,by]=point(j);
          let clear=true;
          for(let t=1;t<stride*d*2;t++){
            const v=t/(stride*d*2);
            const id=cell(ax+(bx-ax)*v,ay+(by-ay)*v);
            if(!wet&&!land[id]||domain&&!domain[id]){clear=false;break;}
          }
          if(!clear)continue;
        }
        const turn=prev?Math.max(0,1-(ux*dx+uy*dy)/(prev*d)):0;
        let effort=1+profile.lateral*(band[i]+band[j])*.5;
        if(state[i]===2||state[j]===2)effort+=profile.water;
        else{
          const g=Math.abs(height[j]-height[i])/(norm*d*stride);
          effort+=profile.grade*(Math.min(6,g)*Math.min(6,g)+.22*g)+profile.relief*(side[i]+side[j])*.5;
        }
        const next=cost[i]+d*effort+turn*(corridor?(fast?15:11):fast?4.8:rail?3.8:1.55);
        if(next>=cost[j])continue;
        parent[j]=i;cost[j]=next;
        push(j,next+Math.hypot(gx-xx,gy-yy));
      }
    }
    return null;
  }
  for(const {path} of legs){
    if(levelChord(path)){
      for(const r of results)r.parts.push([path[0],path.at(-1)]);
      continue;
    }
    const f=field(path);
    for(let i=0;i<profiles.length;i++){
      const line=search(f,profiles[i]);
      if(!line)return {error:"blocked"};
      results[i].parts.push(line);
    }
  }
  return {results};
}

