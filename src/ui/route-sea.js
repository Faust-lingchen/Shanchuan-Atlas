// Use the same cell traversal for worker shortcuts, the final flattened
// Bezier curves and preview edits. A point contact cannot open a strait.
function seaSegment(a,b,field,visit){
  const {W,land}=field;
  let prev=-1;
  return visit(a,b,field,i=>{
    if(!land[i])return false;
    if(prev>=0&&prev%W!==i%W&&Math.floor(prev/W)!==Math.floor(i/W)){
      if(!land[prev-prev%W+i%W]||!land[i-i%W+prev%W])return false;
    }
    prev=i;return true;
  });
}

// For a network, expand from all berths at once. The least expensive meeting
// between each adjacent pair of fronts gives a sparse maritime graph. For an
// explicit itinerary run A* between consecutive calls, in the user's order.
function searchWater({data:{W,H,land,pins,margin,ordered,legs}}){
  const n=land.length,field={W,H,land};
  const depth=new Uint8Array(n);
  if(margin){
    const cap=margin+1;
    for(let i=0;i<n;i++)if(land[i])depth[i]=Math.min(cap,i%W?depth[i-1]+1:cap,i>=W?depth[i-W]+1:cap);
    for(let i=n-1;i>=0;i--)if(land[i])depth[i]=Math.min(depth[i],i%W<W-1?depth[i+1]+1:cap,i+W<n?depth[i+W]+1:cap);
  }
  const penalty=new Float64Array(64);
  for(let i=0;i<penalty.length;i++)penalty[i]=1+(margin?2.4*Math.max(0,1-(i-1)/margin)**2:0);
  const dx=[1,1,0,-1,-1,-1,0,1],dy=[0,1,1,1,0,-1,-1,-1],delta=dx.map((x,i)=>x+dy[i]*W);
  const cost=new Float32Array(n),owner=new Uint8Array(n),back=new Int8Array(n);
  const heap=[],paths=[];
  function push(i,score){
    let j=heap.length;
    while(j>0){
      const p=(j-1)>>1;if(heap[p].score<=score)break;
      heap[j]=heap[p];j=p;
    }
    heap[j]={i,score};
  }
  function pop(){
    const first=heap[0],last=heap.pop();
    if(heap.length){
      let j=0;
      while(2*j+1<heap.length){
        let k=2*j+1;
        if(k+1<heap.length&&heap[k+1].score<heap[k].score)k++;
        if(heap[k].score>=last.score)break;
        heap[j]=heap[k];j=k;
      }
      heap[j]=last;
    }
    return first.i;
  }
  const point=i=>[i%W+.5,Math.floor(i/W)+.5];
  function trace(i){
    const path=[point(i)];
    while(back[i]!==-1){i-=delta[back[i]];path.push(point(i));}
    return path;
  }
  // Subdivide a chord again when it would clip a headland, even if the
  // error is below the desired simplification tolerance.
  function simplify(points,tolerance){
    const todo=[[0,points.length-1]],out=[points[0]];
    while(todo.length){
      const [a,b]=todo.pop(),p=points[a],q=points[b],x=q[0]-p[0],y=q[1]-p[1],len=x*x+y*y;
      let err=tolerance*tolerance,split=0;
      for(let j=a+1;j<b;j++){
        const u=points[j][0]-p[0],v=points[j][1]-p[1],t=Math.min(1,Math.max(0,(u*x+v*y)/(len||1)));
        const d=(u-t*x)**2+(v-t*y)**2;
        if(d>err){err=d;split=j;}
      }
      if(!split&&b>a+1&&!seaSegment(p,q,field,dry))split=(a+b)>>1;
      if(split)todo.push([split,b],[a,split]);else out.push(q);
    }
    return out;
  }
  const tolerance=Math.max(1,Math.min(3,Math.min(W,H)/440));
  // Straighten open-water sections independently of the grid's eight
  // headings. Let the clearance taper near a berth, never across a cape.
  function straighten(path){
    const out=[path[0]],last=path.length-1;
    for(let i=0;i<last;){
      let j=Math.min(last,i+96);
      for(;j>i+1;j--){
        const a=path[i],b=path[j],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
        if(!seaSegment(a,b,field,dry))continue;
        if(!margin||dry(a,b,field,(k,t)=>depth[k]>=Math.min(margin*.85,
          i?margin:t*length*.55,j<last?margin:(1-t)*length*.55)))break;
      }
      out.push(path[j]);i=j;
    }
    return out;
  }
  function emit(i,j,path){
    paths.push({i,j,points:straighten(simplify(path,tolerance))});
  }
  function wave(start,end){
    const pairs=new Map(),target=pins[end],tx=target%W,ty=Math.floor(target/W);
    heap.length=0;owner.fill(0);
    for(let j=0;j<pins.length;j++)if(!ordered||j===start){
      const i=pins[j];cost[i]=0;owner[i]=j+1;back[i]=-1;push(i,0);
    }
    let visited=0;
    while(heap.length){
      const i=pop();
      if(owner[i]&128)continue;
      const a=owner[i]-1,x=i%W,y=Math.floor(i/W);
      owner[i]|=128;
      if(ordered&&i===target){emit(start,end,trace(i).reverse());return;}
      if(!ordered&&++visited%65536===0)postMessage({progress:visited,total:n});
      for(let k=0;k<8;k++){
        const u=x+dx[k],v=y+dy[k],j=i+delta[k];
        if(u<0||u>=W||v<0||v>=H||!land[j])continue;
        if((k&1)&&(!land[i+dx[k]]||!land[i+W*dy[k]]))continue;
        const d=cost[i]+(k&1?Math.SQRT1_2:.5)*(penalty[depth[i]]+penalty[depth[j]]);
        if(owner[j]&128){
          const b=(owner[j]&127)-1;
          if(!ordered&&a!==b){
            const key=Math.min(a,b)*128+Math.max(a,b),sum=d+cost[j];
            if(!pairs.has(key)||pairs.get(key).sum>sum)pairs.set(key,{a,b,i,j,sum});
          }
        }else if(!owner[j]||d<cost[j]){
          owner[j]=a+1;cost[j]=d;back[j]=k;
          const X=Math.abs(u-tx),Y=Math.abs(v-ty);
          push(j,d+(ordered?Math.max(X,Y)+.41421356*Math.min(X,Y):0));
        }
      }
    }
    for(const {a,b,i,j} of pairs.values())emit(a,b,trace(i).reverse().concat(trace(j)));
  }
  if(legs){
    for(const pair of legs){pins=pair;wave(0,1);}
  }else if(ordered){
    for(let j=1;j<pins.length;j++){
      wave(j-1,j);postMessage({progress:j,total:pins.length-1});
    }
  }else wave(0,1);
  postMessage({paths});
}

const routeSea=(()=>{
  const A=routeArt,P=routePlanner,G=roadGrowth,limit=64;
  const index=(f,p)=>Math.floor(p[1])*f.W+Math.floor(p[0]);
  const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  function create(previous){
    const {W,H,land,meters}=previous.field;
    const ocean=settlementModel.ocean(land,W,H);
    const {items,grid}=districts.populationData(),{root}=districtData.graph(items);
    const countries=items.filter(c=>!c.parent);
    $("rbSeaCountry").replaceChildren(new Option("全图 · 允许跨国",0),...countries.map(c=>new Option(c.name,c.id)));
    $("rbSeaSource").value="coast";$("rbSeaPlan").value="tree";$("rbSeaMargin").value="1";$("rbSeaLake").checked=false;
    const s={previous,items:previous.items,step:previous.step,kind:"sea",serial:1,pins:[],fixed:[],ocean,
      field:{W,H,land,meters},water:{W,H,land:ocean},grid,root};
    collect(s);return s;
  }
  // A settlement keeps its original location. Route endpoints are canonical
  // water-cell centers so subsequent links share exactly the same berth.
  function berth(s,p,port=false,reach=null){
    const {W,H,land}=s.water;
    const radius=reach??Math.max(3,Math.min(48,Math.min(W,H)*(port ? .034 : .018)));
    const [x,y]=p;
    let best=radius**2,xy;
    for(let v=Math.max(0,Math.floor(y-radius));v<=Math.min(H-1,y+radius);v++){
      for(let u=Math.max(0,Math.floor(x-radius));u<=Math.min(W-1,x+radius);u++){
        if(!land[v*W+u])continue;
        const d=(u+.5-x)**2+(v+.5-y)**2;
        if(d<best){xy=[u+.5,v+.5];best=d;}
      }
    }
    return xy;
  }
  function collect(s,keep=false){
    const country=+$("rbSeaCountry").value,mode=$("rbSeaSource").value;
    s.water.land=$("rbSeaLake").checked?(s.allWater??=s.field.land.map(v=>v?0:1)):s.ocean;
    const retained=keep?s.pins.filter(o=>s.water.land[index(s.water,o.xy)]):null;
    s.pins=[];s.pool=[];if(!keep)s.serial=1;
    const names=new Set(),candidates=[];
    for(const {p,pt:xy,port,city} of harbors.calls(s.water)){
      const origin=[p.x,p.y],area=s.root[s.grid?.[routeLandCell(origin,s.field)]]||0;
      if(country&&country!==area)continue;
      const pin={xy,origin,name:p.name,place:p,area,priority:(p.dock?6:port?3:0)+(p.kind==="capital"?2:0)+(p.siteRole==="centre"?1:0)};
      s.pool.push(pin);
      if(city)s.pool.push({...pin,origin:[city.x,city.y]});
      if(mode!=="manual"&&(mode!=="ports"||port))candidates.push(pin);
    }
    // When over the cap, keep explicit ports and spread the remaining calls
    // across the coastline rather than taking the first towns in file order.
    if(candidates.length>limit)candidates.sort((a,b)=>b.priority-a.priority);
    const pool=candidates.filter(p=>!names.has(p.xy.join())&&names.add(p.xy.join()));
    s.available=pool.length;
    if(retained){s.pins=retained;return;}
    while(pool.length&&s.pins.length<limit){
      const last=s.pins.at(-1);
      if(last&&s.available>limit){
        for(const p of pool)p.near=Math.min(p.near??Infinity,distance(last.xy,p.xy));
        pool.sort((a,b)=>b.priority-a.priority||b.near-a.near);
      }
      s.pins.push(pool.shift());
    }
  }
  function worker(s,done,fail){
    const {W,H,land}=s.water;
    const source=P.visitCells.toString()+"\n"+seaSegment.toString()+"\nself.onmessage="+searchWater.toString()+";";
    const url=URL.createObjectURL(new Blob([source],{type:"text/javascript"}));
    let job;
    try{
      job=new Worker(url);job.onmessage=e=>done(e.data);job.onerror=fail;
      const margin=Math.min(28,Math.max(3,Math.round(Math.min(W,H)/145))*(s.margin??+$("rbSeaMargin").value));
      const legs=s.legs?.map(pair=>pair.map(pt=>index(s.water,pt)));
      job.postMessage({W,H,land,margin,legs,pins:s.pins.map(p=>index(s.water,p.xy)),ordered:s.plan==="order"});
      return job;
    }catch(e){job?.terminate();throw e;}finally{URL.revokeObjectURL(url);}
  }
  function valid(s,o,stops){
    if(!o||!A.same(o.points[0],stops[0])||!A.same(o.points.at(-1),stops[1])||!routeTrunk.valid(o,stops))return false;
    const pts=A.track(o).samples;
    for(let j=1;j<pts.length;j++)if(!seaSegment(pts[j-1],pts[j],s.water,P.visitCells))return false;
    return true;
  }
  const stats=(s,line)=>({km:A.track(line).length*s.step});
  function fit(s,{i,j,points}){
    if(points.length>A.nodes)return;
    const a=s.pins[i],b=s.pins[j],stops=[a.xy,b.xy],name=(a.name+" — "+b.name).slice(0,52);
    const lake=!s.ocean[index(s.water,a.xy)];
    const grade=lake||A.track({points,smooth:false}).length<.085*Math.min(s.field.W,s.field.H)?"ferry":"sea";
    const base={...A.fresh("sea",1),name,grade,points},options=[];
    // Avoid smoothing the whole chain into a headland. Keep local corners
    // around unsafe spans before falling back to the verified polyline.
    if(points.length>2){
      let line=base;
      for(let pass=0;pass<3;pass++){
        if(valid(s,line,stops)){
          options.push({line,key:"curve",stats:stats(s,line)});break;
        }
        const {samples}=A.track(line),corners=new Set(line.corners);
        for(let k=1;k<samples.length;k++)if(!seaSegment(samples[k-1],samples[k],s.water,P.visitCells)){
          const t=samples[k][2];
          if(t>1)corners.add(t-1);
          if(t<points.length-1)corners.add(t);
        }
        if(corners.size===line.corners.length)break;
        line={...base,corners:[...corners]};
      }
    }
    const plain={...base,smooth:false};
    if(valid(s,plain,stops))options.push({line:plain,key:"straight",stats:stats(s,plain)});
    if(!options.length)return;
    return {i,j,name,stops,grade,lake,international:a.area&&b.area&&a.area!==b.area,
      air:distance(a.xy,b.xy)*s.step,options,on:true,choice:0};
  }
  function existing(s){
    const lines=s.items.filter(o=>o.on&&o.kind==="sea"&&valid(s,o,[o.points[0],o.points.at(-1)]));
    const gates=new Map(),direct=new Set();
    for(const o of lines){
      const a=o.points[0],b=o.points.at(-1);
      gates.set(a.join(),{id:o.id,pos:0});gates.set(b.join(),{id:o.id,pos:o.points.length-1});
      direct.add([a.join(),b.join()].sort().join("/"));
    }
    const ports=[],ids=[];
    s.pins.forEach((p,i)=>{const g=gates.get(p.xy.join());if(g){ports.push(g);ids.push(i);}});
    s.served=new Set(ids);
    const matrix=routePath.matrix(lines,"sea",ports);
    s.old=[];
    for(let a=0;a<ids.length;a++)for(let b=0;b<a;b++)if(Number.isFinite(matrix[a][b])){
      s.old.push({i:ids[a],j:ids[b],km:matrix[a][b]*s.step});
    }
    return direct;
  }
  function select(s,paths){
    const direct=existing(s),g=G.forest(),extra=[],out=[];
    const edges=paths.map(p=>fit(s,p)).filter(Boolean);
    s.attempts=paths.length;s.failed=paths.length-edges.length;
    if(s.plan==="order")s.failed+=s.pins.length-1-paths.length;
    const km=e=>G.active(e).stats.km;
    if(s.plan!=="order")edges.sort((a,b)=>km(a)-km(b));
    for(const {i,j} of s.old)g.join(i,j);
    for(const e of edges){
      if(direct.has(e.stops.map(p=>p.join()).sort().join("/")))continue;
      if(s.plan==="order"||g.join(e.i,e.j))out.push(e);
      else if(s.plan==="mesh")extra.push(e);
    }
    // Add a small number of bypasses only when they materially reduce a detour.
    if(extra.length){
      const n=s.pins.length,dist=s.pins.map((_,i)=>s.pins.map((_,j)=>i===j?0:Infinity));
      for(const {i,j,km:d} of s.old)dist[i][j]=dist[j][i]=d;
      for(const e of out)dist[e.i][e.j]=dist[e.j][e.i]=km(e);
      for(let k=0;k<n;k++)for(let i=0;i<n;i++)for(let j=0;j<n;j++)
        dist[i][j]=Math.min(dist[i][j],dist[i][k]+dist[k][j]);
      const ratio=e=>dist[e.i][e.j]/km(e);
      for(let t=0;t<Math.ceil(n/4)&&extra.length;t++){
        extra.sort((a,b)=>ratio(b)-ratio(a));
        const e=extra.shift();if(ratio(e)<1.65)break;
        out.push(e);
        const {i:a,j:b}=e,d=km(e);
        for(let i=0;i<n;i++)for(let j=0;j<n;j++)
          dist[i][j]=Math.min(dist[i][j],dist[i][a]+d+dist[b][j],dist[i][b]+d+dist[a][j]);
      }
    }
    return out;
  }
  function report(s){
    const g=G.forest(),used=new Set();
    let km=0,count=0;
    for(const {i,j} of s.old){g.join(i,j);used.add(i);used.add(j);}
    const reused=used.size;
    for(const e of s.edges)if(e.on){
      g.join(e.i,e.j);used.add(e.i);used.add(e.j);
      count++;km+=G.active(e).stats.km;
    }
    const groups=new Set(s.pins.map((_,i)=>g.root(i))).size;
    const isolated=s.pins.filter((_,i)=>!used.has(i)).map(p=>p.name);
    return {bounds:[],groups,reused,km,count,isolated};
  }
  return {create,collect,worker,berth,select,report,stats,valid,limit};
})();
