// National planning only. Distances stay in map units until assigned to a
// terrain leg. Clusters describe nearby settlements, not administrative areas.
const routeWeave=(()=>{
  const A=routeArt,W=routeWorks;
  const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const same=(a,b)=>a.cluster!=null&&a.cluster===b.cluster;
  const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)]||1;
  function groups(s,pool){
    const n=pool.length,g=roadGrowth.forest();
    s.clusters=0;s.spacing=1;
    if(n<2)return;
    const table=pool.map(a=>pool.map(b=>dist(a.xy,b.xy)));
    const rows=table.map(r=>[...r].sort((a,b)=>a-b));
    s.spacing=median(rows.map(r=>r[1]));
    if(n<4)return;
    const radius=Math.min(2.12*s.spacing,median(rows.map(r=>r[3]))*.93);
    const {W,land}=s.field;
    // Do not infer a metropolitan cluster just across a bay.
    const adjacent=(a,b)=>{
      const count=Math.ceil(dist(a,b));
      for(let i=1;i<count;i++){
        const k=Math.floor(a[0]+(b[0]-a[0])*i/count)+W*Math.floor(a[1]+(b[1]-a[1])*i/count);
        if(!land[k]||s.country.id&&s.owners.root[s.owners.grid[k]]!==s.country.id)return false;
      }
      return true;
    };
    const near=table.map((row,i)=>row.map((d,j)=>({d,j})).filter(t=>
      t.d>0&&t.d<=radius&&adjacent(pool[i].xy,pool[t.j].xy)));
    // Join dense cores first. A border town cannot bridge two cores.
    const core=near.map(r=>r.length>=(n>8?3:2));
    near.forEach((list,i)=>{if(core[i])for(const {j} of list)if(core[j])g.join(i,j);});
    const ids=new Set();
    near.forEach((list,i)=>{
      const k=core[i]?i:list.filter(t=>core[t.j]).sort((a,b)=>a.d-b.d)[0]?.j;
      if(k==null)return;
      const p=pool[i];p.cluster=g.root(k);ids.add(p.cluster);
      p.density=list.reduce((a,t)=>a+1-t.d/(radius*1.4),0);
    });
    s.clusters=ids.size;
  }

  function stations(s,pool){
    const n=pool.length;
    if(n<2)return pool.slice();
    const target=s.allStops||n<=5?n:Math.min(n,Math.max(4,Math.ceil(n*.40)+1,pool.filter(p=>p.place.kind==="capital").length));
    const chosen=[],remaining=new Set(pool);
    const spacing=s.spacing*2.3;
    const hub=p=>p.value+.18*Math.min(2,p.density||0)+((p.place.kind==="port"||p.place.symbol==="port") ? .38:0);
    const rank=p=>{
      const near=chosen.reduce((d,q)=>Math.min(d,dist(p.xy,q.xy)),Infinity);
      const shared=chosen.some(q=>same(p,q));
      return hub(p)+Math.min(1.35,near/spacing)*.85-(shared ? .42:0)
        +(!shared&&p.cluster!=null ? .24:0)+(p.place.kind==="capital"?5:0);
    };
    for(let i=0;i<n;i++){
      let best=-Infinity,which;
      for(const p of remaining){
        const score=rank(p);
        if(score>best){best=score;which=p;}
      }
      remaining.delete(which);chosen.push(which);
      which.tier=i<Math.ceil(Math.sqrt(target))||which.place.kind==="capital"?0:
        i<Math.ceil(target*.68)||hub(which)>.85?1:2;
    }
    s.nationPool=chosen;
    return chosen.slice(0,target);
  }

  // Include links between major stations even when local towns fill every
  // nearest-neighbour slot. This lets the railway bypass a lateral village.
  function express(s,lists,link){
    for(let i=0;i<lists.length;i++){
      if(s.pins[i].tier!==0)continue;
      const directions=new Set(),[x,y]=s.pins[i].xy;
      for(const e of lists[i]){
        const j=e.i===i?e.j:e.i,p=s.pins[j];
        if(p.tier!==0)continue;
        const octant=Math.floor((Math.atan2(p.xy[1]-y,p.xy[0]-x)+Math.PI)*4/Math.PI)%8;
        if(!directions.has(octant)){
          directions.add(octant);link(i,j);
        }
      }
    }
  }
  function bend(a,b,c){
    const u=dist(a,b),v=dist(b,c);
    if(!u||!v)return 0;
    return Math.max(0,1-((b[0]-a[0])*(c[0]-b[0])+(b[1]-a[1])*(c[1]-b[1]))/(u*v));
  }
  function curvature(points){
    let turns=0;
    for(let i=2;i<points.length;i++)turns+=bend(points[i-2],points[i-1],points[i]);
    return turns;
  }
  // A least-cost tree alone often joins a chain of small zigzags. Search
  // with an incoming bearing, then choose two compatible arms of a spine.
  function railway(s,edges){
    const pins=s.pins,adj=new Map(),visited=new Set(),unit=s.step*s.spacing;
    const add=(i,j,e)=>{
      if(!adj.has(i))adj.set(i,[]);
      adj.get(i).push({j,e});
    };
    for(const e of [...s.fixed,...edges]){
      add(e.i,e.j,e);add(e.j,e.i,e);
    }
    const xy=i=>pins[i]?.xy;
    const angle=(a,b,c)=>xy(a)&&xy(b)&&xy(c)?bend(xy(a),xy(b),xy(c)):0;
    for(let root=0;root<pins.length;root++){
      if(visited.has(root))continue;
      const first={i:root,prev:null,cost:0,km:0,order:[root],legs:[]};
      const queue=[first],states=new Map(),routes=new Map([[root,first]]);
      while(queue.length){
        let k=0;
        for(let j=1;j<queue.length;j++)if(queue[j].cost<queue[k].cost)k=j;
        const t=queue[k];queue[k]=queue.at(-1);queue.pop();
        if(t.key&&states.get(t.key)!==t)continue;
        const {i,prev}=t;visited.add(i);
        for(const {j,e} of adj.get(i)||[]){
          if(t.order.includes(j))continue;
          const key=i+"/"+j,turn=angle(prev,i,j);
          const d=e.options?.[0].stats.km||0;
          const cost=t.cost+(e.cost||0)*.58+d*.42+unit*(turn*.82+turn*turn*.88);
          if(cost>=(states.get(key)?.cost??Infinity))continue;
          const next={i:j,prev:i,cost,km:t.km+d,key,order:[...t.order,j],legs:[...t.legs,e]};
          states.set(key,next);queue.push(next);
          if(cost<(routes.get(j)?.cost??Infinity))routes.set(j,next);
        }
      }
      const arms=[...routes.values()].filter(t=>xy(t.i));
      let top=-1,pair=[];
      for(const a of arms)for(const b of arms){
        if(a===b||a.order.slice(1).some(i=>b.order.includes(i)))continue;
        const span=dist(xy(a.i),xy(b.i))*s.step,km=a.km+b.km;
        const turn=angle(a.order[1],root,b.order[1]);
        const merit=t=>Math.min(1,pins[t.i].value)+(pins[t.i].tier===0 ? .55:0);
        const score=span*(1+.20*(merit(a)+merit(b)))-.44*Math.max(0,km-span)
          -.16*(a.cost+b.cost-km)-unit*1.2*turn;
        if(score>top){top=score;pair=[a,b];}
      }
      for(const t of pair)for(const e of t.legs)e.priority=0;
      // Grow outwards from the entire spine. A relay station often avoids
      // two approaches entering the capital at almost the same angle.
      const joined=new Set([root,...pair.flatMap(t=>t.order)]),parent=new Map(),built=[],incident=new Map();
      const note=e=>{
        built.push(e);
        for(const [a,b] of [[e.i,e.j],[e.j,e.i]]){
          if(!incident.has(a))incident.set(a,[]);
          incident.get(a).push(b);
        }
      };
      for(const t of pair)for(const e of t.legs)note(e);
      const side=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
      // A chord crossing is only a soft cost. Never infer a transfer there.
      const crosses=(e,f)=>{
        if(e.hit||f.hit)return false;
        const a=xy(e.i),b=xy(e.j),c=xy(f.i),d=xy(f.j);
        return side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0;
      };
      const frontier=new Map();
      function expose(i){
        for(const {j,e} of adj.get(i)||[])if(!joined.has(j))
          frontier.set(e,{i,j,penalty:built.some(f=>crosses(e,f))?1:0});
      }
      for(const i of joined)expose(i);
      while(frontier.size){
        let best=Infinity,edge;
        for(const [e,{i,j,penalty}] of frontier){
          if(joined.has(j)){frontier.delete(e);continue;}
          const near=incident.get(i)||[];
          const bends=near.map(k=>angle(k,i,j));
          const squeeze=bends.some(b=>b>1.81)?1.8:0;
          const branch=near.length===1 ? .34*bends[0]:.25*Math.max(0,near.length-1)**2;
          const length=e.options?.[0].stats.km||0;
          const score=e.options?(e.cost*.57+length*.43+unit*(squeeze+branch+1.7*penalty))/
            (1+.1*Math.min(2,pins[j]?.value||0)):0;
          if(score<best){best=score;edge=e;}
        }
        if(!edge)break;
        const {i,j}=frontier.get(edge);frontier.delete(edge);
        joined.add(j);note(edge);parent.set(j,{i,edge});
        for(const [e,r] of frontier)if(!r.penalty&&crosses(e,edge))r.penalty=1;
        expose(j);
      }
      for(const j of joined)if(pins[j]?.tier<2){
        for(let k=j;parent.has(k);){
          const {i,edge}=parent.get(k);
          edge.priority??=1;k=i;
        }
      }
    }
  }

  function overlaps(edge,lines){
    const ix=W.index(edge.options[0].line),length=ix.offset.at(-1);
    const r=Math.max(.15,Math.min(3,length*.035));
    let count=0;
    for(let j=1;j<=12;j++){
      const [x,y]=ix.at(length*j/13).pt;
      if(lines.some(o=>W.project(o,{x,y},r))&&++count>4)return true;
    }
    return false;
  }
  // Add cycle edges only AFTER the tree has been merged. Update all pairs
  // after each shortcut, so parallel fixes cannot claim the same savings.
  function shortcuts(s,main,edges,merged){
    const n=s.pins.length;
    if(!s.links||n<(s.retrofit?2:3)||!main.length&&!s.retrofit)return [];
    const candidates=edges.filter(e=>!e.hit&&!main.includes(e));
    if(!candidates.length)return [];
    const D=roadOptions.detours(s,merged),lines=s.roads.concat(merged.map(e=>e.options[0].line));
    const degree=new Uint16Array(n),extra=[],dense=s.links===2;
    for(const e of main){degree[e.i]++;if(!e.hit)degree[e.j]++;}
    const budget=Math.ceil(n*(dense ? .32:.16));
    const pool=new Set(candidates);
    while(extra.length<budget){
      let best,score=0;
      for(const e of pool){
        const {i,j,cost}=e,a=s.pins[i],b=s.pins[j],urban=same(a,b);
        const km=e.options[0].stats.km,air=dist(a.xy,b.xy)*s.step,d=D[i][j];
        if(!isFinite(d)||!air||d/air<(dense?1.55:2.10)-(urban ? .25:0)||
          d/km<(dense?1.30:1.56)-(urban ? .12:0)||degree[i]>=5||degree[j]>=5)continue;
        if(km>s.spacing*s.step*(urban?3.5:dense?3.1:2.55))continue;
        const benefit=(d-km)/Math.max(cost,s.step);
        const demand=1+Math.min(2,a.value+b.value)*.16+(urban ? .5:0);
        const v=benefit*demand*(degree[i]===1||degree[j]===1?1.18:1);
        if(v>(dense ? .23:.45)&&v>score){score=v;best=e;}
      }
      if(!best)break;
      pool.delete(best);
      if(overlaps(best,lines))continue;
      const {i,j}=best,km=best.options[0].stats.km;
      best.shortcut=true;best.priority=same(s.pins[i],s.pins[j])||s.pins[i].tier+s.pins[j].tier<3?1:2;
      best.before=D[i][j];best.air=dist(s.pins[i].xy,s.pins[j].xy)*s.step;
      extra.push(best);degree[i]++;degree[j]++;lines.push(best.options[0].line);
      const x=D[i].slice(0,n),y=D[j].slice(0,n);
      for(let a=0;a<n;a++)for(let b=0;b<a;b++)
        D[a][b]=D[b][a]=Math.min(D[a][b],Math.min(x[a]+y[b],y[a]+x[b])+km);
    }
    return extra;
  }
  return {groups,stations,railway,express,curvature,shortcuts,bend};
})();
