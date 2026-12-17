// Distances are map units along the displayed splines. Temporary stations
// split an edge for just this query. The editor's nodes are never modified.
const routePath=(()=>{
  const A=routeArt,W=routeWorks;
  function candidates(lines,xy){
    const result=[];
    for(const o of lines){
      if(!o.on)continue;
      // Unrounded stations matter on long spans. Editing projections
      // normally round to persisted node and structure precision.
      const {samples}=A.track(o),ix=W.index(o);
      let best=Infinity,m=0,pt;
      for(let k=1;k<samples.length;k++){
        const a=samples[k-1],b=samples[k],dx=b[0]-a[0],dy=b[1]-a[1];
        const t=clamp(((xy[0]-a[0])*dx+(xy[1]-a[1])*dy)/(dx*dx+dy*dy||1),0,1);
        const x=a[0]+dx*t,y=a[1]+dy*t,d2=(x-xy[0])**2+(y-xy[1])**2;
        if(d2>=best)continue;
        best=d2;pt=[x,y];m=t===1?ix.ds[k]:ix.ds[k-1]+t*(ix.ds[k]-ix.ds[k-1]);
        if(!best)break;
      }
      if(pt)result.push({id:o.id,pos:ix.position(m),pt,d:Math.sqrt(best)});
    }
    return result.sort((a,b)=>a.d-b.d||a.id-b.id);
  }
  // An exact shared node is a transfer unless it is inside a structure.
  // A station created by a click is local to that particular route.
  // In mixed journeys the three networks stay separate even when the points
  // coincide. Stations and actual berths are the only cross-mode links.
  const speeds={express:105,trunk:80,road:60,regional:50,local:35,rail:110,fast:240,sea:36,ferry:23};
  function interchanges(lines,places=[],field=null){
    const sites=new Map(),rail=new Map(),sea=new Map(),land=new Set(),links=new Map();
    for(const p of places){
      if(p.on===false||!(p.kind==="capital"||p.kind==="city"||(p.kind==="port"||p.symbol==="port")))continue;
      sites.set(A.point(p.x,p.y).join(),p);
    }
    for(const o of lines){
      if(!o.on)continue;
      const stops=new Set(o.stationNodes),last=o.points.length-1,loop=A.same(o.points[0],o.points[last]);
      let j=0;
      o.points.forEach((pt,i)=>{
        while(j<o.works.length&&o.works[j].to<=i+1e-7)j++;
        if(o.works[j]?.from<i-1e-7)return;
        const k=pt.join(),terminal=i===0||i===last;
        if(o.kind==="sea"){if(terminal)sea.set(k,pt);return;}
        land.add(k);
        if(o.kind!=="rail")return;
        const t=rail.get(k)||{degree:0};
        t.degree+=terminal?1:2;
        t.station||=stops.has(i)||terminal&&!loop||sites.has(k);
        rail.set(k,t);
      });
    }
    const station=k=>rail.get(k)?.station||rail.get(k)?.degree>=3;
    // Regenerate the exact water-cell centre used by the sailing generator.
    // A nearby ship track, the other bank and arbitrary coast points do not qualify.
    if(field&&sea.size&&sites.size){
      let water,ocean;
      const berths=[...sea.values()];
      const {W,H}=field;
      for(const [k,p] of sites){
        if(!land.has(k)||sea.has(k))continue;
        if(p.dock){
          if(harbors.valid(p,field.land,W,H)&&sea.has(p.dock.join()))
            links.set(p.dock.join(),{k,d:1,port:true});
          continue;
        }
        const pt=A.point(p.x,p.y),port=(p.kind==="port"||p.symbol==="port");
        const reach=Math.max(3,Math.min(48,Math.min(W,H)*(port ? .034 : .018)));
        if(!berths.some(q=>Math.hypot(q[0]-p.x,q[1]-p.y)<reach))continue;
        water??={W,H,land:field.land.map(v=>v?0:1)};
        let q=routeSea.berth({water},[p.x,p.y],port);
        if(!q||!sea.has(q.join())){
          ocean??={W,H,land:settlementModel.ocean(field.land,W,H)};
          q=routeSea.berth({water:ocean},[p.x,p.y],port);
        }
        if(!q||!sea.has(q.join()))continue;
        const d=Math.hypot(pt[0]-q[0],pt[1]-q[1]),old=links.get(q.join());
        if(!old||!old.port&&d<old.d)links.set(q.join(),{k,d});
      }
    }
    return {station,sites,links};
  }
  function access(lines,xy,ctx){
    const hits=candidates(lines.filter(o=>o.kind==="road"),xy);
    for(const o of lines){
      if(!o.on||o.kind==="road")continue;
      let best,j=0;
      o.points.forEach((pt,i)=>{
        if(o.kind==="sea"?i!==0&&i!==o.points.length-1:!ctx.station(pt.join()))return;
        while(j<o.works.length&&o.works[j].to<=i+1e-7)j++;
        if(o.works[j]?.from<i-1e-7)return;
        const d=Math.hypot(pt[0]-xy[0],pt[1]-xy[1]);
        if(!best||d<best.d)best={id:o.id,pos:i,pt,d};
      });
      if(best)hits.push(best);
    }
    return hits.sort((a,b)=>a.d-b.d||a.id-b.id);
  }
  function transfers(nodes,adj,ctx){
    const {sites,links,station}=ctx;
    function connect(a,b,name){
      if(!a||!b)return;
      const sea=a.kind==="sea"||b.kind==="sea";
      const length=Math.hypot(a.pt[0]-b.pt[0],a.pt[1]-b.pt[1]);
      for(const [l,r] of [[a,b],[b,a]])adj[l.v].push({
        to:r.v,transfer:true,fromKind:l.kind,toKind:r.kind,p:l.pt,q:r.pt,
        length,wait:sea?40:15,name:name||""
      });
    }
    for(const [k,t] of nodes){
      const name=sites.get(k)?.name;
      if(station(k))connect(t.road,t.rail,name);
      if(!t.sea)continue;
      const key=t.road||station(k)&&t.rail?k:links.get(k)?.k;
      const terminal=nodes.get(key);
      if(!terminal)continue;
      connect(terminal.road,t.sea,sites.get(key)?.name);
      if(station(key))connect(terminal.rail,t.sea,sites.get(key)?.name);
    }
  }
  function build(lines,kind,a,b,gates=[a,b],ctx=null){
    const hubs=new Map();
    const ports=new Map();
    const nodes=new Map(),adj=[];
    const vertex=key=>{
      if(!nodes.has(key)){nodes.set(key,adj.length);adj.push([]);}
      return nodes.get(key);
    };
    let start,finish;
    for(const o of lines){
      if(!o.on||!ctx&&o.kind!==kind)continue;
      const ix=W.index(o),stations=o.points.map((_,i)=>i);
      const stops=new Set(gates.filter(p=>p.id===o.id).map(p=>p.pos));
      for(const pos of stops)if(!Number.isInteger(pos)&&pos>0&&pos<o.points.length-1)stations.push(pos);
      stations.sort((x,y)=>x-y);
      let prev,from,offset,span=0;
      for(const pos of stations){
        while(span<o.works.length&&o.works[span].to<=pos+1e-7)span++;
        const privateNode=!Number.isInteger(pos)||o.works[span]?.from<pos-1e-7||o.kind==="sea"&&pos>0&&pos<o.points.length-1;
        const k=!privateNode&&o.points[pos].join();
        const v=vertex(privateNode?o.id+"/"+pos:o.kind+"/"+k);
        if(ctx&&!privateNode){
          if(!hubs.has(k))hubs.set(k,{});
          hubs.get(k)[o.kind]={v,pt:o.points[pos],kind:o.kind};
        }
        if(stops.has(pos))ports.set(o.id+"/"+pos,v);
        if(a.id===o.id&&a.pos===pos)start=v;
        if(b.id===o.id&&b.pos===pos)finish=v;
        const m=ix.offsetAt(pos);
        if(prev!==undefined&&prev!==v&&m>offset){
          adj[prev].push({to:v,o,from,end:pos,length:m-offset});
          adj[v].push({to:prev,o,from:pos,end:from,length:m-offset});
        }
        prev=v;from=pos;offset=m;
      }
    }
    if(ctx)transfers(hubs,adj,ctx);
    return {adj,start,finish,ports};
  }
  function search(adj,start,finish,policy=null,step=1){
    const dist=new Float64Array(adj.length).fill(Infinity),prev=[],heap=[];
    const tie=new Float64Array(adj.length).fill(Infinity);
    const better=(d,t,x,y)=>d<x||d===x&&t<y;
    const first=(a,b)=>better(a.d,a.t,b.d,b.t);
    function push(v,d,t){
      const next={v,d,t};
      let i=heap.length;
      while(i){
        const p=(i-1)>>1;
        if(!first(next,heap[p]))break;
        heap[i]=heap[p];i=p;
      }
      heap[i]=next;
    }
    function pop(){
      const item=heap[0],last=heap.pop();
      if(!heap.length)return item;
      let i=0;
      while(i*2+1<heap.length){
        let j=i*2+1;
        if(j+1<heap.length&&first(heap[j+1],heap[j]))j++;
        if(!first(heap[j],last))break;
        heap[i]=heap[j];i=j;
      }
      heap[i]=last;return item;
    }
    dist[start]=tie[start]=0;push(start,0,0);
    while(heap.length){
      const {v,d,t}=pop();
      if(v===finish)break;
      if(better(dist[v],tie[v],d,t))continue;
      for(const e of adj[v]){
        let cost=e.length,secondary=0;
        if(policy){
          const speed=e.transfer?20:speeds[e.o.grade]||speeds[e.o.kind];
          e.minutes=e.length*step*60/speed+(e.wait||0);
          if(policy==="few"){cost=Number(!!e.transfer);secondary=e.minutes;}
          else if(policy==="fast"){cost=e.minutes;secondary=e.length;}
          else secondary=e.minutes;
        }
        const n=d+cost,u=t+secondary;
        if(!better(n,u,dist[e.to],tie[e.to]))continue;
        dist[e.to]=n;tie[e.to]=u;if(finish!=null)prev[e.to]={v,e};push(e.to,n,u);
      }
    }
    return {dist,prev};
  }
  // All reuse gates share one topology. Fractional stations remain private
  // to their line, just as in an individual shortest-path query.
  function matrix(lines,kind,gates){
    if(!gates.length)return [];
    const {adj,ports}=build(lines,kind,gates[0],gates[0],gates);
    const ids=gates.map(g=>ports.get(g.id+"/"+g.pos));
    return ids.map(i=>{
      const dist=i==null?[]:search(adj,i).dist;
      return ids.map(j=>dist[j]??Infinity);
    });
  }
  function shortest(lines,kind,a,b,options={}){
    const mixed=kind==="mixed",policy=mixed?options.policy||"fast":null;
    const ctx=mixed?options.ctx||interchanges(lines):null;
    const aa=options.starts||[a],bb=options.ends||[b];
    const {adj,ports}=build(lines,kind,a,b,[...aa,...bb],ctx);
    function gate(list,entry){
      const virtual=adj.length;adj.push([]);
      let found=false;
      for(const pin of list){
        const v=ports.get(pin.id+"/"+pin.pos);if(v==null)continue;
        found=true;
        adj[entry?virtual:v].push({pin,to:entry?v:virtual,length:0,o:{kind:"road"}});
      }
      return found?virtual:undefined;
    }
    const start=gate(aa,true),finish=gate(bb,false);
    if(start===undefined||finish===undefined)return null;
    const {dist,prev}=search(adj,start,finish,policy,options.step||1);
    if(!Number.isFinite(dist[finish]))return null;
    const path=[],legs=[];
    for(let v=finish;v!==start;v=prev[v].v)path.push(prev[v].e);
    path.reverse();
    const origin=path.shift().pin,destination=path.pop().pin;
    for(const e of path){
      if(e.transfer){legs.push({...e,o:{kind:"transfer",id:0,ref:"",name:e.name}});continue;}
      const last=legs.at(-1);
      // A loop may jump between two different stations at one coordinate.
      if(last&&last.o===e.o&&last.end===e.from&&(e.end-e.from)*(last.end-last.from)>0){
        last.end=e.end;last.length+=e.length;last.minutes+=e.minutes||0;
      }else legs.push({o:e.o,from:e.from,end:e.end,length:e.length,minutes:e.minutes||0});
    }
    let cumulative=0;
    for(const leg of legs){
      leg.cumulative=cumulative+=leg.length;
      if(leg.transfer){
        const [x,y]=leg.p,[u,v]=leg.q;
        leg.box=[Math.min(x,u),Math.min(y,v),Math.max(x,u),Math.max(y,v)];
        leg.d="M"+leg.p.join(" ")+"L"+leg.q.join(" ");continue;
      }
      const {o,from,end}=leg,ix=W.index(o),lo=Math.min(from,end),hi=Math.max(from,end);
      const clip=W.slice(o,lo,hi);
      leg.d=from<end?clip.d:backward(clip.d);
      leg.m0=ix.offsetAt(from);leg.m1=ix.offsetAt(end);
      leg.p=ix.at(leg.m0).pt;leg.q=ix.at(leg.m1).pt;

      const samples=A.track(o).samples;
      const box=leg.box=[Infinity,Infinity,-Infinity,-Infinity];
      const add=([x,y])=>{box[0]=Math.min(box[0],x);box[1]=Math.min(box[1],y);box[2]=Math.max(box[2],x);box[3]=Math.max(box[3],y);};
      add(leg.p);add(leg.q);
      for(let k=clip.start.k;k<clip.end.k;k++)add(samples[k]);
    }
    return {legs,length:cumulative,origin,destination,mixed,policy,
      changes:legs.filter(t=>t.transfer).length,minutes:legs.reduce((n,t)=>n+t.minutes,0)};
  }
  // routeWorks.slice emits only M, C and L in absolute coordinates.
  function backward(d){
    const parts=d.split(/(?=[CL])/),stack=[];
    let p=parts[0].slice(1);
    for(const cmd of parts.slice(1)){
      const v=cmd.slice(1).split(" ");
      stack.push(cmd[0]==="C"?"C"+[v[2],v[3],v[0],v[1],p].join(" "):"L"+p);
      p=v.slice(-2).join(" ");
    }
    return "M"+p+stack.reverse().join("");
  }
  // Find a chain of *possible* repairs between the two components. No
  // crossing/proximity is ever counted as a traversable edge by Dijkstra.
  function diagnosis(rows,a,b){
    const component=new Map(),adj=rows.group.map(()=>[]);
    rows.group.forEach(({ids},i)=>ids.forEach(id=>component.set(id,i)));
    const start=component.get(a.id),finish=component.get(b.id);
    if(start===undefined||finish===undefined||start===finish)return [];
    for(const type of ["cross","gap"])for(const r of rows[type]){
      const i=component.get(r.a.id),j=component.get(r.b.id);
      if(i===j)continue;
      adj[i].push({v:j,type,r});adj[j].push({v:i,type,r});
    }
    const queue=[start],seen=new Set(queue),prev=[];
    for(let k=0;k<queue.length;k++){
      const i=queue[k];if(i===finish)break;
      for(const e of adj[i]){
        if(seen.has(e.v))continue;
        seen.add(e.v);queue.push(e.v);prev[e.v]={parent:i,type:e.type,r:e.r};
      }
    }
    if(!seen.has(finish))return [];
    const result=[];
    for(let i=finish;i!==start;i=prev[i].parent)result.push(prev[i]);
    return result.reverse();
  }
  function csv(query,step){
    const text=v=>{
      const s=String(v??"").replace(/[\r\n]/g," ");
      return '"'+(/^\s*[=+\-@]/.test(s)?"'":"")+s.replaceAll('"','""')+'"';
    };
    const km=n=>(n*step).toFixed(6),xy=p=>p.map(x=>x.toFixed(3));
    const [a,b]=query.pins;
    const heading="分段,类型,编号,线路名,分段_km,累计_km,起点_x,起点_y,终点_x,终点_y,起点名称,终点名称,起点偏移_km,终点偏移_km";
    const more=query.result.mixed;
    csvFile("itinerary.csv",heading+(more?",预计分钟,换乘前,换乘后":""),
      query.result.legs.map((t,i)=>[i+1,t.transfer?"换乘":A.kinds[t.o.kind][0],text(t.o.ref),text(t.o.name),km(t.length),km(t.cumulative),
        ...xy(t.p),...xy(t.q),text(a.name),text(b.name),km(a.hit.d),km(b.hit.d),
        ...(more?[t.minutes.toFixed(2),t.transfer?A.kinds[t.fromKind][0]:"",t.transfer?A.kinds[t.toKind][0]:""]:[])]));
  }
  return {candidates,shortest,matrix,diagnosis,csv,interchanges,access,speeds};
})();

