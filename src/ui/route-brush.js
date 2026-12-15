// Screen-space simplification keeps the feel of the brush independent
// of map resolution, event frequency and zoom. Output is ordinary nodes.
const routeBrush=(()=>{
  const A=routeArt;
  const presets={sparse:[5.4,2.5],normal:[2.6,1.7],fine:[1.1,1]};
  const dist=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
  const mix=(a,b,t)=>[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])];
  function spacing(pts){
    const ds=[0];for(let i=1;i<pts.length;i++)ds.push(ds.at(-1)+dist(pts[i-1],pts[i]));
    return ds;
  }
  function sample(pts,ds,d,j){
    while(j.i<ds.length-1&&ds[j.i]<d)j.i++;
    const i=j.i;
    return mix(pts[i-1],pts[i],clamp((d-ds[i-1])/(ds[i]-ds[i-1]||1),0,1));
  }
  function prepare(stroke,step){
    const {raw,start,end,k}=stroke,ds=spacing(raw),length=ds.at(-1);
    if(!length||length*k<5)return [];
    // Blend an endpoint snap into the first/last few pixels, avoiding a
    // little hook between the snapped point and the raw pointer position.
    const n=clamp(Math.ceil(length*k/step),2,16000),j={i:1},even=[];
    for(let i=0;i<=n;i++){
      const d=i*length/n,p=sample(raw,ds,d,j);
      const r=Math.min(length*.48,16/k),a=Math.max(0,1-d/r),b=Math.max(0,1-(length-d)/r);
      for(let m=0;m<2;m++)p[m]+=a*(start[m]-raw[0][m])+b*(end[m]-raw.at(-1)[m]);
      even.push(p);
    }
    const out=[start];
    for(let i=1;i<n;i++){
      const v=axis=>(even[Math.max(0,i-2)][axis]+4*even[i-1][axis]+6*even[i][axis]+4*even[i+1][axis]+even[Math.min(n,i+2)][axis])/16;
      out.push(A.point(v(0),v(1)));
    }
    out.push(end);return out;
  }
  // Iterative Douglas–Peucker, including repeated endpoints and loops.
  function anchors(line,tol,cap){
    const stack=[[0,line.length-1]],ids=[0,line.length-1];
    while(stack.length){
      const [a,b]=stack.pop(),p=line[a],q=line[b];
      const dx=q[0]-p[0],dy=q[1]-p[1],sq=dx*dx+dy*dy||1;
      let best=tol*tol,at=-1;
      for(let i=a+1;i<b;i++){
        const x=line[i][0]-p[0],y=line[i][1]-p[1];
        const f=clamp((x*dx+y*dy)/sq,0,1),e=(x-f*dx)**2+(y-f*dy)**2;
        if(e>best){best=e;at=i;}
      }
      if(at<0)continue;
      ids.push(at);if(ids.length>cap)return null;
      stack.push([a,at],[at,b]);
    }
    return ids.sort((a,b)=>a-b);
  }
  // A spline can drift around a tight bend even though the underlying
  // polyline is accurate. Check the actual rendered curve, by arc length,
  // and add support on the spans with the largest error.
  function refine(line,ids,tol){
    const ds=spacing(line),samples=A.track({points:ids.map(i=>line[i]),smooth:true,corners:[]}).samples;
    const extra=[];let from=0;
    for(let j=1;j<ids.length;j++){
      let to=from;
      while(to+1<samples.length&&samples[to+1][2]===j)to++;
      const a=ids[j-1],b=ids[j];
      if(b-a>=3&&to>from&&ds[b]-ds[a]>tol*2){
        const curve=samples.slice(from,to+1),walk=spacing(curve),cursor={i:1};
        let best=tol*1.24,at=-1;
        for(let i=a+1;i<b;i++){
          if(ds[i]-ds[a]<tol||ds[b]-ds[i]<tol)continue;
          const target=walk.at(-1)*(ds[i]-ds[a])/(ds[b]-ds[a]);
          const deviation=dist(line[i],sample(curve,walk,target,cursor));
          if(deviation>best){at=i;best=deviation;}
        }
        if(at>=0)extra.push(at);
      }
      from=to;
    }
    return extra.length?ids.concat(extra).sort((a,b)=>a-b):ids;
  }
  function fit(stroke,density,smooth,cap=A.nodes){
    if(stroke.raw.length<2||!(stroke.k>0))return [];
    const [error,step]=presets[density]||presets.normal,tol=error/stroke.k;
    const line=prepare(stroke,step);if(!line.length)return [];
    let ids=anchors(line,tol,cap);
    if(!ids||ids.length>cap)return null;
    if(smooth)for(let pass=0;pass<3;pass++){
      const next=refine(line,ids,tol);
      if(next===ids)break;
      if(next.length>cap)return null;
      ids=next;
    }
    const pts=[];
    for(const i of ids)if(!pts.length||!A.same(pts.at(-1),line[i]))pts.push(line[i]);
    return pts.length>1?pts:[];
  }
  return {fit,dist};
})();
