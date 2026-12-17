// The small planner remains exhaustive. Larger batches use a sparse graph;
// disconnected components get one additional terrain pass across their cuts.
const routeScale=(()=>{
  const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const key=(i,j)=>Math.min(i,j)*256+Math.max(i,j);
  function cycles(pins,pairs=null){
    const pts=pins.map(p=>p.xy),n=pts.length;
    const length=pts.map((a,i)=>pts.map((b,j)=>pairs?(pairs[i][j]?.cost??Infinity):distance(a,b)));
    const cx=pts.reduce((v,p)=>v+p[0],0)/n,cy=pts.reduce((v,p)=>v+p[1],0)/n;
    const angle=i=>Math.atan2(pts[i][1]-cy,pts[i][0]-cx);
    const ids=pts.map((_,i)=>i),orders=new Map();
    function save(path){
      if(path.length!==n)return;
      const j=path.indexOf(0),q=path.slice(j).concat(path.slice(0,j));
      if(q[1]>q.at(-1))q.splice(1,n-1,...q.slice(1).reverse());
      if(q.some((i,k)=>!isFinite(length[i][q[(k+1)%n]])))return;
      orders.set(q.join(),[...q,0]);
    }
    function improve(path){
      if(path.length!==n)return;
      save(path);
      for(let pass=0;pass<2*n;pass++){
        let gain=1e-7,swap;
        for(let i=0;i<n-2;i++)for(let j=i+2;j<n;j++){
          if(!i&&j===n-1)continue;
          const a=path[i],b=path[i+1],c=path[j],d=path[(j+1)%n];
          const delta=length[a][b]+length[c][d]-length[a][c]-length[b][d];
          if(delta>gain){gain=delta;swap=[i+1,j];}
        }
        if(!swap)break;
        const [i,j]=swap;
        path.splice(i,j-i+1,...path.slice(i,j+1).reverse());
      }
      save(path);
    }
    improve([...ids].sort((a,b)=>angle(a)-angle(b)));
    for(const start of ids){
      const rest=new Set(ids),path=[start];rest.delete(start);
      while(rest.size){
        let best=Infinity,next;
        for(const j of rest)if(length[path.at(-1)][j]<best){next=j;best=length[path.at(-1)][j];}
        if(next==null)break;
        path.push(next);rest.delete(next);
      }
      improve(path);
    }
    return [...orders.values()];
  }
  function sparse(s,tasks){
    const n=s.pins.length;if(n<=8||s.ring)return tasks;
    const keep=new Set(),all=tasks.filter(t=>!t.hit),lists=s.pins.map(()=>[]);
    const link=(a,b)=>keep.add(key(a,b));
    for(const t of all){
      t.range=distance(...t.path);
      lists[t.i].push(t);lists[t.j].push(t);
    }
    const k=s.regional||s.trunk?6:s.national?(s.kind==='rail'?5:s.links===2?6:4):5;
    for(const list of lists)for(const t of list.sort((a,b)=>a.range-b.range).slice(0,k))link(t.i,t.j);
    if(s.national&&s.kind==="rail")routeWeave.express(s,lists,link);
    // A geometric spanning tree retains long links between isolated clusters.
    const g=roadGrowth.forest();
    for(const e of s.fixed)g.join(e.i,e.j);
    for(const e of all.sort((a,b)=>a.range-b.range))if(g.join(e.i,e.j))link(e.i,e.j);
    if(s.regional){
      s.cycles=cycles(s.pins);
      for(const path of s.cycles)for(let i=1;i<path.length;i++)link(path[i-1],path[i]);
    }else if(s.trunk){
      const required=s.pins.map((p,i)=>p.via||i===s.from||i===s.to?i:-1).filter(i=>i>=0);
      for(const i of required)for(const j of required)if(i<j)link(i,j);
    }
    s.reserve=all.filter(t=>!keep.has(key(t.i,t.j)));
    return tasks.filter(t=>t.hit||keep.has(key(t.i,t.j)));
  }
  function repair(s,edges){
    if(!s.reserve?.length)return [];
    const g=roadGrowth.forest();
    for(const e of [...s.fixed,...edges])g.join(e.i,e.j);
    const counts=new Map(),extra=[];
    for(const t of s.reserve){
      const a=g.root(t.i),b=g.root(t.j);
      if(a===b)continue;
      const x=counts.get(a)||0,y=counts.get(b)||0;
      if(x>=4&&y>=4)continue;
      counts.set(a,x+1);counts.set(b,y+1);extra.push(t);
    }
    return extra;
  }
  // Search outward from each permitted start. Bound the number of
  // partial paths, but keep alternatives per destination and all required stops.
  function trunks(s,pairs,importance,span,reach,fixed){
    const xy=s.pins.map(p=>p.xy),n=xy.length,ranked=[];
    const need=s.pins.map((p,i)=>p.via?i:-1).filter(i=>i>=0);
    const manual=s.from>=0||s.to>=0||need.length;
    const ends=xy.map((_,i)=>i).filter(i=>i!==s.to&&(s.from<0||i===s.from));
    const far=i=>Math.max(...xy.map(q=>distance(q,xy[i])));
    const starts=ends.map(i=>({i,rank:(s.to>=0?distance(xy[i],xy[s.to]):far(i))/span+importance[i]*.3}))
      .sort((a,b)=>b.rank-a.rank);
    for(const {i:start} of starts){
      // Keep one spatially ordered corridor in the beam. Otherwise a large
      // reward for reaching a required stop early can evict all paths which
      // visit the intermediate towns first, even along a straight valley.
      const a=xy[start],end=s.to>=0?s.to:xy.reduce((v,q,j)=>distance(q,a)>distance(xy[v],a)?j:v,start);
      const dx=xy[end][0]-a[0],dy=xy[end][1]-a[1],d2=dx*dx+dy*dy;
      const axis=xy.map(([x,y],j)=>({j,t:(x-a[0])*dx+(y-a[1])*dy,h:Math.abs((x-a[0])*dy-(y-a[1])*dx)}))
        .filter(v=>v.t>0&&v.t<d2&&(v.h<.095*d2||need.includes(v.j)))
        .sort((a,b)=>a.t-b.t).map(v=>v.j).concat(end);
      let beam=[{order:[start],axis:true,d:0,cost:0,bends:0,merit:importance[start],via:Number(need.includes(start))}];
      for(let depth=1;depth<n&&beam.length;depth++){
        const next=[];
        for(const state of beam){
          const {order}=state,i=order.at(-1),b=xy[i],origin=xy[start];
          for(let j=0;j<n;j++){
            const edge=pairs[i][j];
            if(!edge||order.includes(j)||fixed.has(j)&&order.some(k=>fixed.get(k)===fixed.get(j)))continue;
            const q=xy[j],leg=distance(b,q),d=state.d+leg;
            if(!leg||!manual&&d>1.65*span)continue;
            let turn=0;
            if(depth>1){
              const a=xy[order.at(-2)];
              turn=1-((b[0]-a[0])*(q[0]-b[0])+(b[1]-a[1])*(q[1]-b[1]))/(distance(a,b)*leg);
              if(turn>1.999999||!manual&&turn>1.6)continue;
            }
            const direct=distance(origin,q),merit=state.merit+importance[j],cost=state.cost+edge.cost;
            const via=state.via+Number(need.includes(j)),bends=state.bends+turn*turn;
            const score=.2*direct/span*(1+d*s.step/Math.max(.001,cost))+(merit+.49*(depth+1))/n+
              .18*(importance[start]+importance[j])-.46*(d-direct)/span-.047*bends;
            const route=[...order,j];
            if(via===need.length&&(s.to<0||s.to===j)&&(manual||d<=1.65*direct))
              ranked.push({order:route,score,reach:reach[start].size});
            if(j!==s.to)next.push({order:route,axis:state.axis&&j===axis[depth-1],d,cost,bends,merit,via,j,
              rank:score+.45*via-(s.to<0?0:.25*distance(q,xy[s.to])/span)});
          }
        }
        const used=new Map();beam=[];
        for(const candidate of next.sort((a,b)=>Number(b.axis)-Number(a.axis)||b.rank-a.rank)){
          const count=used.get(candidate.j)||0;if(count>=(s.from>=0?3:1))continue;
          beam.push(candidate);used.set(candidate.j,count+1);
          if(beam.length>=(s.from>=0?64:n))break;
        }
      }
    }
    return ranked.sort((a,b)=>b.reach-a.reach||b.score-a.score);
  }
  return {cycles,sparse,repair,trunks};
})();
