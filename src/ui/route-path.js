// Distances are map units along the displayed splines. Temporary stations
// split an edge for just this query. The editor's nodes are never modified.
const routePath=(()=>{
  const A=routeArt,W=routeWorks;
  function candidates(lines,xy){
    const result=[];
    for(const o of lines){
      if(!o.on||o.kind==="sea")continue;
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
  function build(lines,kind,a,b){
    const nodes=new Map(),adj=[];
    const vertex=key=>{
      if(!nodes.has(key)){nodes.set(key,adj.length);adj.push([]);}
      return nodes.get(key);
    };
    let start,finish;
    for(const o of lines){
      if(!o.on||o.kind!==kind||o.kind==="sea")continue;
      const ix=W.index(o),stations=o.points.map((_,i)=>i);
      for(const p of [a,b])if(p.id===o.id&&!Number.isInteger(p.pos)&&p.pos>0&&p.pos<o.points.length-1)stations.push(p.pos);
      stations.sort((x,y)=>x-y);
      let prev,from,offset,span=0;
      for(const pos of stations){
        while(span<o.works.length&&o.works[span].to<=pos+1e-7)span++;
        const privateNode=!Number.isInteger(pos)||o.works[span]?.from<pos-1e-7;
        const v=vertex(privateNode?o.id+"/"+pos:o.points[pos].join(","));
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
    return {adj,start,finish};
  }
  function shortest(lines,kind,a,b){
    const {adj,start,finish}=build(lines,kind,a,b);
    if(start===undefined||finish===undefined)return null;
    const dist=new Float64Array(adj.length).fill(Infinity),prev=[],heap=[];
    function push(v,d){
      let i=heap.length;
      while(i){
        const p=(i-1)>>1;
        if(heap[p].d<=d)break;
        heap[i]=heap[p];i=p;
      }
      heap[i]={v,d};
    }
    function pop(){
      const item=heap[0],last=heap.pop();
      if(!heap.length)return item;
      let i=0;
      while(i*2+1<heap.length){
        let j=i*2+1;
        if(j+1<heap.length&&heap[j+1].d<heap[j].d)j++;
        if(heap[j].d>=last.d)break;
        heap[i]=heap[j];i=j;
      }
      heap[i]=last;return item;
    }
    dist[start]=0;push(start,0);
    while(heap.length){
      const {v,d}=pop();
      if(v===finish)break;
      if(d>dist[v])continue;
      for(const e of adj[v]){
        const n=d+e.length;
        if(n>=dist[e.to])continue;
        dist[e.to]=n;prev[e.to]={v,e};push(e.to,n);
      }
    }
    if(!Number.isFinite(dist[finish]))return null;
    const path=[],legs=[];
    for(let v=finish;v!==start;v=prev[v].v)path.push(prev[v].e);
    for(const e of path.reverse()){
      const last=legs.at(-1);
      // A loop may jump between two different stations at one coordinate.
      if(last&&last.o===e.o&&last.end===e.from&&(e.end-e.from)*(last.end-last.from)>0){
        last.end=e.end;last.length+=e.length;
      }else legs.push({o:e.o,from:e.from,end:e.end,length:e.length});
    }
    let cumulative=0;
    for(const leg of legs){
      const {o,from,end}=leg,ix=W.index(o),lo=Math.min(from,end),hi=Math.max(from,end);
      const clip=W.slice(o,lo,hi);
      leg.d=from<end?clip.d:backward(clip.d);
      leg.m0=ix.offsetAt(from);leg.m1=ix.offsetAt(end);
      leg.p=ix.at(leg.m0).pt;leg.q=ix.at(leg.m1).pt;
      leg.cumulative=cumulative+=leg.length;
      const samples=A.track(o).samples;
      const box=leg.box=[Infinity,Infinity,-Infinity,-Infinity];
      const add=([x,y])=>{box[0]=Math.min(box[0],x);box[1]=Math.min(box[1],y);box[2]=Math.max(box[2],x);box[3]=Math.max(box[3],y);};
      add(leg.p);add(leg.q);
      for(let k=clip.start.k;k<clip.end.k;k++)add(samples[k]);
    }
    return {legs,length:dist[finish]};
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
    csvFile("itinerary.csv","分段,类型,编号,线路名,分段_km,累计_km,起点_x,起点_y,终点_x,终点_y,起点名称,终点名称,起点偏移_km,终点偏移_km",
      query.result.legs.map((t,i)=>[i+1,A.kinds[t.o.kind][0],text(t.o.ref),text(t.o.name),km(t.length),km(t.cumulative),
        ...xy(t.p),...xy(t.q),text(a.name),text(b.name),km(a.hit.d),km(b.hit.d)]));
  }
  return {candidates,shortest,diagnosis,csv};
})();

