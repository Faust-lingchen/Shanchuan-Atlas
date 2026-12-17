// Temporary plans never enter the saved route collection. The worker only
// receives terrain, a scale and sampled centrelines; all edits stay here.
const routePlanner=(()=>{
  const A=routeArt,S=routeSegments;
  const labels={original:"原线",trace:"贴线",gentle:"缓坡",short:"短程"};
  const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const key=p=>p.join(",");
  function anchors(o,others,sites){
    const seen=new Set(sites.map(key)),fixed=new Set([0,o.points.length-1,...o.corners,...o.stationNodes||[]]),first=new Map();
    for(const line of others)if(line.id!==o.id)for(const q of line.points)seen.add(key(q));
    o.points.forEach((q,i)=>{
      const k=key(q);
      if(seen.has(k))fixed.add(i);
      if(first.has(k)){fixed.add(first.get(k));fixed.add(i);}else first.set(k,i);
    });
    const locked=new Set();
    for(const r of o.works)for(let i=Math.floor(r.from);i<Math.ceil(r.to);i++){
      locked.add(i);fixed.add(i);fixed.add(i+1);
    }
    return {fixed,locked};
  }
  function sections(o,pins,extra){
    const {samples}=A.track(o),idx=routeWorks.index(o),ends=[0],legs=[];
    for(let k=1;k<samples.length;k++)ends[samples[k][2]]=k;
    // Protect loops and tight switchbacks from shortcuts across adjacent arms.
    function part(a,b){
      const length=idx.offset[b]-idx.offset[a];
      if(b>a+1&&length>5&&distance(o.points[a],o.points[b])<.56*length){
        const m=Math.floor((a+b)/2);part(a,m);part(m,b);return;
      }
      if(length<1.25)return;
      legs.push({a,b,path:samples.slice(ends[a],ends[b]+1).map(p=>[p[0],p[1]])});
    }
    let a=0;
    for(let i=1;i<o.points.length;i++){
      if(!pins.fixed.has(i)&&!extra.has(i))continue;
      if(!pins.locked.has(a))part(a,i);
      a=i;
    }
    return legs;
  }
  function smooth(raw,passes){
    let line=raw;
    for(let j=0;j<passes;j++){
      line=line.map((q,i)=>i===0||i===line.length-1?q:[
        (line[i-1][0]+2*q[0]+line[i+1][0])/4,(line[i-1][1]+2*q[1]+line[i+1][1])/4
      ]);
    }
    return line;
  }
  // Traverse all raster cells crossed by each flattened cubic. This catches
  // narrow water that smoothing can reintroduce after a dry grid search.
  function dry(a,b,{W,H,land},visit=null){
    const axis=(x,n)=>Math.min(n-1,Math.max(0,Math.floor(x)));
    const dx=b[0]-a[0],dy=b[1]-a[1],sx=Math.sign(dx),sy=Math.sign(dy);
    // Only non-zero length in a wet cell counts. An endpoint may touch
    // the water boundary at either end of a segment, in either direction.
    const first=(u,d,n)=>axis(d<0?Math.ceil(u)-1:u,n);
    let x=first(a[0],dx,W),y=first(a[1],dy,H);
    const ux=dx?1/Math.abs(dx):Infinity,uy=dy?1/Math.abs(dy):Infinity;
    let tx=dx?((dx>0?x+1:x)-a[0])/dx:Infinity,ty=dy?((dy>0?y+1:y)-a[1])/dy:Infinity;
    let start=0;
    for(;;){
      if(visit?!visit(y*W+x,start):!land[y*W+x])return false;
      const t=Math.min(tx,ty);if(t>=1-1e-10)break;
      start=t;
      if(tx<=t+1e-10){x+=sx;tx+=ux;}
      if(ty<=t+1e-10){y+=sy;ty+=uy;}
    }
    return true;
  }
  function safe(o,field){
    const {samples}=A.track(o);
    if(!o.works.length){
      for(let k=1;k<samples.length;k++)if(!dry(samples[k-1],samples[k],field))return false;
      return true;
    }
    // A short bridge covers only its arc interval. Another stretch of water
    // on the very same pair of nodes must still fail a dry-land check.
    const ix=routeWorks.index(o),spans=o.works.map(r=>[ix.offsetAt(r.from),ix.offsetAt(r.to)]);
    let j=0;
    for(let k=1;k<samples.length;k++){
      const a=samples[k-1],b=samples[k],lo=ix.ds[k-1],hi=ix.ds[k];
      const at=m=>{
        if(m<=lo)return a;
        if(m>=hi)return b;
        const t=(m-lo)/(hi-lo);
        return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
      };
      while(j<spans.length&&spans[j][1]<=lo)j++;
      let start=lo;
      for(let z=j;z<spans.length&&spans[z][0]<hi;z++){
        const [l,r]=spans[z];
        if(l>start&&!dry(at(start),at(l),field))return false;
        start=Math.max(start,r);
      }
      if(hi>start&&!dry(at(start),b,field))return false;
    }
    return true;
  }
  function fit(o,legs,result,cap,field,wet,corridor=false){
    const fast=o.kind==="rail"||o.grade==="express";
    const strength=result.key==="trace"?3:fast?9:6;
    let over=false;
    const trials=[[strength,fast?1.15:1.55],[2,2.8],[0,6],[0,13]];
    if(corridor)trials.unshift([20,.66]);
    for(const [passes,k] of trials){
      const plans=[];let n=o.points.length;
      for(let i=0;i<legs.length;i++){
        const {a,b}=legs[i],raw=smooth(result.parts[i],passes);
        const stroke={raw,start:o.points[a],end:o.points[b],k};
        const pts=raw.length<3?[stroke.start,stroke.end]:routeBrush.fit(stroke,"fine",o.smooth,cap);
        if(!pts){over=true;break;}
        const points=pts.length>=2?pts:[stroke.start,stroke.end];
        n+=points.length-1-(b-a);
        plans.push({a,b,points});
      }
      if(plans.length!==legs.length||n>cap){over=true;break;}
      const line=S.reroute(o,plans);
      if(!S.valid(line))continue;
      if(!wet&&!safe(line,field))continue;
      if(field.domain&&!safe(line,{...field,land:field.domain}))continue;
      return {line};
    }
    return {error:over?"capacity":"shore"};
  }
  function summary(o,field,step,rivers){
    const m=routeSurvey.measure(A.track(o),field,step,rivers);
    if(!m)return null;
    return {km:m.total,max:m.pts.some(p=>p.grade!==null)?m.max:null,up:m.up,down:m.down,
      rivers:m.rivers.length,wet:m.wet,coarse:m.coarse,...routeAutoWorks.estimate(m,field,o.grade||o.kind)};
  }
  function worker(payload,done){
    const source=routeLandCell.toString()+'\n'+searchTerrainRoutes.toString()+
      '\nself.onmessage=function(e){try{postMessage(searchTerrainRoutes(e.data));}catch(err){postMessage({error:err.message==="budget"?"budget":"failed"});}};';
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
  return {labels,anchors,sections,fit,safe,summary,worker,visitCells:dry};
})();

