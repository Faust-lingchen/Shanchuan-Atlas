// One layout pass for the editor, place-label obstacles and vector exports.
// Only exact network nodes count as stations, never spline samples or crossings.
const routeSymbols=(()=>{
  const A=routeArt,W=routeWorks,{fmt,esc}=placeArt;
  const key=q=>q.join(",");
  // Uniform grid of measured boxes, local to one layout. A box spanning
  // several buckets counts once. Large labels go in a short overflow list.
  function spatial(u){
    const step=Math.max(.5,24*u),cells=new Map(),large=[];
    let stamp=0;
    function put(b){
      const {cx,cy,rx,ry}=b,item={cx,cy,rx,ry,seen:0};
      const l=Math.floor((cx-rx)/step),r=Math.floor((cx+rx)/step);
      const top=Math.floor((cy-ry)/step),bottom=Math.floor((cy+ry)/step);
      if((r-l+1)*(bottom-top+1)>64){large.push(item);return;}
      for(let y=top;y<=bottom;y++)for(let x=l;x<=r;x++){
        const k=y*65536+x;let list=cells.get(k);
        if(!list)cells.set(k,list=[]);
        list.push(item);
      }
    }
    function count(cx,cy,rx,ry,limit=Infinity,round=false){
      const l=Math.floor((cx-rx)/step),r=Math.floor((cx+rx)/step);
      const top=Math.floor((cy-ry)/step),bottom=Math.floor((cy+ry)/step);
      let n=0;stamp++;
      function scan(list){
        for(let i=0;i<list.length;i++){
          const b=list[i];if(b.seen===stamp)continue;
          b.seen=stamp;
          const dx=Math.abs(b.cx-cx),dy=Math.abs(b.cy-cy);
          if(dx>=b.rx+rx||dy>=b.ry+ry)continue;
          if(round&&Math.hypot(dx,dy)>=(b.rx+rx)*.82)continue;
          if(++n>=limit)return true;
        }
      }
      if(large.length&&scan(large))return n;
      for(let y=top;y<=bottom;y++)for(let x=l;x<=r;x++){
        const list=cells.get(y*65536+x);
        if(list&&scan(list))return n;
      }
      return n;
    }
    return {put,count};
  }
  function nodes(items,policy){
    if(!policy?.stations&&!policy?.roadEnds)return [];
    const rail=new Map(),road=new Map(),towns=new Map();
    for(const o of studio.places.items)if(placeRoom.city(o)||(o.kind==="port"||o.symbol==="port"))
      towns.set(key(A.point(o.x,o.y)),o);
    for(const o of items){
      if(!o.on||o.kind==="sea"||o.kind==="rail"&&!policy.stations||o.kind==="road"&&!policy.roadEnds)continue;
      const pts=o.nodes||o.points,works=o.sourceWorks||o.works,stops=new Set(o.stationNodes);
      const closed=A.same(pts[0],pts.at(-1)),map=o.kind==="rail"?rail:road;
      for(let i=0;i<pts.length;i++){
        if(works.some(r=>r.from<i-1e-7&&r.to>i+1e-7))continue;
        const xy=pts[i],k=key(xy);
        let row=map.get(k);
        if(!row){row={xy,town:towns.get(k),degree:0,explicit:false,rail:o.kind==="rail"};map.set(k,row);}
        row.degree+=Number(i>0)+Number(i+1<pts.length);
        if(o.id===policy.focus)row.focus=true;
        if(stops.has(i))row.explicit=true;
        if(!closed&&(i===0||i===pts.length-1))row.terminal=true;
      }
    }
    const out=[];
    for(const [k,t] of rail){
      if(!t.town&&!t.explicit&&t.degree<3&&!(t.terminal&&t.degree===1))continue;
      road.delete(k);out.push(t);
    }
    for(const t of road.values())if(t.terminal&&t.degree===1)out.push(t);
    return out;
  }
  function symbols(items,u,policy){
    const pins=[],pieces=[],locations=[];
    const shown=o=>placeSheet.visible(o)&&(!policy?.political||policy.showAll||districts.showPlace(o));
    for(const o of studio.places.items){
      if(!shown(o))continue;
      const size=policy?.compact?1/policy.k:!policy?.print&&studio.places.smart&&placeRoom.city(o)?
        Math.min(placeArt.unit(),1/(policy?.k||1)):placeArt.unit();
      if(o.manual&&!policy?.compact){
        const m=placeArt.measure(o,size);
        pins.push({cx:o.x+o.dx,cy:o.y+o.dy,rx:m.rx+u,ry:m.ry+u});
      }
      if(placeArt.point(o.kind)&&o.symbol!=="none"){
        const r=policy?.compact?(o.kind==="capital"?6:4.5)*size:
          (o.size*(o.symbol==="dot"||o.symbol==="auto"&&o.kind==="city"?.24:.52)+o.width/2)*size;
        pins.push({cx:o.x,cy:o.y,rx:r+u,ry:r+u});
      }
    }
    const covered=policy?.boxes||[];
    pins.push(...covered);
    const marks=nodes(items,policy).sort((a,b)=>Number(b.rail)-Number(a.rail)||b.degree-a.degree);
    const placed=[],discs=spatial(u);
    for(const t of marks){
      const [x,y]=t.xy,city=t.town,visible=city&&shown(city)&&city.symbol!=="none";
      const hub=t.degree>=3||city?.kind==="capital";
      if(!policy.print&&policy.stage===0&&!hub&&!t.focus&&!t.explicit&&!city)continue;
      // Keep the existing star, port or town marker at the same coordinate.
      if(visible&&(!t.rail||city.kind==="capital"||!["auto","dot","town","ring"].includes(city.symbol)))continue;
      const kind=t.rail?(hub?"junction":t.degree===1?"terminal":"station"):"road";
      const size=hub?5.25:t.rail?4:2.85;
      let unit=u;
      if(visible){
        const townU=policy.compact?1/policy.k:policy.print||!studio.places.smart?placeArt.unit():Math.min(placeArt.unit(),1/policy.k);
        const r=policy.compact?4.4*townU:(city.size*(city.symbol==="ring"?.37:city.symbol==="town"?.31:.23)+city.width/2)*townU;
        if(r>6.5*u)continue;
        unit=Math.max(u,(r+1.1*u)/size);
      }
      const rad=(size+.85)*unit;
      const box={cx:x,cy:y,rx:rad,ry:rad,stop:true};
      if(!policy.print){
        if(discs.count(x,y,rad,rad,1,true))continue;
        discs.put(box);
      }
      const color=t.rail?"#203855":"#85451e";
      const shape=t.rail?'<path d="M-'+size+' 0a'+size+' '+size+' 0 1 0 '+(2*size)+' 0a'+size+' '+size+' 0 1 0 -'+(2*size)+' 0Z"/>':'<rect x="-2.65" y="-2.65" width="5.3" height="5.3" rx=".9"/>';
      const middle=hub&&t.rail&&!visible?'<path d="M-2.25 0a2.25 2.25 0 1 0 4.5 0a2.25 2.25 0 1 0 -4.5 0Z" fill="'+color+'" stroke="none"/>':"";
      const label='<g data-transport-stop="'+kind+'" transform="translate('+x+' '+y+') scale('+fmt(unit)+')" stroke-linejoin="round">'+
        '<g fill="#fffdf4" stroke="#fffdf4" stroke-width="3">'+shape+'</g><g fill="#fffdf4" stroke="'+color+'" stroke-width="1.6">'+shape+'</g>'+middle+'</g>';
      locations.push({anchor:t.xy,x,y,w:rad,h:rad,label});
      pieces.push(label);pins.push(box);placed.push(box);
    }
    return {pins,placed,locations,code:pieces.join("")};
  }
  const ctx=document.createElement("canvas").getContext("2d");
  function title(o,u,space){
    const ix=W.index(o),len=ix.offset.at(-1);
    if(!len)return;
    ctx.font="bold 120px Times New Roman,SimSun,serif";
    const half=ctx.measureText(o.name).width*u/20+2*u;
    let best;
    for(const f of [.5,.35,.65,.22,.78,.11,.89])for(const side of [-1,1]){
      const {pt:[x,y],angle}=ix.at(len*f);
      const deg=angle>90?angle-180:angle< -90?angle+180:angle;
      const rad=deg*Math.PI/180,sn=Math.sin(rad),cs=Math.cos(rad);
      const lift=side*(o.width/2+10)*u;
      const cx=x-sn*lift,cy=y+cs*lift;
      const rx=half*Math.abs(cs)+9*u*Math.abs(sn),ry=half*Math.abs(sn)+9*u*Math.abs(cs);
      const b={cx,cy,rx,ry};
      let cost=Math.abs(f-.5)+(side>0?.07:0);
      if(cx<rx||cx+rx>w||cy<ry||cy+ry>h)cost+=50;
      cost+=space.count(cx,cy,rx,ry)*10;
      if(!best||cost<best.cost)best={cost,b,deg};
      if(!cost)break;
    }
    const {b,deg}=best;
    const code='<text transform="translate('+fmt(b.cx)+' '+fmt(b.cy)+') rotate('+fmt(deg)+')" text-anchor="middle" y="'+fmt(4*u)+'" fill="'+o.color+'" stroke="#fffcf5" stroke-width="'+fmt(3*u)+'" paint-order="stroke" font-size="'+fmt(12*u)+'" font-weight="bold" font-family="Times New Roman,SimSun,serif">'+esc(o.name)+'</text>';
    return {b,code};
  }
  function layout(items,u,policy,shields=null){
    const marks=symbols(items,u,policy),pins=marks.pins;
    const titles=new Map(),boxes=marks.placed.slice(),taken=[];
    const space=spatial(u),shieldsIndex=spatial(u);
    for(const b of pins)space.put(b);
    for(const o of items)if(o.label&&policy?.names!==false){
      const r=title(o,u*routeStyle.appearance(o,policy).factor,space);
      if(r){titles.set(o,r.code);space.put(r.b);boxes.push(r.b);}
    }
    const refs=[];
    if(shields)shields.push(...marks.locations);
    for(const o of items){
      if(!o.ref||!o.badge||policy?.refs===false)continue;
      const label=routeStyle.badge(o,u,taken,pins,policy,space,shieldsIndex);
      if(!label)continue;
      const row=taken.at(-1);
      const b={cx:row.x,cy:row.y,rx:row.w+1.7*u,ry:row.h+u};
      shieldsIndex.put({cx:row.x,cy:row.y,rx:row.w,ry:row.h});
      boxes.push(b);space.put(b);
      for(const t of row.trail||[]){boxes.push(t);space.put(t);}
      if(shields)shields.push({...row,label});else refs.push(label);
    }
    return {titles,boxes,code:shields?"":marks.code+refs.join("")};
  }
  return {layout,nodes};
})();
