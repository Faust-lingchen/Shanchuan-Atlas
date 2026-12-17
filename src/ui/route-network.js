// Runs in an offline worker. Samples and stations come from the same
// flattened Béziers used for the map, structure intervals and profiles.
function inspectNetwork({lines,radius,tile,audit}){
  const table=new Map(lines.map(o=>[o.id,o])),parents=new Map(lines.map(o=>[o.id,o.id]));
  const rows={gap:[],cross:[],end:[],shared:[],structure:[],mixed:[],group:[],repeat:[],water:[],isolated:[],dense:[]};
  const overlaps=new Map();
  const key=p=>p.join(","),ends=[],seen=new Set(),touched=new Set(),near=new Map();
  const nodes=new Map(),bins=new Map();
  const root=i=>{while(i!==parents.get(i)){parents.set(i,parents.get(parents.get(i)));i=parents.get(i);}return i;};
  const tag=a=>a.id+"/"+a.pos;
  const point=(x,y)=>[+x.toFixed(3),+y.toFixed(3)];
  const onWork=a=>table.get(a.id).works.find(r=>a.pos>=r.from-1e-7&&a.pos<=r.to+1e-7)?.kind;
  // Bridge decks and tunnels may have been split into two routes. A
  // deliberate shared node at the boundary is still a valid connection.
  const interior=a=>table.get(a.id).works.some(r=>a.pos>r.from+1e-7&&a.pos<r.to-1e-7);
  const free=a=>a.pos===0||a.pos===table.get(a.id).points.length-1;
  let budget=5000000,entries=0;
  const spend=()=>{if(--budget<0)throw Error("density");};
  // Explicit coincidences define the network. Separate road and rail
  // components, and never infer a junction on a marked structure.
  for(const o of lines)o.points.forEach((pt,pos)=>{
    const k=key(pt),ref={id:o.id,pos,pt};
    if(!nodes.has(k))nodes.set(k,[]);
    nodes.get(k).push(ref);
    if(free(ref))ends.push(ref);
  });
  for(const refs of nodes.values()){
    if(refs.length<2)continue;
    for(const kind of ["road","rail"]){
      const local=refs.filter(a=>table.get(a.id).kind===kind&&!interior(a));
      if(local.length<2)continue;
      const first=local[0];
      for(const a of local){
        parents.set(root(a.id),root(first.id));
        touched.add(tag(a));
      }
      const ids=[...new Set(local.map(a=>a.id))];
      if(ids.length>1)rows.shared.push({a:first,b:local.find(a=>a.id!==first.id),ids,pt:first.pt});
    }
  }
  const groups=new Map();
  for(const o of lines){
    const id=root(o.id);
    if(!groups.has(id))groups.set(id,{ids:[],kind:o.kind});
    groups.get(id).ids.push(o.id);
  }
  rows.group=[...groups.values()].sort((a,b)=>b.ids.length-a.ids.length);
  // A grid bounds the comparisons. Insert each line only after querying
  // the previous lines, so adjacent chords on a single curve never pair.
  function box(p,q,pad,visit){
    const l=Math.floor((Math.min(p[0],q[0])-pad)/tile),r=Math.floor((Math.max(p[0],q[0])+pad)/tile);
    const t=Math.floor((Math.min(p[1],q[1])-pad)/tile),b=Math.floor((Math.max(p[1],q[1])+pad)/tile);
    for(let y=t;y<=b;y++)for(let x=l;x<=r;x++){spend();visit(y*65536+x);}
  }
  const ref=(edge,t,pt)=>{
    const pos=edge.p[2]+(edge.q[2]-edge.p[2])*t,j=Math.round(pos);
    const node=table.get(edge.id).points[j];
    if(node&&key(node)===key(pt))return {id:edge.id,pos:j,pt:node};
    return {id:edge.id,pos,pt};
  };
  function intersect(e,f){
    const [x,y]=e.p,[X,Y]=f.p,ux=e.q[0]-x,uy=e.q[1]-y,vx=f.q[0]-X,vy=f.q[1]-Y;
    const dx=X-x,dy=Y-y,det=ux*vy-uy*vx;
    let t,u;
    if(Math.abs(det)<1e-10){
      if(Math.abs(dx*uy-dy*ux)>1e-8)return;
      const a=ux*ux+uy*uy,b=vx*vx+vy*vy;
      if(!a||!b)return;
      const s=(dx*ux+dy*uy)/a,h=s+(vx*ux+vy*uy)/a;
      const start=Math.max(0,Math.min(s,h)),end=Math.min(1,Math.max(s,h));
      if(audit&&end-start>1e-8&&table.get(e.id).kind===table.get(f.id).kind){
        const pair=e.id+"/"+f.id;
        if(!overlaps.has(pair)){
          const m=(start+end)/2,pt=point(x+m*ux,y+m*uy);
          overlaps.set(pair,{a:ref(e,m,pt),b:ref(f,((ux*m-dx)*vx+(uy*m-dy)*vy)/b,pt),pt,d:0});
        }
        overlaps.get(pair).d+=(end-start)*Math.sqrt(a);
      }
      if(Math.abs(start-end)>1e-8)return; // no unique point on an overlap
      t=start;u=((ux*t-dx)*vx+(uy*t-dy)*vy)/b;
    }else{
      t=(dx*vy-dy*vx)/det;u=(dx*uy-dy*ux)/det;
    }
    if(Math.min(t,u)<-1e-8||Math.max(t,u)>1+1e-8)return;
    const pt=point(x+t*ux,y+t*uy),k=e.id+"/"+f.id+"/"+key(pt);
    if(seen.has(k))return;
    seen.add(k);if(seen.size>30000)throw Error("density");
    const a=ref(e,Math.max(0,Math.min(t,1)),pt),b=ref(f,Math.max(0,Math.min(u,1)),pt);
    const work=onWork(a)||onWork(b),mixed=table.get(a.id).kind!==table.get(b.id).kind;
    if(!mixed&&Number.isInteger(a.pos)&&Number.isInteger(b.pos)&&!interior(a)&&!interior(b))return;
    const type=work?"structure":mixed?"mixed":"cross";
    rows[type].push({a,b,pt,work});
    if(type!=="mixed"){touched.add(tag(a));touched.add(tag(b));}
  }
  for(const o of lines){
    const list=[],s=o.samples;
    for(let k=1;k<s.length;k++){
      const edge={id:o.id,p:s[k-1],q:s[k]};
      list.push(edge);
      box(edge.p,edge.q,0,idx=>{
        const group=bins.get(idx);if(!group)return;
        for(const f of group){
          spend();if(f.last===edge)continue;
          f.last=edge;
          if(Math.max(edge.p[0],edge.q[0])<Math.min(f.p[0],f.q[0])||
             Math.min(edge.p[0],edge.q[0])>Math.max(f.p[0],f.q[0])||
             Math.max(edge.p[1],edge.q[1])<Math.min(f.p[1],f.q[1])||
             Math.min(edge.p[1],edge.q[1])>Math.max(f.p[1],f.q[1]))continue;
          intersect(edge,f);
        }
      });
    }
    for(const e of list)box(e.p,e.q,0,idx=>{
      if(++entries>1400000)throw Error("density");
      if(!bins.has(idx))bins.set(idx,[]);
      bins.get(idx).push(e);
    });
  }
  // One nearest suggestion per free endpoint. A reciprocal pair is a
  // single repair. Never change a hidden line or connect unlike modes.
  for(const a of ends){
    if(touched.has(tag(a))||onWork(a))continue;
    const [x,y]=a.pt;
    let best=null;
    box(a.pt,a.pt,radius,idx=>{
      for(const e of bins.get(idx)||[]){
        spend();
        if(e.last===a||e.id===a.id||table.get(e.id).kind!==table.get(a.id).kind)continue;
        e.last=a;
        const dx=e.q[0]-e.p[0],dy=e.q[1]-e.p[1];
        const t=Math.max(0,Math.min(1,((x-e.p[0])*dx+(y-e.p[1])*dy)/(dx*dx+dy*dy||1)));
        const pt=point(e.p[0]+t*dx,e.p[1]+t*dy),d=Math.hypot(pt[0]-x,pt[1]-y);
        if(d>radius||best&&d>=best.d)continue;
        const b=ref(e,t,pt);
        best={a,b,pt,d,work:onWork(b)};
      }
    });
    // Zero-length contacts have been handled above. An overlapping
    // stretch has no unique crossing, so never create a junction there.
    if(best&&best.d>0&&!best.work)near.set(tag(a),best);
  }
  const paired=new Set();
  for(const [k,row] of near){
    const other=tag(row.b);
    if(paired.has(k))continue;
    if(near.has(other)&&tag(near.get(other).b)===k)paired.add(other);
    rows.gap.push(row);
  }
  rows.gap.sort((a,b)=>a.d-b.d);
  for(const a of ends){
    if(!touched.has(tag(a))&&!near.has(tag(a)))rows.end.push({a,pt:a.pt,work:onWork(a)});
  }
  if(audit){
    // Keep findings separate from suggested repairs. Reversed or resampled
    // copies share a length, whereas touching at just one point does not.
    for(const r of overlaps.values()){
      const shorter=Math.min(table.get(r.a.id).length,table.get(r.b.id).length);
      if(r.d>=.65*shorter&&r.d>.01)rows.repeat.push(r);
    }
    const {land,W,H}=audit,sites=new Set(audit.sites||[]);
    const stops=new Map();
    for(const o of lines){
      if(o.kind==="rail"){
        const explicit=new Set(o.stations),last=o.points.length-1,closed=key(o.points[0])===key(o.points[last]);
        const id=root(o.id);
        if(!stops.has(id))stops.set(id,new Map());
        o.points.forEach((pt,pos)=>{
          const k=key(pt),a={id:o.id,pt,pos};
          if(!explicit.has(pos)&&!sites.has(k)&&(closed||pos!==0&&pos!==last))return;
          if(interior(a)){rows.isolated.push({a,pt,work:onWork(a)});return;}
          stops.get(id).set(k,{a,pt});
        });
      }
      if(!land)continue;
      let active=null,span=0;
      for(let j=1;j<o.samples.length;j++){
        const a=o.samples[j-1],b=o.samples[j],dx=b[0]-a[0],dy=b[1]-a[1];
        const d=Math.hypot(dx,dy),n=Math.max(1,Math.ceil(2*d));
        for(let i=0;i<n;i++){
          spend();
          const f=(i+.5)/n,x=a[0]+dx*f,y=a[1]+dy*f,pos=a[2]+(b[2]-a[2])*f;
          while(span<o.works.length&&o.works[span].to<=pos)span++;
          const dry=land[Math.min(H-1,Math.max(0,Math.floor(y)))*W+Math.min(W-1,Math.max(0,Math.floor(x)))];
          if(dry||o.works[span]?.from<=pos){active=null;continue;}
          if(!active){
            const pt=point(x,y);
            rows.water.push(active={a:{id:o.id,pos,pt},pt,d:0});
            if(rows.water.length>30000)throw Error("density");
          }
          active.d+=d/n;
        }
      }
    }
    for(const set of stops.values())if(set.size===1)rows.isolated.push(set.values().next().value);
    // Four distinct junctions within six raster cells. A single hub with
    // several incident lines is one location, never a whole cluster.
    const grid=new Map(),used=new Set(),radius=6;
    for(const r of [...rows.shared,...rows.cross]){
      const kind=table.get(r.a.id).kind,[x,y]=r.pt,c=Math.floor(x/radius),v=Math.floor(y/radius);
      const k=kind+"/"+c+"/"+v;
      if(!grid.has(k))grid.set(k,new Map());
      grid.get(k).set(key(r.pt),r);
    }
    for(const [cell,bin] of grid)for(const r of bin.values()){
      if(used.has(r))continue;
      const [kind,c,v]=cell.split("/"),near=[];
      for(let x=+c-1;x<=+c+1;x++)for(let y=+v-1;y<=+v+1;y++){
        for(const t of grid.get(kind+"/"+x+"/"+y)?.values()||[]){
          spend();
          if(!used.has(t)&&Math.hypot(r.pt[0]-t.pt[0],r.pt[1]-t.pt[1])<=radius)near.push(t);
        }
      }
      if(near.length<4)continue;
      near.forEach(t=>used.add(t));
      rows.dense.push({...r,ids:[...new Set(near.flatMap(t=>t.ids||[t.a.id,t.b.id]))],count:near.length});
    }
  }
  return rows;
}

const routeNetwork=(()=>{
  const A=routeArt,W=routeWorks,S=routeSegments;
  function prepare(items,radius){
    let total=0;
    const lines=items.filter(o=>o.on&&o.kind!=="sea").map(o=>{
      const {id,kind,points,works}=o,idx=W.index(o),line=A.track(o);
      if((total+=line.samples.length)>750000)throw Error("density");
      const samples=line.samples.map(([x,y,j],k)=>[x,y,j?j-1+(idx.ds[k]-idx.offset[j-1])/(idx.offset[j]-idx.offset[j-1]||1):0]);
      return {id,kind,points,works,samples,length:idx.ds.at(-1),stations:o.stationNodes};
    });
    return {lines,radius,tile:Math.max(8,Math.ceil(Math.max(w,h)/100))};
  }
  function scan(items,radius,done,review=false){
    const payload=prepare(items,radius);
    if(review)payload.audit={W:w,H:h,land:dirtyMap?null:mask,sites:studio.places.items
      .filter(p=>p.on&&(placeRoom.city(p)||(p.kind==="port"||p.symbol==="port"))).map(p=>A.point(p.x,p.y).join())};
    const source=inspectNetwork.toString()+
      '\nself.onmessage=e=>{try{postMessage(inspectNetwork(e.data))}catch(err){postMessage({error:err.message})}};';
    const url=URL.createObjectURL(new Blob([source],{type:"text/javascript"}));
    let job;
    try{
      job=new Worker(url);
      job.onmessage=e=>{job.terminate();done(e.data);};
      job.onerror=()=>{job.terminate();done({error:"failed"});};
      job.postMessage(payload);
    }catch(e){job?.terminate();throw e;}
    finally{URL.revokeObjectURL(url);}
    return job;
  }
  function repair(items,type,row){
    if(!["gap","cross"].includes(type)||!row?.b||row.work)return;
    const {a,b,pt}=row,first=items.find(o=>o.id===a.id),second=items.find(o=>o.id===b.id);
    if(!first?.on||!second?.on||first===second||first.kind!==second.kind||first.kind==="sea")return;
    if([[first,a],[second,b]].some(([o,x])=>o.works.some(r=>x.pos>=r.from-1e-7&&x.pos<=r.to+1e-7)))return;
    const add=(o,at)=>Number.isInteger(at.pos)?o:S.junction(o,at.pos,pt);
    // Extend the short missing piece, keeping the previous endpoint,
    // original handles, badge, stationing and adjacent works intact.
    const left=type==="gap"?S.splice(first,a.pos,null,[a.pt,pt]):add(first,a);
    const right=add(second,b);
    if(!left||!right||!S.valid(left)||!S.valid(right)||left===first&&right===second)return;
    if(left.works.length!==first.works.length||right.works.length!==second.works.length)return;
    const updated=items.map(o=>o===first?left:o===second?right:o);
    if(updated.reduce((n,o)=>n+o.points.length,0)>A.total)return;
    return {items:updated,updated:left,pt};
  }
  return {prepare,scan,repair};
})();

