// Existing road components act as optional vertices. A projected contact
// is just a station until its connector is accepted by the user.
const roadGrowth=(()=>{
  const A=routeArt,S=routeSegments,W=routeWorks,Q=routePath,P=routePlanner;
  function forest(){
    const parent=new Map();
    function root(x){
      let r=x;while(parent.has(r))r=parent.get(r);
      if(x!==r)parent.set(x,r);
      return r;
    }
    function join(x,y){
      x=root(x);y=root(y);if(x===y)return false;
      parent.set(y,x);return true;
    }
    return {root,join};
  }
  const open=(o,pos)=>!o.works.some(r=>r.from+1e-7<pos&&pos<r.to-1e-7);
  function prepare(s){
    const {pins,field,wet}=s,roads=s.roads=s.reuse?s.items.filter(o=>o.on&&o.kind==="road"):[];
    const groups=forest(),seen=new Map();
    s.fixed=[];s.distances=new Map();
    if(s.ring)return [roadOptions.ring(s)];
    for(const o of roads)o.points.forEach((pt,pos)=>{
      if(!open(o,pos))return;
      const key=pt.join();
      if(seen.has(key))groups.join(o.id,seen.get(key));else seen.set(key,o.id);
    });
    const tasks=[],g=forest();
    pins.forEach((pin,i)=>{
      const {xy,name}=pin;
      if(!roads.length)return;
      const hits=roadOptions.gates(s,pin,roads);
      const required=s.multi&&pin.gate!=null;
      for(const hit of required?[hits[pin.gate]].filter(Boolean):hits.slice(0,s.multi?3:1)){
        const j="r"+groups.root(hit.id);
        const edge={i,j,hit,path:[xy,hit.pt],name:name+" — "+hit.title,required};
        if(A.same(xy,hit.pt)){s.fixed.push(edge);g.join(i,j);}
        else tasks.push(edge);
      }
    });
    for(let i=0;i<pins.length;i++)for(let j=i+1;j<pins.length;j++){
      if(!s.backup&&g.root(i)===g.root(j))continue;
      tasks.push({i,j,path:[pins[i].xy,pins[j].xy],name:pins[i].name+" — "+pins[j].name});
    }
    return tasks;
  }
  // Launch one worker per planning session, copying the raster only once.
  function batch({data}){
    const {paths,loopRadius,...terrain}=data;
    for(let index=0;index<paths.length;index++){
      const path=paths[index],dx=path[0][0]-path[1][0],dy=path[0][1]-path[1][1];
      const radius=Math.max(20,Math.min(96,Math.ceil(.38*Math.hypot(dx,dy))));
      try{
        const args=loopRadius?{...terrain,radius:Math.max(3,loopRadius*.24),
          legs:path.slice(1).map((p,i)=>({path:[path[i],p]}))}:{...terrain,radius,legs:[{path}]};
        let r=searchTerrainRoutes(args);
        if(!loopRadius&&r.error==="blocked"&&radius<84)r=searchTerrainRoutes({...args,radius:96});
        postMessage({index,...r});
      }catch(err){postMessage({index,error:err.message==="budget"?"budget":"failed"});}
    }
  }
  function worker(s,tasks,done,fail){
    const source=routeLandCell.toString()+"\n"+searchTerrainRoutes.toString()+"\nself.onmessage="+batch.toString()+";";
    const url=URL.createObjectURL(new Blob([source],{type:"text/javascript"}));
    let job;
    try{
      job=new Worker(url);job.onmessage=e=>done(e.data);job.onerror=fail;
      job.postMessage({...s.field,step:s.step,wet:s.wet,kind:"road",grade:"road",growth:true,loopRadius:s.ring?s.radius:0,paths:tasks.map(t=>t.path)});
      return job;
    }catch(e){job?.terminate();throw e;}finally{URL.revokeObjectURL(url);}
  }
  function fit(s,edge,results){
    const {path,name}=edge,o={...A.fresh("road",1),name:name.slice(0,52),points:path};
    const options=[];
    for(const r of results){
      let {line}=P.fit(o,edge.legs||[{a:0,b:1,path}],r,A.nodes,s.field,s.wet);
      if(edge.ring&&line){
        line=roadOptions.smoothLoop(line);
        if(!roadOptions.validLoop(edge,line)||!s.wet&&!P.safe(line,s.field))continue;
      }
      if(!line||options.some(t=>A.track(t.line).d===A.track(line).d))continue;
      const stats=P.summary(line,s.field,s.step,s.rivers);
      if(!stats)continue;
      // Heuristic in equivalent kilometres. Relief, river crossings and
      // open water all cost extra. No length is charged for existing roads.
      const rise=(stats.up+stats.down)*.5;
      const cost=stats.km+.016*rise+stats.km*Math.min(.8,(stats.max||0)*.04)+
        stats.rivers*s.step*.8+stats.wet*14;
      options.push({line,stats,key:r.key,cost});
    }
    if(!options.length)return;
    options.sort((a,b)=>a.cost-b.cost);
    return {...edge,options,choice:0,on:true,grade:"road",cost:options[0].cost};
  }
  function select(s,edges){
    if(s.ring)return edges;
    const g=forest(),degree=new Map(),chosen=[];
    function add(e){
      if(!g.join(e.i,e.j))return false;
      if(e.hit)degree.set(e.j,(degree.get(e.j)||0)+1);
      return true;
    }
    s.fixed.forEach(add);
    for(const e of edges.sort((a,b)=>Number(!!b.required)-Number(!!a.required)||a.cost-b.cost))if(add(e))chosen.push(e);
    // A single spur to an otherwise unused road cannot link two towns.
    const main=chosen.filter(e=>e.required||!e.hit||degree.get(e.j)>1);
    return s.backup?roadOptions.backups(s,main,edges):main;
  }
  const active=e=>e.options[e.choice];
  // Merge overlapping directions before reporting the length reused.
  function report(s){
    const g=forest(),hubs=new Map(),ranges=new Map(),bounds=[],enabled=s.edges.filter(e=>e.on);
    for(const e of [...s.fixed,...enabled]){
      g.join(e.i,e.j);
      if(!e.hit)continue;
      const first=hubs.get(e.j);
      if(!first){hubs.set(e.j,e.hit);continue;}
      const r=Q.shortest(s.roads,"road",first,e.hit);
      for(const {o,from,end,box} of r?.legs||[]){
        bounds.push(box.slice(0,2),box.slice(2));
        if(!ranges.has(o))ranges.set(o,[]);
        ranges.get(o).push([Math.min(from,end),Math.max(from,end)]);
      }
    }
    let reused=0;const segments=[];
    for(const [o,list] of ranges){
      const merged=[],ix=W.index(o);
      for(const r of list.sort((a,b)=>a[0]-b[0])){
        const last=merged.at(-1);
        if(last&&r[0]<=last[1])last[1]=Math.max(r[1],last[1]);
        else merged.push(r);
      }
      for(const [a,b] of merged){
        segments.push(W.slice(o,a,b).d);
        reused+=ix.offsetAt(b)-ix.offsetAt(a);
      }
    }
    const groups=new Set(s.pins.map((_,i)=>g.root(i))).size;
    return {reused:reused*s.step,segments,bounds,groups,count:enabled.length,
      km:enabled.reduce((n,e)=>n+active(e).stats.km,0),
      wet:enabled.some(e=>active(e).stats.wet>0||!P.safe(active(e).line,s.field))};
  }
  function commit(s){
    const edges=s.edges.filter(e=>e.on);
    if(!edges.length||s.items.length+edges.length>A.max)return;
    const contacts=new Map(),used=new Set(),ids=new Set(s.items.map(o=>o.id));
    for(const e of edges){used.add(e.i);used.add(e.j);}
    for(const e of [...edges,...s.fixed.filter(e=>used.has(e.i)),...edges.flatMap(e=>(e.contacts||[]).map(hit=>({hit})))]){
      const hit=e.hit;if(!hit||Number.isInteger(hit.pos))continue;
      if(!contacts.has(hit.id))contacts.set(hit.id,new Map());
      contacts.get(hit.id).set(hit.pt.join(),hit);
    }
    const items=[];
    for(let line of s.items){
      const cuts=contacts.get(line.id);
      if(cuts){
        if(line.points.length+cuts.size>A.nodes)return;
        // Cut from the end. In a multiply cut span the next position is
        // relative to the remaining left part of the original arc.
        let prev=Infinity;
        for(const {pos,pt} of [...cuts.values()].sort((a,b)=>b.pos-a.pos)){
          const i=Math.floor(pos),ratio=(pos-i)/(Math.min(i+1,prev)-i);
          line=S.junction(line,i+ratio,pt);
          if(!line||!S.valid(line))return;
          prev=pos;
        }
      }
      items.push(line);
    }
    let id=1;
    for(const e of edges){
      while(ids.has(id))id++;
      const {grade}=e,[,color,width]=routeStyle.grades.road[grade];
      items.push({...active(e).line,id:id++,grade,color,width});
    }
    if(items.reduce((n,o)=>n+o.points.length,0)>A.total)return;
    return items;
  }
  return {prepare,worker,fit,select,active,report,commit};
})();

