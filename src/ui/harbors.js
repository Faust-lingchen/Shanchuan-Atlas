// A quay consists of two neighbouring cells. The land point belongs to
// the facility layer, while only the water point is used for sea routes.
const harbors=(()=>{
  const town=o=>o.kind==="city"||o.kind==="capital";
  const xy=o=>routeArt.point(o.x,o.y);
  const dist=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
  const dirs=[[1,0],[0,1],[-1,0],[0,-1]];
  function valid(o,land=mask,W=w,H=h){
    if(o.kind!=="port"||!o.dock||!land)return false;
    const [x,y]=o.dock;
    return o.x>=0&&o.x<W&&o.y>=0&&o.y<H&&x>=0&&x<W&&y>=0&&y<H&&
      Number.isInteger(x-.5)&&Number.isInteger(y-.5)&&Math.abs(o.x-x)+Math.abs(o.y-y)===1&&
      !!land[Math.floor(o.y)*W+Math.floor(o.x)]&&!land[Math.floor(y)*W+Math.floor(x)];
  }
  function owner(o,items=studio.places.items){
    if(!o.portOf)return;
    const matches=items.filter(t=>town(t)&&t.townKey===o.portOf);
    if(matches.length===1)return matches[0];
  }
  // Resolve explicit calls first. Keep the nearest water-cell rule for
  // legacy facilities, city markers, and unserved coastal towns.
  function calls(water,ocean=null){
    const items=studio.places.items,list=[],served=new Map();
    for(const p of items){
      if(!p.on||!p.name||!p.dock||!valid(p))continue;
      const [x,y]=p.dock;
      if(!water.land[Math.floor(y)*w+Math.floor(x)])continue;
      const city=owner(p,items);
      const call={p,pt:p.dock,port:true};
      list.push(call);
      if(city?.on){
        const old=served.get(city);
        if(!old||dist(xy(p),xy(city))<dist(xy(old.p),xy(city)))served.set(city,call);
      }
    }
    for(const [city,call] of served)call.city=city;
    for(const p of items){
      const port=p.kind==="port"||p.symbol==="port";
      if(!p.on||!p.name||p.dock||served.has(p)||!port&&!town(p))continue;
      const origin=[p.x,p.y];
      const pt=ocean&&routeSea.berth({water:ocean},origin,port)||routeSea.berth({water},origin,port);
      if(pt)list.push({p,pt,port});
    }
    return list;
  }
  function occupied(skip){
    const busy=new Set();
    for(const o of studio.places.items)if(o!==skip&&valid(o)){
      busy.add(xy(o).join());busy.add(o.dock.join());
    }
    return busy;
  }
  function nearby(p,skip){
    const r=clamp(Math.ceil(15*p.k),3,32),busy=occupied(skip);
    let score=r,best;
    for(let v=Math.max(0,Math.floor(p.y-r));v<Math.min(h,p.y+r);v++){
      for(let u=Math.max(0,Math.floor(p.x-r));u<Math.min(w,p.x+r);u++){
        if(!mask[v*w+u])continue;
        const x=u+.5,y=v+.5;
        for(const [dx,dy] of dirs){
          if(u+dx<0||v+dy<0||u+dx>=w||v+dy>=h||mask[(v+dy)*w+u+dx])continue;
          const d=Math.hypot(x+dx*.5-p.x,y+dy*.5-p.y);
          if(d>=score||busy.has([x,y].join())||busy.has([x+dx,y+dy].join()))continue;
          score=d;best={x,y,dock:[x+dx,y+dy]};
        }
      }
    }
    return best;
  }
  // Shoreline geometry is a proxy for shelter and an approach channel.
  // Never infer actual water depth or a navigational safety rating.
  const rays=Array.from({length:24},(_,i)=>[Math.cos(i*Math.PI/12),Math.sin(i*Math.PI/12)]);
  function grade(o){
    const [x,y]=o.dock,r=clamp(Math.round(Math.min(w,h)/110),6,24);
    const open=rays.map(([dx,dy])=>{
      for(let i=1;i<=r;i++){
        const a=Math.floor(x+dx*i),b=Math.floor(y+dy*i);
        if(a<0||b<0||a>=w||b>=h||mask[b*w+a])return i-1;
      }
      return r;
    });
    let wide=0,run=0;
    for(const d of open.concat(open)){
      run=d>=r?run+1:0;wide=Math.max(wide,run);
    }
    const exposure=open.filter(d=>d>=r).length;
    const sheltered=Math.round(100*clamp((15-exposure)/11,0,1));
    const approach=Math.round(100*Math.min(1,wide/5));
    let low=0,n=0;
    for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++){
      const a=Math.floor(o.x)+i,b=Math.floor(o.y)+j;
      if(a<0||a>=w||b<0||b>=h||!mask[b*w+a])continue;
      low+=clamp(1-Math.max(0,model.meters[b*w+a]-15)/385,0,1);n++;
    }
    const shore=Math.round(100*low/Math.max(1,n));
    const score=Math.round(.4*approach+.35*sheltered*approach/100+.25*shore);
    return {sheltered,approach,shore,score};
  }
  // Search only contiguous land within the local window. A city across
  // a narrow strait should not pick a site on the opposite island.
  function suggest(city,skip,lake=false){
    const radius=clamp(Math.round(Math.min(w,h)*.045),24,96);
    const x0=Math.floor(city.x),y0=Math.floor(city.y),start=y0*w+x0;
    if(!mask[start])return [];
    const busy=occupied(skip),seen=new Set([start]),queue=[start],candidates=[];
    const ocean=settlementModel.ocean(mask,w,h);
    const info=districts.populationData(),grid=info.grid;
    const root=grid?districtData.graph(info.items).root:null,country=root?.[grid?.[start]];
    for(let at=0;at<queue.length;at++){
      const i=queue[at],a=i%w,b=Math.floor(i/w),x=a+.5,y=b+.5;
      for(const [dx,dy] of dirs){
        const u=a+dx,v=b+dy,k=v*w+u;
        if(u<0||v<0||u>=w||v>=h)continue;
        if(mask[k]){
          if(!seen.has(k)&&Math.hypot(u-x0,v-y0)<=radius&&
              !(country&&root[grid[k]]&&country!==root[grid[k]])){
            queue.push(k);seen.add(k);
          }
          continue;
        }
        if(!ocean[k]&&!lake||busy.has([x,y].join())||busy.has([x+dx,y+dy].join()))continue;
        const o={x,y,dock:[x+dx,y+dy]},quality=grade(o);
        const length=Math.hypot(x-city.x,y-city.y);
        if(length<.01||!quality.approach)continue;
        candidates.push({...o,...quality,lake:!ocean[k],length,rank:quality.score-32*length/radius});
      }
    }
    candidates.sort((a,b)=>b.rank-a.rank||a.length-b.length);
    const chosen=[];
    for(const c of candidates){
      if(chosen.every(o=>dist(o.dock,c.dock)>=Math.max(5,radius/6)))chosen.push(c);
      if(chosen.length===3)break;
    }
    return chosen;
  }
  return {valid,owner,xy,calls,nearby,grade,suggest};
})();
