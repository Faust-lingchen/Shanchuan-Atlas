// Fit actual survey geometry. Compare heading changes over equal lengths
// of track, independent of the control-point density and drawing zoom.
const railCurves=(()=>{
  const A=routeArt,W=routeWorks,P=routePlanner;
  const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const key=q=>q.join(",");
  function measure(o,step){
    const ix=W.index(o),len=ix.offset.at(-1);
    const loop=A.same(o.points[0],o.points.at(-1));
    const n=clamp(Math.ceil(len/step),6,2400),d=len/n;
    const pts=Array.from({length:n+1},(_,i)=>ix.at(i*d).pt);
    let peak=0,energy=0;
    for(let i=loop?0:1;i<n;i++){
      const a=pts[i||n].slice(),p=pts[i?i-1:n-1],b=pts[i+1];
      const x=a[0]-p[0],y=a[1]-p[1],u=b[0]-a[0],v=b[1]-a[1];
      const k=Math.atan2(Math.abs(x*v-y*u),x*u+y*v)/d;
      if(!Number.isFinite(k))continue;
      peak=Math.max(k,peak);energy+=k*k*d;
    }
    return {peak,energy,len};
  }
  // Free shape points can move a small amount. A through station instead
  // receives a common tangent, with enough room on both approaches.
  function fit(o,{fixed,locked},amount,radius,loop,focus){
    const src=o.points,n=src.length-1,m=loop?n:n+1;
    const before=i=>(i+m-1)%m,after=i=>(i+1)%m;
    const freeze=new Set([...fixed,...o.corners,0,n]);
    for(const j of locked)for(let i=j-1;i<=j+2;i++)freeze.add(i);
    const limit=src.map((p,i)=>Math.min(radius,.32*Math.min(dist(p,src[before(i)]),dist(p,src[after(i)]))));
    let pts=src;
    for(let pass=0;pass<4;pass++){
      pts=pts.map((p,i)=>{
        if(freeze.has(i)||focus&&focus!==i)return src[i];
        const a=pts[before(i)],b=pts[after(i)],l=dist(p,a),r=dist(p,b),t=l/(l+r||1);
        const q=p.map((v,k)=>v+.43*amount*(a[k]+(b[k]-a[k])*t-v));
        const f=Math.min(1,limit[i]*amount/(dist(q,src[i])||1e-9));
        return src[i].map((v,k)=>v+(q[k]-v)*f);
      });
    }
    pts=pts.map(p=>A.point(...p));
    const guides=[],corners=new Set(o.corners);
    const originals=new Map((o.guides||[]).map(t=>[t[0],t]));
    for(let i=loop?0:1;i<(loop?m:n);i++){
      if(focus&&focus!==i||corners.has(i)||locked.has(i)||locked.has(i-1))continue;
      const a=pts[before(i)],p=pts[i],b=pts[after(i)];
      const l=dist(p,a),r=dist(p,b);
      if(Math.min(l,r)<.05)continue;
      const u=[(p[0]-a[0])/l,(p[1]-a[1])/l],v=[(b[0]-p[0])/r,(b[1]-p[1])/r];
      const dot=clamp(u[0]*v[0]+u[1]*v[1],-1,1);
      if(dot<-.94)continue;
      const dx=u[0]+v[0],dy=u[1]+v[1],len=Math.hypot(dx,dy);
      const scale=(1/3+Math.min(.109,(1-dot)*.135)*amount);
      const arm=(sign,d)=>A.point(p[0]+sign*scale*dx*d/len,p[1]+sign*scale*dy*d/len);
      const blend=(arm,index,side)=>!focus?arm:A.point(...arm.map((v,j)=>{
        const prior=A.track(o).controls[index][side][j];
        return prior+(v-prior)*amount;
      }));
      const left=blend(arm(-1,Math.min(l,r*2)),i,1),right=blend(arm(1,Math.min(r,l*2)),i+1,0);
      if(!i){guides.push([0,null,right,false],[n,left,null,false]);}
      else guides.push([i,left,right,false]);
    }
    const edited=new Set(guides.map(g=>g[0]));
    for(const [i,row] of originals)if(!edited.has(i))guides.push(row);
    const next={...o,points:pts,guides:guides.sort((a,b)=>a[0]-b[0])};
    if(!guides.length)delete next.guides;
    return next;
  }
  function improve(o,s,anchors,edge=null){
    if(o.kind!=="rail"||!o.smooth||o.points.length<3)return;
    const loop=A.same(o.points[0],o.points.at(-1));
    if(loop&&(!edge||!edge.ring&&!edge.regional))return;
    const raw=A.track(o),step=clamp(raw.length/42,.65,3.8);
    const base=measure(o,step);
    // Preserve gentle alignments, including stretches shared with roads.
    let turn=0,focus=0;
    for(let i=1;i<o.points.length-1;i++){
      if(anchors.locked.has(i)||anchors.locked.has(i-1)||o.corners.includes(i))continue;
      const [a,b]=o.points[i-1],[x,y]=o.points[i],[c,d]=o.points[i+1];
      const angle=Math.abs(Math.atan2((x-a)*(d-y)-(y-b)*(c-x),(x-a)*(c-x)+(y-b)*(d-y)));
      if(angle>turn){turn=angle;focus=i;}
    }
    if(base.peak*step<.15&&base.energy*step<.21&&turn<.47)return;
    const stats=P.summary(o,s.field,s.step,s.rivers);
    if(!stats)return;
    const stops=o.points.filter((p,i)=>anchors.fixed.has(i));
    const radius=clamp(raw.length*.035,1.4,12)*(o.grade==="fast"?1.3:1);
    let best,score=1;
    // A coast, restricted border or slope elsewhere can prevent a global
    // fit. Also try the sharpest bend alone with progressively shorter arms.
    const trials=[[1,0],[.52,0],[.19,0]];
    if(!loop&&turn>=.47)for(const f of [1,.6,.3,.14,.065])trials.push([f,focus]);
    for(const [amount,local] of trials){
      const line=fit(o,anchors,amount,radius,loop,local);
      if(loop?!roadOptions.validLoop(edge,line):!routeTrunk.valid(line,stops))continue;
      if(!s.wet&&!P.safe(line,s.field)||!routeNation.inside(s,line))continue;
      if(s.border&&!s.border(line))continue;
      const a=measure(line,step);
      const rank=.62*a.peak/base.peak+.38*a.energy/base.energy;
      if(!isFinite(rank)||rank>=score-.002||a.peak>base.peak*1.002||a.len>base.len*1.035)continue;
      const next=P.summary(line,s.field,s.step,s.rivers);
      if(!next||next.wet>stats.wet+.001||next.rivers>stats.rivers||
        next.max>(stats.max||0)*1.12+.35||next.up+next.down>(stats.up+stats.down)*1.12+8)continue;
      best={line,stats:next};score=rank;
    }
    return best;
  }
  function refine(s,edges){
    if(s.kind!=="rail"||!edges?.length)return;
    const pinned=new Set(s.pins.map(p=>key(p.xy)));
    for(const o of s.items)for(const q of o.points)pinned.add(key(q));
    const seen=new Set();
    for(const e of edges){
      const local=new Set();
      for(const v of e.options)for(const p of v.line.points)local.add(key(p));
      for(const k of local){if(seen.has(k))pinned.add(k);seen.add(k);}
    }
    for(const e of edges){
      if(e.relaxed)continue;
      for(const v of e.options){
        const o=v.line;
        const anchors=P.anchors(o,[],o.points.filter(q=>pinned.has(key(q))));
        const next=improve(o,s,anchors,e);
        if(next)Object.assign(v,next);
      }
      e.relaxed=true;
    }
  }
  // For imported networks retain the territories of the old route.
  function retrofit(items,selected){
    const field={W:w,H:h,land:mask,meters:model.meters};
    const {items:areas,grid}=districts.populationData(),root=grid?districtData.graph(areas).root:null;
    const s={field,step:kmStep(),rivers:routeSurvey.riverIndex(model.rivers,w,h),wet:false};
    const sites=studio.places.items.filter(p=>placeRoom.city(p)||p.symbol==="port").map(p=>A.point(p.x,p.y));
    let count=0;
    const updated=items.map(o=>{
      if(o.kind!=="rail"||!o.on||selected&&o!==selected||!o.smooth||o.points.length<3)return o;
      const pins=P.anchors(o,items,sites);
      // Keep existing engineered spans, including the two controls of each
      // neighbouring span that serve as their approach.
      s.border=null;
      if(root){
        const countries=new Set();
        const trace=(line,check)=>{
          const samples=A.track(line).samples;
          for(let i=1;i<samples.length;i++){
            const a=samples[i-1],b=samples[i],n=Math.max(1,Math.ceil(dist(a,b)*2));
            for(let j=0;j<=n;j++){
              const x=clamp(Math.floor(a[0]+(b[0]-a[0])*j/n),0,w-1),y=clamp(Math.floor(a[1]+(b[1]-a[1])*j/n),0,h-1);
              const id=root[grid[y*w+x]]||0;
              if(check&&!countries.has(id))return false;
              countries.add(id);
            }
          }
          return true;
        };
        trace(o,false);s.border=t=>trace(t,true);
      }
      const next=improve(o,s,pins);
      if(!next)return o;
      count++;return next.line;
    });
    return {updated,count};
  }
  return {measure,improve,refine,retrofit};
})();
