// Planning helpers use arc stations on the displayed curves, in map units.
const roadOptions=(()=>{
  const A=routeArt,W=routeWorks,Q=routePath;
  const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const allowed=(o,t)=>!o.works.some(r=>r.from+1e-7<t&&t<r.to-1e-7);
  function station(s,o,pos,xy){
    let pt=A.point(...xy);
    const i=Math.round(pos);
    if(A.same(pt,o.points[i]))pos=i;
    if(!allowed(o,pos)||!s.wet&&routeLandCell(pt,s.field)<0)return;
    if(!Number.isInteger(pos)&&o.points.length>=A.nodes)return;
    return {id:o.id,pos,pt,title:o.ref||o.name};
  }
  function gates(s,pin,roads){
    const xy=pin.xy,all=[];
    const cache=pin.cache;
    if(cache&&cache.wet===s.wet&&cache.items===s.items&&cache.kind===s.kind)return cache.gates;
    const lookup=new Map(roads.map(o=>[o.id,o]));
    for(const v of Q.candidates(roads,xy)){
      const o=lookup.get(v.id);
      const hit=station(s,o,v.pos,v.pt);
      if(hit){
        if(v.d<=.00072&&!Number.isInteger(hit.pos))hit.pt=xy;
        all.push(hit);
      }
      // A projection in a structure or on an island must not hide the
      // usable approaches on the same road. Keep a few different bearings.
      let near=[];
      for(let j=0;j<o.points.length;j++){
        const d=dist(o.points[j],xy);
        if(near.length===5&&d>=near[4].d)continue;
        const q=station(s,o,j,o.points[j]);if(!q)continue;
        near.push({...q,d});near.sort((a,b)=>a.d-b.d);near.length=Math.min(near.length,5);
      }
      all.push(...near);
    }
    for(const a of all)a.d=dist(xy,a.pt);
    all.sort((a,b)=>a.d-b.d||a.id-b.id||a.pos-b.pos);
    const list=[];
    if(all.length&&all[0].d===0)list.push(all[0]);
    else if(all.length){
      const limit=Math.max(30,all[0].d*3.5+12);
      for(const a of all){
        if(a.d>limit||list.length===3)break;
        if(list.some(b=>dist(a.pt,b.pt)<Math.max(.1,Math.min(4,a.d*.12))))continue;
        if(list.some(b=>a.id===b.id&&dist(a.pt,b.pt)<Math.max(4,.65*a.d)))continue;
        list.push(a);
      }
    }
    pin.cache={items:s.items,wet:s.wet,kind:s.kind,gates:list};return list;
  }

  // Intersect the requested circumference with sampled road spans. Keep
  // the original station so the normal transaction can subdivide the road.
  const tau=Math.PI*2;
  function ring(s){
    const {xy:c,name}=s.pins[0],r=s.radius,{W:width,H:height}=s.field;
    if(!Number.isFinite(r)||r<4||r>Math.min(c[0],c[1],width-c[0],height-c[1]))return {error:"半径超出可用范围，请缩小半径或更换中心。"};
    const anchors=[],hits=[];
    for(const o of s.roads){
      const {samples}=A.track(o),ix=W.index(o);
      for(let j=1;j<samples.length;j++){
        const a=samples[j-1],b=samples[j],x=a[0]-c[0],y=a[1]-c[1],dx=b[0]-a[0],dy=b[1]-a[1];
        const m=dx*dx+dy*dy,k=dx*x+dy*y,dis=k*k-m*(x*x+y*y-r*r);
        if(dis<=0||!m)continue;
        for(const t of [(-k-Math.sqrt(dis))/m,(-k+Math.sqrt(dis))/m]){
          if(t<0||t>1)continue;
          const pos=ix.position(ix.ds[j-1]+t*(ix.ds[j]-ix.ds[j-1]));
          const hit=station(s,o,pos,[a[0]+dx*t,a[1]+dy*t]);
          if(!hit)continue;
          const ang=Math.atan2(hit.pt[1]-c[1],hit.pt[0]-c[0]);
          hits.push({ang,pt:hit.pt,hit});
        }
      }
    }
    const gap=a=>anchors.every(b=>Math.abs(Math.sin((a-b.ang)*.5))>.065);
    for(const v of hits.sort((a,b)=>a.ang-b.ang))if(anchors.length<16&&gap(v.ang))anchors.push(v);
    // Fill angular gaps with dry survey points. A missing wedge blocks
    // the entire loop instead of silently cutting across the water.
    for(let j=0;j<12;j++){
      const ang=j*tau/12-Math.PI;
      if(!gap(ang))continue;
      let point;
      for(const scale of [1,.94,1.06,.86,1.14,.78,1.22]){
        const x=c[0]+Math.cos(ang)*r*scale,y=c[1]+Math.sin(ang)*r*scale;
        if(x<0||x>width||y<0||y>height)continue;
        const pt=A.point(x,y);
        if(s.wet||routeLandCell(pt,s.field)>=0){point=pt;break;}
      }
      if(!point)return {error:"环线经过水面。请调整半径或中心，或允许跨水。"};
      anchors.push({ang,pt:point});
    }
    anchors.sort((a,b)=>a.ang-b.ang);
    const path=anchors.map(a=>a.pt);path.push(path[0]);
    const legs=path.slice(1).map((p,i)=>({a:i,b:i+1,path:[path[i],p]}));
    const contacts=anchors.filter(a=>a.hit).map(a=>a.hit);
    return {ring:true,i:0,j:0,path,legs,contacts,center:c,radius:r,name:name+(s.kind==="rail"?"铁路环线":"环线")};
  }
  function smoothLoop(o){
    const pts=o.points,n=pts.length-1;
    const guides=(o.guides||[]).filter(g=>g[0]!==0&&g[0]!==n);
    guides.push([0,null,A.handle(pts[0],pts[1],pts[n-1]),false],[n,A.handle(pts[0],pts[n-1],pts[1]),null,false]);
    return {...o,guides:guides.sort((a,b)=>a[0]-b[0])};
  }
  function validLoop(edge,o){
    if(!A.same(o.points[0],o.points.at(-1))||!edge.contacts.every(h=>o.points.some(p=>A.same(p,h.pt))))return false;
    if(edge.regional){
      const seen=new Set(o.points.slice(0,-1).map(pt=>pt.join()));
      if(seen.size!==o.points.length-1||!edge.stops.every(pt=>seen.has(pt.join())))return false;
    }
    const {samples}=A.track(o),[x,y]=edge.center;
    let winding=0;
    const grid=new Map(),unit=Math.max(.25,edge.radius/12);
    const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
    for(let i=1;i<samples.length;i++){
      const a=samples[i-1],b=samples[i],u=a[0]-x,v=a[1]-y,t=b[0]-x,z=b[1]-y;
      if(!edge.regional){
        if(Math.hypot(t,z)<.4*edge.radius||Math.hypot(t,z)>1.8*edge.radius)return false;
        const angle=Math.atan2(u*z-v*t,u*t+v*z);
        if(Math.abs(angle)>Math.PI*.7)return false;
        winding+=angle;
      }else{
        // Regional circuits can be concave. Check signed area and reject
        // immediate reversals, including the closing join at the first stop.
        winding+=u*z-v*t;
        const d=samples[i===1?samples.length-2:i-2];
        if(Math.abs(cross(d,a,b))<1e-9&&(a[0]-d[0])*(b[0]-a[0])+(a[1]-d[1])*(b[1]-a[1])<0)return false;
      }
      for(let col=Math.floor(Math.min(u,t)/unit);col<=Math.floor(Math.max(u,t)/unit);col++)
        for(let row=Math.floor(Math.min(v,z)/unit);row<=Math.floor(Math.max(v,z)/unit);row++){
          const cell=col+","+row,list=grid.get(cell)||[];
          for(const k of list){
            if(i===k+1||i===samples.length-1&&k===1)continue;
            const d=samples[k-1],e=samples[k];
            if(Math.max(d[0],e[0])<Math.min(a[0],b[0])||Math.min(d[0],e[0])>Math.max(a[0],b[0])||
               Math.max(d[1],e[1])<Math.min(a[1],b[1])||Math.min(d[1],e[1])>Math.max(a[1],b[1]))continue;
            if(cross(a,b,d)*cross(a,b,e)<=0&&cross(d,e,a)*cross(d,e,b)<=0)return false;
          }
          list.push(i);grid.set(cell,list);
        }
    }
    return edge.regional?Math.abs(winding)>.001:Math.abs(winding-tau)<.001;
  }

  // Compare actual travel distances before adding a shortcut. Each road
  // access has its own vertex. Traversing an existing component is not free.
  function detours(s,chosen){
    const stops=[...s.fixed,...chosen.filter(e=>e.hit)],n=s.pins.length,N=n+stops.length;
    const m=Array.from({length:N},(_,i)=>Array.from({length:N},(_,j)=>i===j?0:Infinity));
    const link=(a,b,d)=>m[a][b]=m[b][a]=Math.min(m[a][b],d);
    const length=e=>e.options?.[e.choice].stats.km||0;
    const trunk=chosen.find(e=>e.spine);
    for(const e of chosen)if(!e.hit&&!e.spine&&!e.spur){
      if(s.national&&e.order?.length>2){
        const o=e.options[e.choice].line,ix=W.index(o);
        let prev=0;
        for(let j=1;j<e.order.length;j++){
          const k=o.points.findIndex(p=>A.same(p,s.pins[e.order[j]].xy));
          link(e.order[j-1],e.order[j],(ix.offset[k]-ix.offset[prev])*s.step);prev=k;
        }
      }else link(e.i,e.j,length(e));
    }
    if(trunk){
      const line=trunk.options[trunk.choice].line,ix=W.index(line);
      const offset=pt=>ix.offset[line.points.findIndex(p=>A.same(p,pt))]*s.step;
      const anchors=trunk.order.map(i=>({i,pos:offset(s.pins[i].xy),km:0}));
      for(const e of chosen)if(e.spur)anchors.push({i:e.i,pos:offset(e.spur.pt),km:length(e)});
      for(const a of anchors)for(const b of anchors)link(a.i,b.i,Math.abs(a.pos-b.pos)+a.km+b.km);
    }
    const cache=s.distances??=new Map();
    const old=s.national&&stops.length>1?Q.matrix(s.roads,s.kind,stops.map(e=>e.hit)):null;
    stops.forEach((e,i)=>{
      link(e.i,n+i,length(e));
      for(let k=0;k<i;k++){
        const r=stops[k];if(e.j!==r.j)continue;
        if(old){link(n+i,n+k,old[i][k]*s.step);continue;}
        const key=[r.hit.id,r.hit.pos,e.hit.id,e.hit.pos].join("/");
        if(!cache.has(key))cache.set(key,(Q.shortest(s.roads,s.kind||"road",r.hit,e.hit)?.length??Infinity)*s.step);
        link(n+i,n+k,cache.get(key));
      }
    });
    for(let k=0;k<N;k++)for(let i=0;i<N;i++)for(let j=0;j<N;j++)m[i][j]=Math.min(m[i][j],m[i][k]+m[k][j]);
    return m;
  }
  function backups(s,chosen,edges){
    const result=[...chosen];
    for(let i=0;i<s.backup;i++){
      const lengths=detours(s,result),pool=[];
      for(const edge of edges){
        if(edge.hit||result.includes(edge)||s.spine?.order.some((v,i,path)=>v===edge.i&&(path[i-1]===edge.j||path[i+1]===edge.j)))continue;
        const d=lengths[edge.i][edge.j],km=edge.options[edge.choice].stats.km;
        if(!Number.isFinite(d)||d<km*1.08)continue;
        pool.push({edge,d,score:(d-km)/Math.max(edge.cost,s.step)});
      }
      let found=false;
      for(const {edge,d} of pool.sort((a,b)=>b.score-a.score)){
        // Avoid duplicating a trunk. Sample the candidate at equal arc
        // intervals, testing against the committed and proposed network.
        const ix=W.index(edge.options[edge.choice].line),lines=[...s.roads,...result.map(e=>e.options[e.choice].line)];
        const eps=Math.max(.15,Math.min(3,ix.offset.at(-1)*.035));
        let shared=0;
        for(let j=1;j<=12;j++){
          const pt=ix.at(ix.offset.at(-1)*j/13).pt;
          if(lines.some(o=>W.project(o,{x:pt[0],y:pt[1]},eps)))shared++;
          if(shared>5)break;
        }
        if(shared>5)continue;
        edge.backup=true;edge.before=d;edge.name="备用 · "+edge.name;
        for(const opt of edge.options)opt.line={...opt.line,name:edge.name.slice(0,52)};
        result.push(edge);found=true;break;
      }
      if(!found)break;
    }
    return result;
  }
  return {gates,ring,smoothLoop,validLoop,backups,detours};
})();

