// Cartographic displacement. Never pass a display line to the network graph,
// terrain planner, history or project serializer. Distances below are map units.
const routeOffset=(()=>{
  const A=routeArt,W=routeWorks,F=routeStyle;
  const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
  const key=q=>q[0]+","+q[1];
  const dry=([x,y])=>x>=0&&x<w&&y>=0&&y<h&&(!mask||!!mask[Math.floor(y)*w+Math.floor(x)]);
  const atSide=(p,d)=>[p.x+d*p.nx,p.y+d*p.ny];

  // Index the actual flattened Béziers, including long straight spans whose
  // endpoints may be far outside the common corridor. Direction is immaterial.
  function roadIndex(roads,u){
    const grid=new Map(),cell=Math.max(14*u,Math.max(w,h)/4096),stride=8192;
    for(const o of roads){
      const a=A.track(o).samples,half=F.size(o,u)/2;
      for(let j=1;j<a.length;j++){
        const [x,y]=a[j-1],dx=a[j][0]-x,dy=a[j][1]-y,len=Math.hypot(dx,dy);
        if(!len)continue;
        const s={x,y,dx:dx/len,dy:dy/len,len,half,first:j===1,last:j===a.length-1};
        const steps=Math.ceil(len/cell);
        let last=-1;
        for(let i=0;i<=steps;i++){
          const id=Math.floor((x+dx*i/steps)/cell)+stride*Math.floor((y+dy*i/steps)/cell);
          if(id===last)continue;
          if(!grid.has(id))grid.set(id,[]);
          grid.get(id).push(s);last=id;
        }
      }
    }
    return (p,half)=>{
      const id=Math.floor(p.x/cell)+stride*Math.floor(p.y/cell);
      let best=Infinity,hit;
      for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
        const list=grid.get(id+i+stride*j);if(!list)continue;
        for(const s of list){
          if(Math.abs(p.ny*s.dx-p.nx*s.dy)<.94)continue;
          const dx=p.x-s.x,dy=p.y-s.y,along=dx*s.dx+dy*s.dy;
          if((s.first&&along<-.001)||(s.last&&along>s.len+.001))continue;
          const t=clamp(along,0,s.len);
          const x=dx-t*s.dx,y=dy-t*s.dy,d=x*x+y*y,gap=half+s.half+1.2*u;
          if(d>gap*gap*1.21||d>=best)continue;
          best=d;hit={gap,side:x*p.nx+y*p.ny};
        }
      }
      return hit;
    };
  }
  function displace(o,u,near,anchors,towns){
    const {ds,offset,offsetAt,at,position}=W.index(o),len=ds.at(-1),half=F.size(o,u)/2;
    if(!(len>6*u))return;
    // Use a uniform arc-length lattice for scoring, independent of node density.
    const n=Math.min(16384,Math.ceil(len/(1.55*u))),step=len/n,rows=[];
    for(let i=0;i<=n;i++){
      const d=i*step,[x,y]=at(d).pt,a=at(d-3*u).pt,b=at(d+3*u).pt;
      const dx=b[0]-a[0],dy=b[1]-a[1],r=Math.hypot(dx,dy)||1;
      const p={x,y,nx:-dy/r,ny:dx/r,shift:0};
      p.hit=near(p,half);rows.push(p);
    }
    let any=false;
    for(let i=0;i<=n;){
      if(!rows[i].hit){i++;continue;}
      const a=i;
      while(i<=n&&rows[i].hit)i++;
      const b=i-1,first=rows[a],last=rows[b],gap=first.hit.gap;
      if((b-a)*step<Math.max(gap*2,9*u))continue;
      // A shallow crossing enters on one side and emerges on the other.
      // Preserve that crossing, unless there is a long shared alignment.
      let bias=0,close=0;
      for(let j=a;j<=b;j++){
        const p=rows[j],{side,gap:g}=p.hit;
        if(Math.abs(side)<g*.28)close++;
        bias+=clamp(side/g,-1,1);
        if(dry([p.x,p.y])){
          bias+=Number(dry(atSide(p,g-side)))-Number(dry(atSide(p,-g-side)));
        }
      }
      if(first.hit.side*last.hit.side<-.35*gap*gap&&close*step<gap*3.5)continue;
      const dx=last.x-first.x,dy=last.y-first.y;
      const sign=Math.abs(bias)>.025*(b-a+1)?Math.sign(bias):((dx||dy)<0?-1:1);
      for(let j=a;j<=b;j++){
        const p=rows[j],{gap:g,side}=p.hit;
        const end=smooth(Math.min(j-a,b-j)*step/(3.25*g));
        // Do not jump across a diverging road just to stay on the preferred side.
        const amount=Math.min(g*1.28,Math.max(0,g-sign*side))*smooth((g+sign*side)/(.7*g));
        p.shift=sign*amount*end;
      }
      // Limit the slope on both sides of a crossover. A close approach on
      // the opposite side must not cause a sharp sideways jog in the rail.
      for(let j=a+1;j<=b;j++)rows[j].shift=sign*Math.min(Math.abs(rows[j].shift),Math.abs(rows[j-1].shift)+step*.34);
      for(let j=b-1;j>=a;j--){
        rows[j].shift=sign*Math.min(Math.abs(rows[j].shift),Math.abs(rows[j+1].shift)+step*.34);
        if(Math.abs(rows[j].shift)>.025*u)any=true;
      }
    }
    if(!any)return;
    const stops=[];
    o.points.forEach((q,i)=>{if(i&&i<offset.length-1&&anchors.has(key(q)))stops.push(offset[i]);});
    // A town outside the spline bounds cannot pin a parallel alignment.
    // Avoid projecting all towns onto every sample of every rail line.
    let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
    for(const p of A.track(o).samples){
      x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0]);y0=Math.min(y0,p[1]);y1=Math.max(y1,p[1]);
    }
    for(const [x,y] of towns){
      if(x<x0-.036||x>x1+.036||y<y0-.036||y>y1+.036)continue;
      const hit=W.project(o,{x,y},.035);
      if(hit&&hit.pos>0&&hit.pos<offset.length-1)stops.push(offsetAt(hit.pos));
    }
    stops.sort((a,b)=>a-b);
    // Blend the displacement vector, not the surveyed line. Preserve all source
    // samples and exact junctions, even if they fall between two lattice points.
    const samples=new Set([...ds,...stops]);
    // Keep a zero-displacement knot beyond the smoothing kernel so that a
    // long following straight segment cannot interpolate a residual shift.
    for(let i=1;i<n;i++)if(rows[i].shift){
      for(let j=Math.max(1,i-3);j<=Math.min(n-1,i+3);j++)samples.add(j*step);
    }
    const distances=[...samples].sort((a,b)=>a-b),points=[];
    let k=-1;
    for(const d of distances){
      while(k+1<stops.length&&stops[k+1]<=d)k++;
      const taper=d===0||d===len?0:smooth(Math.min(d-(stops[k]??-Infinity),(stops[k+1]??Infinity)-d)/(15*u));
      const t=d/step,i=Math.floor(t),q=at(d).pt;
      let dx=0,dy=0,total=0;
      for(let j=Math.max(0,i-2);j<=Math.min(n,i+3);j++){
        const p=rows[j],weight=Math.max(0,2.5-Math.abs(t-j));
        dx+=weight*p.shift*p.nx;dy+=weight*p.shift*p.ny;total+=weight;
      }
      dx*=taper/total;dy*=taper/total;
      // Compress the offset on narrow shores instead of crossing into water.
      if((dx||dy)&&dry(q)){
        const count=Math.ceil(Math.hypot(dx,dy)*2);
        for(let m=1;m<=count;m++)if(!dry([q[0]+dx*m/count,q[1]+dy*m/count])){
          dx*=(m-1)/count;dy*=(m-1)/count;break;
        }
      }
      points.push(A.point(q[0]+dx,q[1]+dy));
    }
    function index(d){
      let lo=0,hi=distances.length-1;
      while(lo+1<hi){const m=(lo+hi)>>1;if(distances[m]<d)lo=m;else hi=m;}
      return lo+(d-distances[lo])/(distances[hi]-distances[lo]||1);
    }
    const nodes=offset.map(d=>points[Math.round(index(d))]);
    const works=o.works.map(r=>({...r,from:index(offsetAt(r.from)),to:index(offsetAt(r.to))}));
    const original=v=>{
      const j=Math.min(Math.floor(v),distances.length-2),d=distances[j]+(v-j)*(distances[j+1]-distances[j]);
      return {pt:A.point(...at(d).pt),pos:position(d)};
    };
    // Expose the approaches for label placement without reserving the entire map.
    const approaches=[];
    for(const d of [0,...stops,len]){
      const j=Math.round(index(d));
      for(const dir of [-1,1]){
        let prev=d;
        for(let i=j+dir;i>=0&&i<points.length&&Math.abs(distances[i]-d)<36*u;i+=dir){
          if(Math.abs(distances[i]-prev)<3*u)continue;
          approaches.push(points[i]);prev=distances[i];
        }
      }
    }
    return {...o,points,nodes,sourceWorks:o.works,works,smooth:false,guides:undefined,original,approaches};
  }
  let cached;
  function layout(items,u,enabled=true,pins=[]){
    const map=new Map();
    if(!enabled||!items.some(o=>o.on&&o.kind==="road")||!items.some(o=>o.on&&o.kind==="rail")){if(!items.length||enabled)cached=null;return map;}
    const lines=items.filter(o=>o.on&&o.kind!=="sea"&&o.points.length>1);
    const towns=studio.places.items.filter(o=>o.kind==="city"||o.kind==="capital"||(o.kind==="port"||o.symbol==="port")).map(o=>[o.x,o.y]).concat(pins);
    const signature=towns.join("|");
    if(cached&&cached.u===u&&cached.mask===mask&&cached.signature===signature&&cached.lines.length===lines.length&&
       lines.every((o,i)=>cached.lines[i]===o))return cached.map;
    const rails=lines.filter(o=>o.kind==="rail"),roads=lines.filter(o=>o.kind==="road");
    const near=roadIndex(roads,u),anchors=new Set(),seen=new Set();
    for(const o of rails)for(const j of o.stationNodes||[])if(o.points[j])anchors.add(key(o.points[j]));
    for(const o of rails)for(const q of o.points){
      const tag=key(q);if(seen.has(tag))anchors.add(tag);seen.add(tag);
    }
    for(const o of roads){anchors.add(key(o.points[0]));anchors.add(key(o.points.at(-1)));}
    for(const o of rails){
      const shown=displace(o,u,near,anchors,towns);
      if(shown)map.set(o,shown);
    }
    cached={u,mask,signature,lines,map};return map;
  }
  function project(shown,p,r){
    const hit=W.project(shown,p,r);if(!hit)return;
    const d=Math.hypot(hit.pt[0]-p.x,hit.pt[1]-p.y);
    return {...(shown.original?shown.original(hit.pos):hit),d};
  }
  return {layout,project,clear:()=>{cached=null;}};
})();
