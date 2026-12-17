// Compare open lines through the chosen places. Up to eight places can be
// searched exhaustively at the stop level. Fit only the best viable orders.
const routeTrunk=(()=>{
  const A=routeArt,W=routeWorks,S=routeSegments,P=routePlanner;
  const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  function values(s){
    const pop=s.pins.map(p=>p.place?.popTarget??s.people?.get(p.place)??0);
    const peak=Math.max(1,...pop);
    return s.pins.map(({place:o,xy},i)=>{
      const admin=o?.kind==="capital"?1:o?.siteRole==="centre" ? .68 : 0;
      const at=s.items.filter(t=>t.on&&t.kind===s.kind&&t.points.some((p,j)=>A.same(p,xy)&&
        !t.works.some(r=>r.from<j&&j<r.to))).length;
      const hub=(o?.kind==="port"||o?.symbol==="port")?1:Math.min(1,at*.5);
      return .25*Math.sqrt(pop[i]/peak)+.20*admin+.15*hub;
    });
  }
  function orders(s,pairs){
    const pins=s.pins,n=pins.length,importance=values(s),xy=pins.map(p=>p.xy);
    const span=Math.max(.001,...xy.flatMap(a=>xy.map(b=>distance(a,b))));
    const required=pins.reduce((mask,p,i)=>p.via?mask|(1<<i):mask,0);
    const manual=s.from>=0||s.to>=0||!!required;
    const fixed=new Map(s.fixed.map(e=>[e.i,e.j]));
    const reach=xy.map((_,i)=>new Set([i]));
    for(let i=0;i<n;i++)for(let j=0;j<n;j++)
      if(pairs[i][j]||fixed.has(i)&&fixed.get(i)===fixed.get(j))reach[i].add(j);
    for(let k=0;k<n;k++)for(let i=0;i<n;i++)if(reach[i].has(k))for(const j of reach[k])reach[i].add(j);
    if(n>8)return routeScale.trunks(s,pairs,importance,span,reach,fixed);
    const ranked=[],path=[];
    function visit(i,mask,d,cost,bends,merit){
      const start=path[0],a=xy[start],b=xy[i],len=path.length;
      if(len>1&&(s.to<0||s.to===i)&&(mask&required)===required&&
          (s.from>=0||s.to>=0||start<i)){
        const direct=distance(a,b),eff=d*s.step/Math.max(.001,cost);
        const spread=direct/span,extra=(d-direct)/span;
        // Long, direct corridors win. Important towns can justify a modest
        // diversion. Towns far off the axis are served by branches instead.
        const score=.20*spread+.20*spread*eff+(merit+.49*len)/n+
          .18*(importance[start]+importance[i])-.46*extra-.047*bends;
        if(manual||d<=direct*1.65)ranked.push({order:[...path],score,reach:reach[start].size});
      }
      if(i===s.to)return;
      for(let j=0;j<n;j++){
        const e=pairs[i][j];
        if(!e||mask&(1<<j)||fixed.has(j)&&path.some(p=>fixed.get(p)===fixed.get(j)))continue;
        const q=xy[j],leg=distance(b,q);
        if(!leg)continue;
        let turn=0;
        if(len>1){
          const p=xy[path[len-2]];
          turn=1-((b[0]-p[0])*(q[0]-b[0])+(b[1]-p[1])*(q[1]-b[1]))/(distance(p,b)*leg);
          if(turn>1.999999||!manual&&turn>1.6)continue;
        }
        if(!manual&&d+leg>1.65*span)continue;
        path.push(j);visit(j,mask|(1<<j),d+leg,cost+e.cost,bends+turn*turn,merit+importance[j]);path.pop();
      }
    }
    for(let i=0;i<n;i++)if((s.from<0||s.from===i)&&s.to!==i){
      path.push(i);visit(i,1<<i,0,0,0,importance[i]);path.pop();
    }
    return ranked.sort((a,b)=>b.reach-a.reach||b.score-a.score);
  }
  // Validate the displayed spline, including the joins at through stations.
  function valid(o,stops){
    if(!S.valid(o)||new Set(o.points.map(p=>p.join())).size!==o.points.length)return false;
    let cursor=0;
    for(const p of o.points)if(cursor<stops.length&&A.same(p,stops[cursor]))cursor++;
    if(cursor!==stops.length)return false;
    const {samples}=A.track(o),bins=new Map(),size=Math.max(1,A.track(o).length/70);
    const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
    for(let j=1;j<samples.length;j++){
      const a=samples[j-1],b=samples[j],p=samples[j-2];
      if(p&&Math.abs(cross(p,a,b))<1e-9&&(a[0]-p[0])*(b[0]-a[0])+(a[1]-p[1])*(b[1]-a[1])<0)return false;
      const x=Math.min(a[0],b[0]),y=Math.min(a[1],b[1]),u=Math.max(a[0],b[0]),v=Math.max(a[1],b[1]);
      for(let i=Math.floor(x/size);i<=Math.floor(u/size);i++)for(let k=Math.floor(y/size);k<=Math.floor(v/size);k++){
        const key=i+","+k,bucket=bins.get(key)||[];
        for(const m of bucket){
          if(m===j-1)continue;
          const c=samples[m-1],d=samples[m];
          if(Math.max(c[0],d[0])<x||Math.min(c[0],d[0])>u||Math.max(c[1],d[1])<y||Math.min(c[1],d[1])>v)continue;
          if(cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0)return false;
        }
        bucket.push(j);bins.set(key,bucket);
      }
    }
    return true;
  }
  function plan(s,edges){
    const pairs=s.pins.map(()=>[]);
    for(const e of edges)if(!e.hit)pairs[e.i][e.j]=pairs[e.j][e.i]=e;
    const ranked=orders(s,pairs),kind=s.kind,grade=kind==="road"?"trunk":s.grade;
    for(const {order} of ranked.slice(0,96)){
      const i=order[0],j=order.at(-1),stops=order.map(k=>s.pins[k].xy);
      const name=("干线 · "+s.pins[i].name.slice(0,19)+" — "+s.pins[j].name.slice(0,19)).slice(0,52);
      const variants=[],seen=new Set();
      for(const key of ["balance","short","gentle"]){
        const points=[stops[0]],corners=[];
        for(let m=1;m<order.length;m++){
          const a=order[m-1],e=pairs[a][order[m]];
          const opt=e.options.find(v=>v.key===key)||e.options[0];
          const pts=opt.line.points;
          if(m>1)corners.push(points.length-1);
          if(a===e.i)points.push(...pts.slice(1));else for(let z=pts.length-2;z>=0;z--)points.push(pts[z]);
        }
        if(points.length>A.nodes||seen.has(points.join()))continue;
        seen.add(points.join());
        // Preserve every exact station coordinate. If smoothing cuts a bay,
        // retain the independently surveyed approach on each side instead.
        let line={...A.fresh(kind,1),name,grade,points};
        const ok=o=>valid(o,stops)&&(s.wet||P.safe(o,s.field));
        if(!ok(line)){line={...line,corners};if(!corners.length||!ok(line))continue;}
        const stats=P.summary(line,s.field,s.step,s.rivers);
        if(stats)variants.push({key,line,stats,cost:stats.cost,order});
      }
      variants.sort((a,b)=>a.cost-b.cost);
      if(variants.length)return {i,j,name,grade,spine:true,order,stops,options:variants,choice:0,on:true,cost:variants[0].cost};
    }
  }
  // Reuse the terrain worker for short links to the interior of the proposed
  // trunk. A distant projection never replaces a better station connection.
  function spurs(s){
    const t=s.spine,line=t.options[0].line,out=[];
    for(const [i,p] of s.pins.entries()){
      if(t.order.includes(i))continue;
      const near=Math.min(...t.stops.map(q=>distance(q,p.xy)));
      const hit=routePath.candidates([line],p.xy)[0];
      if(!hit||hit.d>=.95*near)continue;
      const pt=A.point(...hit.pt);
      if(A.same(pt,p.xy)||!s.wet&&routeLandCell(pt,s.field)<0)continue;
      const node=line.points.findIndex(q=>A.same(q,pt));
      if(node===-1&&Number.isInteger(hit.pos))continue;
      out.push({i,j:t.i,spur:{pt,pos:node<0?hit.pos:node},path:[p.xy,pt],name:p.name});
    }
    return out;
  }
  // Work backward so several cuts in a single segment have stable positions.
  function split(line,cuts){
    let prev=Infinity;
    for(const {pos,pt} of [...cuts].sort((a,b)=>b.pos-a.pos)){
      if(Number.isInteger(pos))continue;
      const i=Math.floor(pos),ratio=(pos-i)/(Math.min(i+1,prev)-i);
      line=S.junction(line,i+ratio,pt);
      if(!line||!S.valid(line))return;
      prev=pos;
    }
    return line;
  }
  function attach(s,chosen){
    const t=s.spine,links=chosen.filter(e=>e.spur);
    if(!links.length)return true;
    const hits=[...new Map(links.map(e=>[e.spur.pt.join(),e.spur])).values()];
    const next=[];
    for(const [i,opt] of t.options.entries()){
      const cuts=i?hits.map(h=>{
        const near=routePath.candidates([opt.line],h.pt)[0];
        return {...near,pt:h.pt};
      }):hits;
      if(cuts.some(h=>h.d>.05))continue;
      const line=split(opt.line,cuts);
      if(!line||!hits.every(h=>line.points.some(p=>A.same(p,h.pt)))||!valid(line,t.stops)||!s.wet&&!P.safe(line,s.field))continue;
      const stats=P.summary(line,s.field,s.step,s.rivers);
      if(stats)next.push({...opt,line,stats});
    }
    if(!next.length)return false;
    t.options=next;t.contacts=hits;
    return true;
  }
  function label(s,list){
    const used=new Set(s.items.map(o=>o.ref?.toUpperCase()));
    const prefix=s.kind==="rail"?"R":"G";
    let n=1;
    while(used.has(prefix+n))n++;
    const base=prefix+n;
    let sub=0;
    for(const e of list){
      let ref=base;
      if(!e.spine){
        do{ref=base+(++sub);}while(used.has(ref));
        e.name=((e.backup?"": "支线 · ")+e.name).slice(0,52);
        e.grade=s.kind==="rail"?"rail":"road";
      }
      used.add(ref);e.ref=ref;
      for(const v of e.options)v.line={...v.line,name:e.name,grade:e.grade,ref};
    }
    return list;
  }
  return {plan,spurs,split,attach,label,valid,values};
})();
