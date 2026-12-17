// Measure the displayed centreline in map coordinates. Analysis is transient:
// it never modifies the DEM, district ownership, river geometry or route.
const routeSurvey=(()=>{
  const tile=24;
  function riverIndex(rivers,W,H,includeWidth=false){
    const buckets=new Map(),cols=Math.ceil(W/tile)+1;
    for(const r of rivers){
      const z=includeWidth&&r.flux?.length===r.path.length&&Number.isFinite(r.discharge)?widths(r):null;
      const a=riverCenterline(r,z);
      for(let i=1;i<a.length;i++){
        const p=a[i-1],q=a[i],piece={p,q,r,i,a};
        if(p[0]===q[0]&&p[1]===q[1])continue;
        // Split a very long hand-drawn span for indexing only.
        const n=Math.max(1,Math.ceil(Math.hypot(q[0]-p[0],q[1]-p[1])/tile));
        for(let j=0;j<n;j++){
          const at=(k,t)=>Math.floor(clamp(p[k]+(q[k]-p[k])*t/n,0,k?H:W)/tile);
          const x=at(0,j),y=at(1,j),u=at(0,j+1),v=at(1,j+1);
          for(let b=Math.min(y,v);b<=Math.max(y,v);b++)for(let c=Math.min(x,u);c<=Math.max(x,u);c++){
            const key=b*cols+c;
            if(!buckets.has(key))buckets.set(key,[]);
            buckets.get(key).push(piece);
          }
        }
      }
    }
    return {buckets,cols};
  }
  // A real crossing alternates the two lines around their common point.
  // Reject grazing vertices, touching endpoints and collinear overlaps.
  function cuts(path,j,t,stream,i,u){
    if(t>1e-8&&t<1-1e-8&&u>1e-8&&u<1-1e-8)return true;
    const arms=[];
    for(const [a,k,f] of [[path,j,t],[stream,i,u]]){
      const x=a[k-1][0]+(a[k][0]-a[k-1][0])*f,y=a[k-1][1]+(a[k][1]-a[k-1][1])*f;
      for(const dir of [-1,1]){
        let n=dir<0?k-1:k;
        while(a[n]&&Math.hypot(a[n][0]-x,a[n][1]-y)<1e-7)n+=dir;
        if(!a[n])return false;
        arms.push([Math.atan2(a[n][1]-y,a[n][0]-x),a===path]);
      }
    }
    arms.sort((a,b)=>a[0]-b[0]);
    return arms.every(([v,k],i)=>{
      const [n,m]=arms[(i+1)%4];
      return m!==k&&Math.abs(Math.sin((v-n)/2))>1e-8;
    });
  }
  function crossings(path,dist,idx,dry,step){
    const hits=[],seen=new Map();
    for(let j=1;j<path.length;j++){
      const a=path[j-1],b=path[j],dx=b[0]-a[0],dy=b[1]-a[1];
      const count=Math.max(1,Math.ceil((dist[j]-dist[j-1])/tile));
      for(let n=0;n<count;n++){
        const x0=Math.floor((a[0]+dx*n/count)/tile),y0=Math.floor((a[1]+dy*n/count)/tile);
        const x1=Math.floor((a[0]+dx*(n+1)/count)/tile),y1=Math.floor((a[1]+dy*(n+1)/count)/tile);
        for(let y=Math.min(y0,y1);y<=Math.max(y0,y1);y++)for(let x=Math.min(x0,x1);x<=Math.max(x0,x1);x++){
          const edges=idx.buckets.get(y*idx.cols+x);if(!edges)continue;
          for(const edge of edges){
            if(seen.get(edge)===j)continue;
            seen.set(edge,j);
            const {p,q,r,i}=edge,ex=q[0]-p[0],ey=q[1]-p[1],den=dx*ey-dy*ex;
            if(Math.abs(den)<1e-12)continue;
            const sx=p[0]-a[0],sy=p[1]-a[1];
            const t=(sx*ey-sy*ex)/den,u=(sx*dy-sy*dx)/den;
            if(t< -1e-9||t>1+1e-9||u< -1e-9||u>1+1e-9||!cuts(path,j,t,edge.a,i,u))continue;
            const X=a[0]+dx*t,Y=a[1]+dy*t;
            if(!dry(X,Y))continue;
            const m=(dist[j-1]+t*(dist[j]-dist[j-1]))*step;
            const radius=p[2]==null?0:p[2]+(q[2]-p[2])*u;
            const sine=Math.abs(den)/(Math.hypot(dx,dy)*Math.hypot(ex,ey));
            hits.push({kind:"river",m,x:X,y:Y,name:channelName(r),river:r.id,radius,sine});
          }
        }
      }
    }
    hits.sort((a,b)=>a.m-b.m);
    return hits.filter((e,i)=>!i||e.m-hits[i-1].m>step*1e-5);
  }
  function measure(track,field,step,index){
    const {W,H,land,meters}=field,path=track.samples;
    const dry=(x,y)=>!!land[clamp(Math.floor(y),0,H-1)*W+clamp(Math.floor(x),0,W-1)];
    function altitude(x,y){
      if(!dry(x,y))return null;
      // DEM values live at pixel centres. Do not let submerged cells
      // artificially turn every shoreline into a steep embankment.
      const x0=Math.floor(x-.5),y0=Math.floor(y-.5);
      let z=0,wt=0;
      for(let j=y0;j<=y0+1;j++)for(let i=x0;i<=x0+1;i++){
        if(i<0||j<0||i>=W||j>=H||!land[j*W+i])continue;
        const f=(1-Math.abs(x-i-.5))*(1-Math.abs(y-j-.5));
        wt+=f;z+=f*meters[j*W+i];
      }
      return wt?z/wt:null;
    }
    const dist=[0];
    for(let i=1;i<path.length;i++)dist.push(dist.at(-1)+Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]));
    const span=dist.at(-1),total=span*step;
    if(!span||!Number.isFinite(total))return null;
    const n=clamp(Math.ceil(span*2),2,24000),ds=total/n,pts=[];
    let j=1,high=null,up=0,down=0,max=0;
    function at(m){
      const pos=clamp(m/step,0,span);
      let lo=1,hi=dist.length-1;
      while(lo<hi){const mid=(lo+hi)>>1;if(dist[mid]<pos)lo=mid+1;else hi=mid;}
      return interpolate(lo,pos,m);
    }
    function interpolate(k,pos,m){
      const a=path[k-1],b=path[k],t=clamp((pos-dist[k-1])/(dist[k]-dist[k-1]||1),0,1);
      const x=a[0]+t*(b[0]-a[0]),y=a[1]+t*(b[1]-a[1]);
      return {m,x,y,z:altitude(x,y),grade:null};
    }
    for(let i=0;i<=n;i++){
      const pos=span*i/n;
      while(j<dist.length-1&&dist[j]<pos)j++;
      const q=interpolate(j,pos,ds*i),prev=pts.at(-1);
      if(q.z!==null){
        if(!high||q.z>high.z)high=q;
        if(prev&&prev.z!==null){
          const dz=q.z-prev.z;up+=Math.max(0,dz);down+=Math.max(0,-dz);
        }
      }
      pts.push(q);
    }
    const water=[],peaks=[],radius=Math.max(1,Math.round(2*step/ds));
    let wet=0;
    // Estimate signed ground grade over ~4 grid cells, clipped to the
    // continuous land run. No grade or vertical gain across open water.
    for(let start=0;start<=n;){
      const sea=pts[start].z===null;
      let end=start;
      while(end<n&&(pts[end+1].z===null)===sea)end++;
      if(sea){
        function shore(i,j){
          let l=i*ds,r=j*ds;
          for(let k=0;k<17;k++){
            const m=(l+r)/2;
            if(at(m).z===null)r=m;else l=m;
          }
          return (l+r)/2;
        }
        const a=start===0?0:shore(start-1,start),b=end===n?total:shore(end+1,end);
        if(b-a>ds*.0001){water.push({...at((a+b)/2),kind:"water",a,b});wet+=b-a;}
      }else if(end>start){
        for(let i=start;i<=end;i++){
          const l=pts[Math.max(start,i-radius)],r=pts[Math.min(end,i+radius)];
          pts[i].grade=(r.z-l.z)/(10*(r.m-l.m));
          max=Math.max(max,Math.abs(pts[i].grade));
        }
        // Keep local crests with at least 200 m of relief on both sides
        // within 24 grid cells. Filter adjacent ripples by prominence.
        const reach=clamp(Math.round(24*step/ds),2,64);
        for(let i=start+1;i<end;i++){
          const p=pts[i];if(p.z<pts[i-1].z||p.z<=pts[i+1].z)continue;
          let l=p.z,r=p.z;
          for(let k=i-1;k>=Math.max(start,i-reach)&&pts[k].z<=p.z;k--)l=Math.min(l,pts[k].z);
          for(let k=i+1;k<=Math.min(end,i+reach)&&pts[k].z<=p.z;k++)r=Math.min(r,pts[k].z);
          const relief=p.z-Math.max(l,r);
          if(relief>=200)peaks.push({...p,kind:"ridge",relief});
        }
      }
      start=end+1;
    }
    const rivers=crossings(path,dist,index,dry,step);
    return {pts,at,ds,step,total,high,up,down,max,water,wet,peaks,rivers,coarse:n<Math.ceil(span*2)};
  }
  function steep(d,limit){
    const out=[],{pts,ds,total}=d;
    for(let i=0;i<pts.length;){
      if(!(Math.abs(pts[i].grade)>=limit)){i++;continue;}
      const start=i,sign=Math.sign(pts[i].grade);
      let peak=pts[i++];
      while(i<pts.length&&pts[i].grade*sign>=limit){
        if(Math.abs(pts[i].grade)>Math.abs(peak.grade))peak=pts[i];
        i++;
      }
      const a=Math.max(0,(start-.5)*ds),b=Math.min(total,(i-.5)*ds);
      out.push({...peak,kind:"steep",a,b});
    }
    return out;
  }
  return {riverIndex,measure,steep};
})();

