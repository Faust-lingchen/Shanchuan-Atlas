// Geometry operations return new route objects. Only controls at cut nodes
// need to survive in JSON. Interior nodes still use the normal curve fitter.
const routeSegments=(()=>{
  const A=routeArt,W=routeWorks;
  const entry=p=>({p,corner:false,left:null,right:null});
  function nodes(o){
    const list=o.points.map(entry);
    for(const i of o.corners)list[i].corner=true;
    for(const i of o.stationNodes||[])if(list[i])list[i].station=true;
    for(const [i,left,right,corner] of o.guides||[])Object.assign(list[i],{left,right,corner});
    return list;
  }
  function pack(o,list){
    const result={...o,points:list.map(n=>n.p),corners:[]},guides=[];
    delete result.guides;delete result.stationNodes;
    if(o.kind==="rail")list.forEach((n,i)=>{if(n.station)(result.stationNodes??=[]).push(i);});
    list.forEach((n,i)=>{
      if(i&&i<list.length-1&&n.corner)result.corners.push(i);
      const a=i?n.left:null,b=i<list.length-1?n.right:null;
      if(a||b)guides.push([i,a,b,!!n.corner]);
    });
    if(guides.length)result.guides=guides;
    return result;
  }
  function reverse(list){
    return list.reverse().map(n=>({...n,left:n.right,right:n.left}));
  }
  function invalidate(n){if(n){n.left=n.right=null;}}
  function edit(o,indices,action){
    const list=nodes(o);
    for(const i of indices)for(let j=i-1;j<=i+1;j++)invalidate(list[j]);
    return pack(o,action(list));
  }
  function insert(o,i,p){return edit({...o,works:W.insert(o,i,p)},[i-1,i],list=>{list.splice(i,0,entry(p));return list;});}
  function remove(o,set){return edit({...o,works:W.remove(o,set)},set,list=>list.filter((_,i)=>!set.has(i)));}
  function move(o,changes){
    return edit(o,changes.keys(),list=>{for(const [i,p] of changes)list[i].p=p;return list;});
  }
  function corner(o,set,on){
    const list=nodes(o);
    for(const i of set){invalidate(list[i]);list[i].corner=on;}
    return pack(o,list);
  }
  // Preserve the adjacent cubic verbatim. A two-node line has no controls.
  const third=(p,q)=>A.point(p[0]+(q[0]-p[0])/3,p[1]+(q[1]-p[1])/3);
  function cut(o,i){
    const n=entry(o.points[i]);
    n.corner=o.corners.includes(i);n.station=o.stationNodes?.includes(i);
    if(o.smooth){
      const c=A.track(o).controls;
      if(i)n.left=c[i]?.[1]||third(n.p,o.points[i-1]);
      if(i+1<o.points.length)n.right=c[i+1]?.[0]||third(n.p,o.points[i+1]);
    }
    return n;
  }
  // Continue the old tangent into the stroke. Limit its length to the
  // new span and shorten it on a tight reversal or at the map edge.
  function reflect(p,ctrl,q){
    if(!ctrl)return null;
    const x=p[0]-ctrl[0],y=p[1]-ctrl[1],len=Math.hypot(x,y);
    if(!len)return p;
    const dx=q[0]-p[0],dy=q[1]-p[1],d=Math.hypot(dx,dy);
    const cosine=(dx*x+dy*y)/(len*d||1);
    let f=d*clamp((1+cosine)/3,.025,1/3)/len;
    if(x)f=Math.min(f,((x<0?0:w)-p[0])/x);
    if(y)f=Math.min(f,((y<0?0:h)-p[1])/y);
    return A.point(p[0]+x*f,p[1]+y*f);
  }
  function splice(o,from,to,stroke){
    const list=nodes(o),st=stroke.map(entry);
    const extend=to===null;
    if(extend?from===0:from>to)st.reverse();
    const a=extend?from:Math.min(from,to),b=extend?from:Math.max(from,to);
    if(a>0){
      const n=st[0]=cut(o,a);
      n.right=n.corner?null:reflect(n.p,n.left,st[1].p);
    }
    if(b<list.length-1){
      const n=st[st.length-1]=cut(o,b);
      n.left=n.corner?null:reflect(n.p,n.right,st.at(-2).p);
    }
    const works=W.splice(o,a,b,st.length-1-(b-a));
    return pack({...o,works},[...list.slice(0,a),...st,...list.slice(b+1)]);
  }
  // Subdivide a single span at its arc station. Re-fitting all three
  // tangents would move the road on both sides of a new intersection.
  function junction(o,pos,pt){
    const j=Math.ceil(pos);
    if(!(j>0&&j<o.points.length&&pos<j))return;
    const list=nodes(o),next=entry(pt);
    if(A.same(pt,list[j-1].p)||A.same(pt,list[j].p))return;
    if(o.smooth){
      const line=A.track(o),c=line.controls[j];
      const a=list[j-1]=cut(o,j-1),b=list[j]=cut(o,j);
      if(c){
        const curve=[a.p,...c,b.p],idx=W.index(o);
        const t=W.parameter(curve,line,idx.at(idx.offsetAt(pos)));
        const [l,r]=W.cut(curve,t);
        a.right=A.point(...l[1]);next.left=A.point(...l[2]);
        next.right=A.point(...r[1]);b.left=A.point(...r[2]);
      }else{
        a.right=third(a.p,pt);next.left=third(pt,a.p);
        b.left=third(b.p,pt);next.right=third(pt,b.p);
      }
    }
    list.splice(j,0,next);
    return pack({...o,works:W.insert(o,j,pt,pos)},list);
  }
  function split(o,i,id){
    const list=nodes(o);list[i]=cut(o,i);
    const [left,right]=W.split(o,i);
    return [pack({...o,works:left},list.slice(0,i+1)),pack({...o,works:right,id,name:o.name.slice(0,48)+" · 2"},list.slice(i))];
  }
  function joins(o,items){
    const pairs=[];
    for(const t of items){
      if(t.id===o.id||!t.on||t.kind!==o.kind)continue;
      for(const i of [0,o.points.length-1])for(const j of [0,t.points.length-1]){
        if(A.same(o.points[i],t.points[j]))pairs.push({t,i,j});
      }
    }
    return pairs;
  }
  function join(o,{t,i,j}){
    // Keep the selected route's direction even when prepending a reversed line.
    const rows=r=>{
      const list=nodes(r);
      if(!r.smooth&&o.smooth!==t.smooth)for(let k=1;k<list.length-1;k++)list[k].corner=true;
      return list;
    };
    const primary=rows(o),other=rows(t),extra=!!i===!!j?reverse(other):other;
    const [left,right]=i?[primary,extra]:[extra,primary];
    const a=left.pop(),b=right.shift();
    const seam={...a,station:a.station||b.station,corner:a.corner||b.corner,right:b.right};
    if(!seam.corner){
      if(seam.left&&!seam.right)seam.right=reflect(seam.p,seam.left,right[0].p);
      if(seam.right&&!seam.left)seam.left=reflect(seam.p,seam.right,left.at(-1).p);
    }
    return pack({...o,works:W.join(o,t,i,j),smooth:o.smooth||t.smooth},[...left,seam,...right]);
  }
  // Replace all unprotected stretches together so a shared waypoint gets
  // one tangent. Do not refit the handles on a neighbouring bridge or tunnel.
  function reroute(o,sections){
    const old=nodes(o),list=[],map=[],left=new Set(),right=new Set();
    let next=0;
    for(let i=0;i<old.length;i++){
      const leg=sections[next];
      map[i]=list.length;list.push(old[i]);
      if(!leg||leg.a!==i)continue;
      right.add(i);left.add(leg.b);
      for(let j=1;j<leg.points.length-1;j++)list.push(entry(leg.points[j]));
      i=leg.b-1;next++;
    }
    for(const i of new Set([...left,...right])){
      const j=map[i],n=list[j]=cut(o,i);
      if(left.has(i)&&right.has(i)){invalidate(n);continue;}
      if(left.has(i))n.left=n.corner?null:reflect(n.p,n.right,list[j-1].p);
      if(right.has(i))n.right=n.corner?null:reflect(n.p,n.left,list[j+1].p);
    }
    // A marked span is copied verbatim, including its fractional station.
    const adjust=v=>+(map[Math.floor(v)]+(v-Math.floor(v))).toFixed(7);
    const works=o.works.map(r=>({...r,from:adjust(r.from),to:adjust(r.to)}));
    return pack({...o,works},list);
  }
  const valid=o=>o.works.length<=W.limit&&o.points.length>=2&&o.points.length<=A.nodes&&!o.points.some((p,i)=>i&&A.same(o.points[i-1],p));
  return {insert,remove,move,corner,splice,junction,split,joins,join,reroute,valid};
})();

