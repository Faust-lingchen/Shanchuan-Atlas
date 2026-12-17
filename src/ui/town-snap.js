// City placement reads route geometry but never edits the transport layer.
// All hit radii are screen pixels, independent of the map scale.
const townSnap=(()=>{
  const A=routeArt,W=routeWorks;
  const eligible=o=>o.kind==="city"||o.kind==="capital";
  function clear(pt,o){
    const [x,y]=pt,X=Math.floor(x),Y=Math.floor(y);
    if(x<0||x>=w||y<0||y>=h||!mask[Y*w+X])return false;
    const channel=model.rivers?.length?channelPixels():null;
    const limit=settlementModel.setback(Math.max(w,h),o.siteRole||o.kind,o),r=Math.ceil(limit/3);
    // Use the same orthogonal / diagonal costs as automatic settlement siting.
    for(let j=Math.max(0,Y-r);j<=Math.min(h-1,Y+r);j++)for(let i=Math.max(0,X-r);i<=Math.min(w-1,X+r);i++){
      const dx=Math.abs(i-X),dy=Math.abs(j-Y);
      if(3*Math.max(dx,dy)+Math.min(dx,dy)>=limit)continue;
      if(!mask[j*w+i]||channel?.[j*w+i])return false;
    }
    return true;
  }
  const bounds=new WeakMap();
  function nearby(line,p,r){
    const track=A.track(line);
    if(!bounds.has(track)){
      let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
      for(const [x,y] of track.samples){
        left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
      }
      bounds.set(track,{left,right,top,bottom});
    }
    const box=bounds.get(track);
    return p.x>=box.left-r&&p.x<=box.right+r&&p.y>=box.top-r&&p.y<=box.bottom+r;
  }
  function find(o,p,free=false){
    if(free||!eligible(o)||studio.places.routeSnap===false||!model||dirtyMap||p.inMap===false)return;
    const net=routes.settings();
    if(!net.visible||!net.items.length)return;
    const lines=tab==="political"?districts.filterRoutes(net.items):net.items;
    const candidates=[],r=10*p.k;
    for(const line of lines){
      const visual=routes.shown(line);
      if(!line.on||line.kind==="sea"||!nearby(visual,p,r))continue;
      const hit=routeOffset.project(visual,p,r);
      if(!hit)continue;
      const put=(pt,pos,d,node)=>{
        if(line.works.some(w=>pos>w.from+1e-7&&pos<w.to-1e-7))return;
        candidates.push({pt,pos,line,node,score:d-(node?2*p.k:0)});
      };
      // Prefer a junction when the difference is too small to aim precisely.
      const a=Math.floor(hit.pos),b=Math.ceil(hit.pos);
      for(let j=a;j<=b;j++){
        const pt=line.points[j],q=visual.nodes?.[j]||pt,d=Math.hypot(p.x-q[0],p.y-q[1]);
        if(d<=6*p.k||j===hit.pos)put(pt,j,d,true);
      }
      if(!Number.isInteger(hit.pos))put(hit.pt,hit.pos,hit.d,false);
    }
    return candidates.sort((a,b)=>a.score-b.score||a.line.id-b.line.id).find(c=>clear(c.pt,o));
  }
  function caption(hit){
    return "吸附 · "+routeArt.kinds[hit.line.kind][0]+" "+(hit.line.ref||hit.line.name)+(hit.node?" · 线路节点":" · 线路中段");
  }
  function marker(hit,k){
    const [x,y]=hit.pt;
    return '<g data-snap-route="'+hit.line.id+'" fill="none" stroke-linecap="round">'+
      '<circle cx="'+x+'" cy="'+y+'" r="'+10*k+'" stroke="white" stroke-width="'+5*k+'"/>'+
      '<circle cx="'+x+'" cy="'+y+'" r="'+10*k+'" stroke="#037d72" stroke-width="'+2.8*k+'"/>'+
      '<circle cx="'+x+'" cy="'+y+'" r="'+3*k+'" fill="#037d72" stroke="white" stroke-width="'+k+'"/></g>';
  }
  return {eligible,find,caption,marker,clear};
})();
