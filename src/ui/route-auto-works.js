// Diagrammatic structures on the surveyed curve, in map units until the final
// conversion to node-relative positions. No changes to the underlying alignment.
const routeAutoWorks=(()=>{
  const A=routeArt,W=routeWorks;
  const key=p=>p[0]+","+p[1];
  const unit=field=>Math.max(.6,Math.max(field.W,field.H)/1440);
  function anchors(lines,pins=[]){
    const seen=new Set(),fixed=new Set(pins.map(key));
    for(const o of lines){
      if(o.kind==="sea")continue;
      for(const i of o.stationNodes||[])if(o.points[i])fixed.add(key(o.points[i]));
      for(const p of o.points){
        const k=key(p);
        if(seen.has(k))fixed.add(k);
        seen.add(k);
      }
    }
    return fixed;
  }
  // Each candidate must have two banks. The angle accounts for the longer
  // crossing on an oblique channel. Reject grazing and tracing a stream.
  function bridges(d,u){
    const spans=[],step=d.step;
    let review=0;
    for(const {a,b} of d.water){
      if(a<=0||b>=d.total||b-a>32||(b-a)/step>42*u){review++;continue;}
      if(b-a<.42*step){review++;continue;}
      spans.push({a:a/step-.85*u,b:b/step+.85*u,water:true});
    }
    for(const r of d.rivers){
      if(r.sine<.22)continue;
      const half=Math.max(1.55*u,r.radius/Math.max(.32,r.sine)+.85*u);
      if(half>10*u)continue;
      const m=r.m/step;
      if(d.water.some(t=>t.b>(m-half)*step&&t.a<(m+half)*step))continue;
      spans.push({a:m-half,b:m+half,water:false});
    }
    // Nearby branches share a deck, but never chain across an entire delta.
    const list=[];
    for(const s of spans.sort((p,q)=>p.a-q.a)){
      const prev=list.at(-1);
      if(prev&&s.a<=prev.b+1.25*u&&Math.max(s.b,prev.b)-prev.a<=Math.max(15*u,s.b-s.a+2*u)){
        prev.b=Math.max(prev.b,s.b);prev.water||=s.water;
      }else list.push({...s,kind:"bridge"});
    }
    return {list,review};
  }
  // Look for a short, reasonably straight pass with sustained relief above
  // the line between two portals. A high plateau or a one-sided slope fails.
  function tunnels(d,u,grade){
    const rail=grade==="rail"||grade==="fast",fast=grade==="fast",express=grade==="express";
    const drop=fast?125:rail?155:express?185:230;
    const slope=fast?0.75:rail?1:express?1.45:1.9;
    const reach=Math.ceil(Math.min(20*u*d.step,rail?20:16)/d.ds);
    const list=[],p=d.pts;
    for(const peak of d.peaks){
      if(peak.relief<drop)continue;
      const i=Math.round(peak.m/d.ds);
      function portal(dir){
        for(let j=1;j<=reach;j++){
          const q=p[i+dir*j];
          if(!q||q.z===null||q.z>peak.z+1)return;
          if(peak.z-q.z>=drop&&j*d.ds>=1.65*u*d.step)return i+dir*j;
        }
      }
      const l=portal(-1),r=portal(1);
      if(l==null||r==null||l===0||r===p.length-1)continue;
      const a=p[l],b=p[r],length=b.m-a.m;
      if(Math.hypot(b.x-a.x,b.y-a.y)*d.step<length*.89)continue;
      if(Math.abs(a.z-b.z)>length*10*(rail?2:4))continue;
      if(Math.min((peak.z-a.z)/(peak.m-a.m),(peak.z-b.z)/(b.m-peak.m))<slope*10)continue;
      let inside=0;
      for(let j=l+1;j<r;j++){
        const cover=p[j].z-(a.z+(b.z-a.z)*(j-l)/(r-l));
        if(cover<0){inside=0;break;}
        if(cover>=drop*.33)inside++;
      }
      if(inside<(r-l-1)*.54||d.rivers.some(t=>t.m>=a.m&&t.m<=b.m))continue;
      list.push({kind:"tunnel",a:a.m/d.step,b:b.m/d.step,score:peak.relief});
    }
    return list.sort((a,b)=>b.score-a.score);
  }
  // Compare an alignment with an equal length of plain road or rail.
  // The baseline already includes the open line, so only add premiums.
  // Only the net climb between portals counts towards the ascent charge.
  function estimate(d,field,grade){
    const rail=grade==="rail"||grade==="fast",u=unit(field);
    const {list}=bridges(d,u);
    const bridgesKm=list.reduce((sum,r)=>sum+Math.max(0,Math.min(d.total,r.b*d.step)-Math.max(0,r.a*d.step)),0);
    const shortWater=list.filter(r=>r.water).reduce((s,r)=>s+(r.b-r.a)*d.step,0);
    const tubes=[];
    let tunnelKm=0,saved=0;
    for(const r of tunnels(d,u,grade)){
      if(list.some(q=>q.b>r.a&&q.a<r.b)||tubes.some(q=>q.b>r.a&&q.a<r.b))continue;
      tubes.push(r);tunnelKm+=(r.b-r.a)*d.step;
      const i=Math.round(r.a*d.step/d.ds),j=Math.round(r.b*d.step/d.ds);
      let climb=0;
      for(let k=i+1;k<=j;k++)climb+=Math.abs(d.pts[k].z-d.pts[k-1].z);
      saved+=Math.max(0,climb-Math.abs(d.pts[i].z-d.pts[j].z));
    }
    const rise=Math.max(0,d.up+d.down-saved)*.5;
    const waterPenalty=Math.max(0,d.wet-shortWater)*(rail?20:14);
    const structure=bridgesKm*(rail?1.25:1.55)+tunnelKm*(rail?1.9:2.65)+
      (list.length*.35+tubes.length*.85)*d.step+waterPenalty;
    const cost=d.total+(rail ? .031 : .016)*rise+
      d.total*Math.min(rail?1.35:.8,(d.max||0)*(rail ? .083 : .04))+structure;
    return {bridgesKm,tunnelKm,structure,cost};
  }
  function detect(o,ctx,grade){
    const profile=routeSurvey.measure(A.track(o),ctx.field,ctx.step,ctx.rivers);
    if(!profile)return {list:[],review:0};
    const u=unit(ctx.field),result=bridges(profile,u);
    result.list.push(...tunnels(profile,u,grade));
    return result;
  }
  // Apply the same exclusions to the preview and to saved works. A manual
  // interval, even a partial one, always takes precedence over a suggestion.
  function plan(o,ctx,fixed,mode="both",grade=o.grade||o.kind,contacts=[]){
    const out={line:o,bridge:0,tunnel:0,review:0,limit:false};
    if(o.kind==="sea"||mode==="off"||o.points.length<2)return out;
    const cache=ctx.workCache??=new WeakMap();
    let found=cache.get(o);
    if(!found||found.grade!==grade){
      found={grade,...detect(o,ctx,grade)};
      cache.set(o,found);
    }
    out.review=mode==="tunnel"?0:found.review;
    const ix=W.index(o),len=ix.offset.at(-1),u=unit(ctx.field);
    const protectedAt=contacts.map(pos=>ix.offsetAt(pos));
    o.points.forEach((p,i)=>{if(fixed.has(key(p)))protectedAt.push(ix.offset[i]);});
    const occupied=o.works.map(r=>[ix.offsetAt(r.from),ix.offsetAt(r.to)]);
    const add=[];
    for(const s of found.list){
      const {kind,a,b}=s;
      if(mode!=="both"&&mode!==kind)continue;
      if(a<=0||b>=len||protectedAt.some(t=>t>=a-.5*u&&t<=b+.5*u)||
        occupied.some(([l,r])=>a<=r+.85*u&&b>=l-.85*u)){
        if(s.water&&!occupied.some(([l,r])=>l<=a+.85*u&&r>=b-.85*u))out.review++;
        continue;
      }
      if(occupied.length>=W.limit){out.limit=true;break;}
      const from=ix.position(a),to=ix.position(b);
      if(!Number.isFinite(from)||!Number.isFinite(to)||to-from<1e-6)continue;
      occupied.push([a,b]);add.push({kind,from,to,auto:true});out[kind]++;
    }
    if(add.length)out.line={...o,works:W.read([...o.works,...add],o)};
    return out;
  }
  // Older projects do not identify their automatic marks. Treat those as
  // manual, including any partial interval created with the paint tool.
  function renew(o,ctx,fixed,mode="both"){
    if(o.kind==="sea"||mode==="off")return plan(o,ctx,fixed,mode);
    const works=o.works.filter(r=>!r.auto||mode!=="both"&&mode!==r.kind);
    const row=plan({...o,works},ctx,fixed,mode);
    const key=r=>[r.kind,r.from,r.to].join("/");
    const before=new Set(o.works.map(key)),after=new Set(row.line.works.map(key));
    row.removed=o.works.filter(r=>!after.has(key(r))).length;
    for(const k of ["bridge","tunnel"])row[k]=row.line.works.filter(r=>r.kind===k&&!before.has(key(r))).length;
    if(!row.removed&&!row.bridge&&!row.tunnel)row.line=o;
    return row;
  }
  const totals=()=>({bridge:0,tunnel:0,review:0,removed:0,limit:false,changed:0});
  function accumulate(total,row){
    for(const k of ["bridge","tunnel","review"])total[k]+=row[k];
    total.limit||=row.limit;
    total.removed+=row.removed||0;
    if(row.bridge+row.tunnel||row.removed)total.changed++;
  }
  function describe(row){
    return "桥梁 "+row.bridge+" 段 · 隧道 "+row.tunnel+" 段";
  }
  function warning(row){
    return [row.review?"需核对的跨水段 "+row.review:"",row.limit?"部分线路已达桥隧标记上限。":""].filter(Boolean).join(" · ");
  }
  return {anchors,plan,renew,estimate,totals,accumulate,describe,warning};
})();
