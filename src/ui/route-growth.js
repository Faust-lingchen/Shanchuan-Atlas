// Existing components of the selected mode act as optional vertices. A projected contact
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
    const {pins}=s,kind=s.kind||"road";
    s.reserve=s.cycles=null;
    const roads=s.roads=s.reuse&&!s.regional?s.items.filter(o=>o.on&&o.kind===kind&&routeNation.inside(s,o)):[];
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
      for(const hit of required?[hits[pin.gate]].filter(Boolean):hits.slice(0,s.national?1:s.multi?3:1)){
        const j="r"+groups.root(hit.id);
        const edge={i,j,hit,path:[xy,hit.pt],name:name+" — "+hit.title,required};
        if(A.same(xy,hit.pt)){s.fixed.push(edge);g.join(i,j);}
        else if(!s.retrofit)tasks.push(edge);
      }
    });
    for(let i=0;i<pins.length;i++)for(let j=i+1;j<pins.length;j++){
      if(s.retrofit?g.root(i)!==g.root(j):(s.trunk||!s.backup)&&g.root(i)===g.root(j))continue;
      tasks.push({i,j,path:[pins[i].xy,pins[j].xy],name:pins[i].name+" — "+pins[j].name});
    }
    return routeScale.sparse(s,tasks);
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
      job.postMessage({...s.field,step:s.step,wet:s.wet,kind:s.kind||"road",grade:s.grade||s.kind||"road",growth:true,corridor:s.national&&s.kind==="rail",loopRadius:s.ring?s.radius:0,paths:tasks.map(t=>t.path)});
      return job;
    }catch(e){job?.terminate();throw e;}finally{URL.revokeObjectURL(url);}
  }
  function fit(s,edge,results){
    const kind=s.kind||"road",grade=s.grade||kind;
    const {path,name}=edge,o={...A.fresh(kind,1),grade,name:name.slice(0,52),points:path};
    const options=[];
    for(const r of results){
      let {line}=P.fit(o,edge.legs||[{a:0,b:1,path}],r,A.nodes,s.field,s.wet,s.national&&kind==="rail");
      if(edge.ring&&line){
        line=roadOptions.smoothLoop(line);
        if(!roadOptions.validLoop(edge,line)||!s.wet&&!P.safe(line,s.field))continue;
      }
      if(!line||options.some(t=>A.track(t.line).d===A.track(line).d))continue;
      const stats=P.summary(line,s.field,s.step,s.rivers);
      if(!stats)continue;
      const curve=s.national&&kind==="rail"?routeWeave.curvature(line.points)*s.step*5:0;
      options.push({line,stats,key:r.key,cost:stats.cost+curve});
    }
    if(!options.length)return;
    options.sort((a,b)=>a.cost-b.cost);
    return {...edge,options,choice:0,on:true,grade,cost:options[0].cost};
  }
  function select(s,edges){
    if(s.regional)return railCircuit.plan(s,edges);
    if(s.ring)return edges;
    const g=forest(),degree=new Map(),chosen=[];
    if(s.spine){
      for(const i of s.spine.order)g.join(s.spine.i,i);
      chosen.push(s.spine);
    }
    if(s.retrofit)return routeNation.lines(s,[],edges);
    if(s.national)routeNation.prioritize(s,edges);
    function add(e){
      if(!g.join(e.i,e.j))return false;
      if(e.hit)degree.set(e.j,(degree.get(e.j)||0)+1);
      return true;
    }
    s.fixed.forEach(add);
    for(const e of edges.sort((a,b)=>Number(!!b.required)-Number(!!a.required)||(a.priority??2)-(b.priority??2)||a.cost-b.cost))if(add(e))chosen.push(e);
    // A single spur to an otherwise unused road cannot link two towns.
    const main=chosen.filter(e=>e.required||!e.hit||degree.get(e.j)>1);
    if(s.national)return routeNation.lines(s,main,edges);
    if(s.spine&&!routeTrunk.attach(s,main)){
      return select(s,edges.filter(e=>!e.spur));
    }
    const list=s.backup?roadOptions.backups(s,main,edges.filter(e=>!e.spur)):main;
    return s.spine?routeTrunk.label(s,list):list;
  }
  const active=e=>e.options[e.choice];
  // Rank corridors by their busiest linked settlements, administrative
  // functions, through stops and actual branch connections. Preserve a
  // manual grade even when the user toggles a neighbouring link.
  function grades(s,enabled){
    if(s.kind!=="road"||s.cross||s.ring)return;
    const people=s.pins.map(p=>p.place?.popTarget??s.people?.get(p.place)??0);
    const peak=Math.max(1,...people),degree=new Map();
    const order=e=>e.order||[e.i,e.j];
    for(const e of s.edges)if(e.on&&!e.autoBorder){
      for(const i of new Set(order(e)))degree.set(i,(degree.get(i)||0)+1);
    }
    for(const e of s.edges){
      if(e.autoBorder)continue;
      e.baseGrade??=e.grade;
      e.grade=e.pickedGrade||e.baseGrade;
      if(!enabled||e.pickedGrade)continue;
      const linked=[...new Set(order(e))].filter(i=>s.pins[i]?.place);
      if(!linked.length)continue;
      const values=linked.map(i=>{
        const p=s.pins[i].place;
        const admin=p.kind==="capital"?1:p.siteRole==="centre" ? .6:0;
        const size=.6*Math.sqrt(people[i]/peak)+.4*Math.min(1,Math.sqrt(people[i]/500000));
        return size+.55*admin+((p.kind==="port"||p.symbol==="port") ? .16:0)+.08*Math.min(3,(degree.get(i)||1)-1);
      }).sort((a,b)=>b-a);
      const demand=values[0]+(values[1]||0)+Math.min(.32,.08*Math.max(0,values.length-2));
      const km=active(e).stats.km;
      const major=e.level===0||e.spine;
      if(!e.hit&&values.length>=2&&km>=35&&demand>=1.84&&values[1]>=.55&&(!e.national||major))e.grade="express";
      else if(major||!e.national&&!e.hit&&values.length>=2&&demand>=1.30)e.grade="trunk";
      else if(e.national)e.grade=e.level===1?(demand>=1.65?"road":"regional"):demand>=1.05?"regional":"local";
      else if(people.some(Boolean)||demand>0)e.grade=demand>=.92?"road":demand>=.45?"regional":"local";
    }
  }
  // Merge overlapping directions before reporting the length reused.
  function report(s){
    if(s.kind==="sea")return routeSea.report(s);
    if(s.auto)routeBorder.sync(s);
    const g=forest(),hubs=new Map(),ranges=new Map(),bounds=[],enabled=s.edges.filter(e=>e.on);
    for(const e of [...s.fixed,...enabled]){
      if(e.autoBorder)continue;
      if(e.spine||e.national&&!e.hit)for(const i of e.order)g.join(i,e.i);
      else if(!e.spur||s.spine?.on)g.join(e.i,e.j);
      if(!e.hit)continue;
      const first=hubs.get(e.j);
      if(!first){hubs.set(e.j,e.hit);continue;}
      const r=Q.shortest(s.roads,s.kind||"road",first,e.hit);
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
    const groups=s.regional&&enabled.length?1:new Set(s.pins.map((_,i)=>g.root(i))).size;
    let root=s.spine?.on?s.spine.i:null;
    if(s.national&&groups>1){
      const size=new Map();
      s.pins.forEach((_,i)=>size.set(g.root(i),(size.get(g.root(i))||0)+1));
      root=[...size].sort((a,b)=>b[1]-a[1])[0][0];
    }
    const outside=root==null?[]:s.pins.filter((_,i)=>g.root(i)!==g.root(root)).map(p=>p.name);
    const orphan=enabled.some(e=>e.spur)&&!s.spine?.on;
    return {reused:reused*s.step,segments,bounds,groups,outside,orphan,count:enabled.length,
      km:enabled.reduce((n,e)=>n+active(e).stats.km,0),
      wet:enabled.some(e=>active(e).stats.wet>0||!P.safe(active(e).line,s.field))};
  }
  function commit(s){
    const edges=s.edges.filter(e=>e.on);
    if(s.kind==="sea"&&edges.some(e=>!routeSea.valid(s,active(e).line,e.stops)))return;
    if(!edges.length||s.items.length+edges.length>A.max||!s.spine?.on&&edges.some(e=>e.spur))return;
    for(const e of edges)if(e.autoBorder&&(!routeBorder.attached(e)||!routeBorder.allowed(e.autoBorder,e,active(e).line)))return;
    const contacts=new Map(),used=new Set(),ids=new Set(s.items.map(o=>o.id));
    for(const e of edges)for(const i of e.order||[e.i,e.j])used.add(i);
    // Existing routes use their stable id. Draft routes use the preview
    // object itself, so toggling an earlier row cannot redirect a junction.
    function stageCut(hit,target=hit?.id){
      if(!hit||Number.isInteger(hit.pos))return;
      if(!contacts.has(target))contacts.set(target,new Map());
      contacts.get(target).set(hit.pt.join(),hit);
    }
    for(const e of edges){
      stageCut(e.hit);
      if(!e.spine)for(const hit of e.contacts||[])stageCut(hit,hit.id<0?e.autoBorder?.parent:hit.id);
    }
    for(const e of s.fixed)if(used.has(e.i))stageCut(e.hit);
    const items=[];
    for(let line of s.items){
      const cuts=contacts.get(line.id);
      if(cuts){
        if(line.points.length+cuts.size>A.nodes)return;
        line=routeTrunk.split(line,cuts.values());
        if(!line)return;
      }
      items.push(line);
    }
    let id=1;
    for(const e of edges){
      while(ids.has(id))id++;
      const {grade}=e,kind=s.kind||"road";
      if(!routeStyle.grades[kind]?.[grade]||active(e).line.kind!==kind)return;
      const [,color,width]=routeStyle.grades[kind][grade];
      let line={...(s.structures?.get(e)?.line||active(e).line),id:id++,grade,color,width};
      const cuts=contacts.get(e);
      if(cuts){
        if(line.points.length+cuts.size>A.nodes)return;
        line=routeTrunk.split(line,cuts.values());
        if(!line||!routeNation.inside(s,line))return;
      }
      if(kind==="rail"&&!s.ring){
        const stops=new Set(s.pins.map(p=>p.xy.join()));
        line.points.forEach((q,i)=>{if(stops.has(q.join()))(line.stationNodes??=[]).push(i);});
      }
      if(e.national&&kind==="rail"&&grade==="rail")line.width=[3,2.25,1.6][e.level];
      items.push(line);
    }
    if(items.reduce((n,o)=>n+o.points.length,0)>A.total)return;
    return items;
  }
  return {prepare,worker,fit,select,active,grades,report,commit,forest};
})();

