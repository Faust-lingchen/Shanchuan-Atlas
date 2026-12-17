// Positions are a node index plus a fraction of the arc to the next node.
// A distant edit must never slide a bridge along the entire route.
const routeWorks=(()=>{
  const A=routeArt,fmt=placeArt.fmt,cache=new WeakMap(),limit=256;
  const title={bridge:"桥梁",tunnel:"隧道",plain:"普通路段"};
  const round=x=>Math.round(x*1e7)/1e7;
  const dist=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
  const mix=(p,q,t)=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t];
  function normalize(list){
    const out=[];
    for(const r of list.sort((a,b)=>a.from-b.from)){
      const prev=out.at(-1),from=Math.max(round(r.from),prev?.to??0),to=round(r.to);
      if(!(to>from))continue;
      if(prev&&prev.to===from&&prev.kind===r.kind&&!!prev.auto===(r.auto===true))prev.to=to;
      else out.push(r.auto===true?{kind:r.kind,from,to,auto:true}:{kind:r.kind,from,to});
    }
    return out;
  }
  function read(raw,o){
    if(!Array.isArray(raw)||o.kind==="sea")return [];
    return normalize(raw.slice(0,limit).filter(r=>r&&(r.kind==="bridge"||r.kind==="tunnel")&&
      Number.isFinite(r.from)&&Number.isFinite(r.to)&&r.from>=0&&r.to<=o.points.length-1));
  }
  function clip(list,a,b,offset=0){
    const out=[];
    for(const {kind,from,to,auto} of list){
      if(to<=a||from>=b)continue;
      out.push({kind,auto,from:Math.max(from,a)+offset,to:Math.min(to,b)+offset});
    }
    return out;
  }
  function paint(list,from,to,kind){
    const keep=[...clip(list,0,from),...clip(list,to,Infinity)];
    if(kind!=="plain")keep.push({from,to,kind});
    return normalize(keep);
  }
  function splice(o,a,b,delta){
    return normalize([...clip(o.works,0,a),...clip(o.works,b,Infinity,delta)]);
  }
  function split(o,i){
    return [normalize(clip(o.works,0,i)),normalize(clip(o.works,i,Infinity,-i))];
  }
  function join(o,t,i,j){
    const n=t.points.length-1,other=!!i===!!j?t.works.map(r=>({...r,from:n-r.to,to:n-r.from})):t.works;
    return normalize(i?[...o.works,...clip(other,0,n,i)]:[...other,...clip(o.works,0,Infinity,n)]);
  }
  function insert(o,i,p,station){
    if(!o.works.length)return [];
    const cut=clamp((station??project(o,{x:p[0],y:p[1]},Infinity,i)?.pos)-(i-1)||.5,1e-7,1-1e-7);
    const adjust=v=>{
      if(v<=i-1)return v;
      if(v>=i)return v+1;
      const t=v-i+1;
      return t<cut?i-1+t/cut:i+(t-cut)/(1-cut);
    };
    return normalize(o.works.map(r=>({...r,from:adjust(r.from),to:adjust(r.to)})));
  }
  function remove(o,set){
    if(!o.works.length)return [];
    const keep=o.points.map((_,i)=>i).filter(i=>!set.has(i));
    if(keep.length<2)return [];
    const {offsetAt,offset}=index(o);
    const adjust=v=>{
      const j=lower(keep,v),a=keep[j-1],b=keep[j];
      return j-1+(offsetAt(v)-offset[a])/(offset[b]-offset[a]||1);
    };
    return normalize(clip(o.works,keep[0],keep.at(-1)).map(r=>({...r,from:adjust(r.from),to:adjust(r.to)})));
  }
  // Cumulative distances are in map units. kmStep is applied only for display.
  function lower(list,value){
    let l=1,r=list.length-1;
    while(l<r){const m=(l+r)>>1;if(list[m]<value)l=m+1;else r=m;}
    return l;
  }
  function index(o){
    const line=A.track(o);
    if(cache.has(line))return cache.get(line);
    const {samples}=line,offset=[0],ds=[0];
    for(let k=1;k<samples.length;k++){
      ds[k]=ds[k-1]+dist(samples[k-1],samples[k]);
      offset[samples[k][2]]=ds[k];
    }
    const offsetAt=v=>{
      const i=Math.min(offset.length-2,Math.max(0,Math.floor(v)));
      return offset[i]+(offset[i+1]-offset[i])*(v-i);
    };
    const position=d=>{
      const i=lower(offset,d);
      return i-1+(d-offset[i-1])/(offset[i]-offset[i-1]||1);
    };
    const at=d=>{
      const k=lower(ds,d),p=samples[k-1],q=samples[k];
      const f=clamp((d-ds[k-1])/(ds[k]-ds[k-1]||1),0,1);
      return {pt:mix(p,q,f),angle:Math.atan2(q[1]-p[1],q[0]-p[0])*180/Math.PI,k,f};
    };
    const table={ds,offset,offsetAt,position,at};
    cache.set(line,table);return table;
  }
  function project(o,p,r=Infinity,only=0){
    const {samples}=A.track(o),{ds,offset}=index(o);
    let hit=null;
    for(let k=1;k<samples.length;k++){
      const a=samples[k-1],b=samples[k],j=b[2];
      if(only&&j!==only)continue;
      if(p.x<Math.min(a[0],b[0])-r||p.x>Math.max(a[0],b[0])+r||
        p.y<Math.min(a[1],b[1])-r||p.y>Math.max(a[1],b[1])+r)continue;
      const q=A.project(p,a,b);
      if(q.d>r)continue;
      const m=clamp(ds[k-1]+dist(a,q.pt),ds[k-1],ds[k]);
      hit={pt:q.pt,pos:round(j-1+(m-offset[j-1])/(offset[j]-offset[j-1]||1))};
      r=q.d;
    }
    return hit;
  }
  function cut([a,b,c,d],t){
    const u=mix(a,b,t),v=mix(b,c,t),w=mix(c,d,t),l=mix(u,v,t),r=mix(v,w,t),p=mix(l,r,t);
    return [[a,u,l,p],[p,r,w,d]];
  }
  // Invert a sampled chord locally, including collinear but uneven handles.
  function parameter(curve,line,at){
    const {k,f}=at,[a,b]=[line.samples[k-1],line.samples[k]];
    let lo=a[2]===b[2]?line.times[k-1]:0,hi=line.times[k];
    if(f<=0)return lo;if(f>=1)return hi;
    const dx=b[0]-a[0],dy=b[1]-a[1],want=(dx*dx+dy*dy)*f;
    for(let i=0;i<19;i++){
      const m=(lo+hi)/2,q=cut(curve,m)[0][3];
      if((q[0]-a[0])*dx+(q[1]-a[1])*dy<want)lo=m;else hi=m;
    }
    return (lo+hi)/2;
  }
  const pair=q=>fmt(q[0])+" "+fmt(q[1]);
  function slice(o,from,to){
    const line=A.track(o),{at,offsetAt}=index(o),start=at(offsetAt(from)),end=at(offsetAt(to));
    let d="";
    for(let j=Math.floor(from)+1;j<=Math.ceil(to);j++){
      const a=o.points[j-1],b=o.points[j],c=line.controls[j];
      const f=Math.max(0,from-j+1),g=Math.min(1,to-j+1);
      if(!c){
        if(!d)d="M"+pair(mix(a,b,f));
        d+="L"+pair(mix(a,b,g));continue;
      }
      let q=[a,...c,b];
      const u=f?parameter(q,line,start):0,v=g<1?parameter(q,line,end):1;
      if(v<1)q=cut(q,v)[0];
      if(u>0)q=cut(q,u/(v||1))[1];
      if(!d)d="M"+pair(q[0]);
      d+="C"+q.slice(1).map(pair).join(" ");
    }
    return {d,start,end};
  }
  return {title,limit,read,paint,splice,split,join,insert,remove,index,project,slice,cut,parameter};
})();

