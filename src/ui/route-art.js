// Transport geometry is stored in fractional map coordinates, independent
// of the terrain grid, viewport and output pixel density.
const routeArt=(()=>{
  const kinds={road:["公路","#c36b2e",2.4],rail:["铁路","#354058",3],sea:["航线","#236699",2]};
  const max=500,nodes=2048,total=48000;
  const fmt=placeArt.fmt,esc=placeArt.esc;
  function point(x,y){return [fmt(clamp(x,0,w)),fmt(clamp(y,0,h))];}
  const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];
  function fresh(kind,id){
    const [title,color,width]=kinds[kind];
    return {id,kind,grade:kind,ref:"",refPos:0,badge:true,works:[],name:title+" "+id,color,width,on:true,label:false,smooth:true,corners:[],points:[]};
  }
  function read(data){
    const items=[],ids=new Set();let count=0;
    function clean(t,min){
      if(!Number.isSafeInteger(t?.id)||t.id<1||t.id>1e7||ids.has(t.id)||typeof t.kind!=="string"||
         !Object.hasOwn(kinds,t.kind)||!Array.isArray(t.points)||t.points.length<min||
         t.points.length>nodes||count+t.points.length>total)return;
      const o=fresh(t.kind,t.id);
      for(const p of t.points){
        if(!Array.isArray(p)||!Number.isFinite(p[0])||!Number.isFinite(p[1])||p[0]<0||p[0]>w||p[1]<0||p[1]>h)return;
        const q=point(p[0],p[1]);
        if(o.points.length&&same(q,o.points.at(-1)))continue;
        o.points.push(q);
      }
      if(o.points.length<min)return;
      if(typeof t.name==="string")o.name=t.name.replace(/[\u0000-\u001f]/g," ").trim().slice(0,52)||o.name;
      o.on=t.on!==false;o.label=t.label===true;
      o.smooth=t.smooth!==false;
      if(Array.isArray(t.corners)&&t.corners.length<=nodes)
        o.corners=[...new Set(t.corners.filter(i=>Number.isInteger(i)&&i>0&&i<o.points.length-1))].sort((a,b)=>a-b);
      o.width=numIn(t.width,.6,7,o.width);
      if(typeof t.color==="string"&&/^#[a-f0-9]{6}$/i.test(t.color))o.color=t.color;
      // Sparse Bézier controls keep the untouched side of a cut identical.
      // [node index, incoming control, outgoing control, was a corner]
      if(Array.isArray(t.guides)){
        const seen=new Set(),valid=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&
          p[0]>=0&&p[0]<=w&&p[1]>=0&&p[1]<=h;
        for(const g of t.guides.slice(0,o.points.length)){
          if(!Array.isArray(g))continue;
          const [i,a,b,corner]=g;
          if(!Number.isInteger(i)||i<0||i>=o.points.length||seen.has(i))continue;
          const u=i&&valid(a)?point(...a):null,v=i+1<o.points.length&&valid(b)?point(...b):null;
          if(u||v){seen.add(i);(o.guides??=[]).push([i,u,v,corner===true]);}
        }
      }
      if(o.kind==="rail"&&Array.isArray(t.stationNodes)&&t.stationNodes.length<=nodes){
        const indices=[...new Set(t.stationNodes.filter(j=>Number.isInteger(j)&&j>=0&&j<o.points.length))].sort((a,b)=>a-b);
        if(indices.length)o.stationNodes=indices;
      }
      routeStyle.restore(o,t);
      count+=o.points.length;ids.add(o.id);return o;
    }
    if(Array.isArray(data?.items))for(const t of data.items.slice(0,max)){
      const item=clean(t,2);if(item)items.push(item);
    }
    const draft=items.length<max?clean(data?.draft,0)||null:null;
    const chance=data?.neighborChance;
    const neighborChance=Number.isFinite(chance)&&chance>=0&&chance<=100?Math.round(chance):40;
    return {items,draft,neighborChance,visible:data?.visible!==false,snap:data?.snap!==false,separate:data?.separate!==false,hierarchy:data?.hierarchy!==false,stations:data?.stations!==false,roadEnds:data?.roadEnds!==false};
  }
  function length(points){
    let sum=0;
    for(let i=1;i<points.length;i++)sum+=Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]);
    return sum;
  }
  // Interpolate the actual survey points. A centripetal Catmull–Rom
  // tangent gives short segments less leverage next to long segments.
  // Convert each span to a cubic Bézier so the SVG stays editable.
  const cache=new WeakMap();
  function handle(origin,to,other,corner){
    const dx=to[0]-origin[0],dy=to[1]-origin[1];
    let tx=dx,ty=dy;
    if(other&&!corner){
      const ax=origin[0]-other[0],ay=origin[1]-other[1];
      const t=Math.sqrt(Math.hypot(dx,dy)),s=Math.sqrt(Math.hypot(ax,ay));
      if(t&&s){
        const a=t*t/(s*(s+t)),b=s/(s+t);
        tx=ax*a+dx*b;ty=ay*a+dy*b;
      }
    }
    // Limit both axes together at the map edge, preserving the tangent.
    let f=1/3;
    if(tx)f=Math.min(f,((tx<0?0:w)-origin[0])/tx);
    if(ty)f=Math.min(f,((ty<0?0:h)-origin[1])/ty);
    return point(origin[0]+tx*f,origin[1]+ty*f);
  }
  const mid=(p,q)=>[(p[0]+q[0])/2,(p[1]+q[1])/2];
  // Keep the original segment number on each sample for hit testing.
  // Stop when both control points are within .012 map units of the chord.
  function flatten(a,b,c,d,j,samples,times,depth=0,t=0,dt=1){
    const dx=d[0]-a[0],dy=d[1]-a[1];
    const cross=p=>Math.abs((p[1]-a[1])*dx-(p[0]-a[0])*dy);
    if(depth===8||Math.max(cross(b),cross(c))<=.012*Math.hypot(dx,dy)){
      samples.push([d[0],d[1],j]);times.push(t+dt);return;
    }
    const ab=mid(a,b),bc=mid(b,c),cd=mid(c,d);
    const l=mid(ab,bc),r=mid(bc,cd),m=mid(l,r);
    flatten(a,ab,l,m,j,samples,times,depth+1,t,dt/2);flatten(m,r,cd,d,j,samples,times,depth+1,t+dt/2,dt/2);
  }
  function track(o){
    const pts=o.points,prev=cache.get(o);
    if(prev&&prev.size===pts.length)return prev;
    const cuts=new Set(o.corners),samples=[],path=[],controls=[],times=[0];
    const guides=new Map(o.guides?.map(g=>[g[0],g]));
    if(pts.length){path.push("M"+pts[0].join(" "));samples.push([...pts[0],0]);}
    for(let j=1;j<pts.length;j++){
      const a=pts[j-1],d=pts[j];
      if(o.smooth&&(pts.length>2||guides.size)){
        const b=guides.get(j-1)?.[2]||handle(a,d,pts[j-2],cuts.has(j-1));
        const c=guides.get(j)?.[1]||handle(d,a,pts[j+1],cuts.has(j));
        controls[j]=[b,c];
        path.push("C"+b.join(" ")+" "+c.join(" ")+" "+d.join(" "));
        flatten(a,b,c,d,j,samples,times);
      }else{
        path.push("L"+d.join(" "));samples.push([...d,j]);times.push(1);
      }
    }
    const result={size:pts.length,d:path.join(""),samples,controls,times,length:length(samples)};
    cache.set(o,result);return result;
  }
  function preview(o,target){
    const last=o.points.at(-1);
    if(!last||same(last,target))return "";
    const start="M"+last.join(" ");
    if(!o.smooth||o.points.length<2)return start+"L"+target.join(" ");
    const a=handle(last,target,o.points.at(-2)),b=handle(target,last);
    return start+"C"+a.join(" ")+" "+b.join(" ")+" "+target.join(" ");
  }
  const km=o=>track(o).length*kmStep();
  const distance=v=>v>0&&v<1?Math.round(v*1000)+" m":v.toLocaleString("zh-CN",{maximumFractionDigits:1})+" km";
  function project(p,a,b){
    const dx=b[0]-a[0],dy=b[1]-a[1],t=clamp(((p.x-a[0])*dx+(p.y-a[1])*dy)/(dx*dx+dy*dy||1),0,1);
    const x=a[0]+dx*t,y=a[1]+dy*t;
    return {d:Math.hypot(x-p.x,y-p.y),pt:point(x,y)};
  }
  function draw(o,u,detail=null,name=""){
    if(o.points.length<2)return "";
    const {factor,alpha}=routeStyle.appearance(o,detail);
    u*=factor;
    const {d,samples,length:span}=track(o),c=o.color,width=o.width*u;
    let lines=routeStyle.strokes(o,d,u);
    if(o.works?.length){
      const simplify=detail&&!detail.print&&!detail.showWorks&&detail.stage<2&&detail.focus!==o.id;
      const ix=simplify&&routeWorks.index(o);
      for(const r of o.works){
        if(simplify&&(ix.offsetAt(r.to)-ix.offsetAt(r.from))*detail.k<(detail.stage?8:18))continue;
        lines+=routeStyle.work(o,r,u);
      }
    }
    if(o.label)lines+=name;
    return '<g fill="none" stroke-linejoin="round" stroke-linecap="round" data-route="'+o.id+'"'+(alpha<1?' opacity="'+alpha+'"':"")+' data-kind="'+o.kind+'" data-grade="'+(o.grade||o.kind)+'"><title>'+esc(o.name)+'</title>'+lines+'</g>';
  }
  function markup(items,u=placeArt.unit(),overlay="",shields=null,detail=null,prepared=null){
    const visible=items.filter(o=>o.on);
    if(!visible.length&&!overlay)return "";
    const signs=prepared||routeSymbols.layout(visible,u,detail,shields);
    const body=visible.map(o=>draw(o,u,detail,signs.titles.get(o))).join("")+overlay+signs.code;
    return body?'<g id="transport-network" fill="none" stroke-linecap="round" stroke-linejoin="round">'+body+'</g>':"";
  }
  return {read,fresh,kinds,handle,point,same,km,distance,track,preview,project,markup,draw,max,nodes,total};
})();
