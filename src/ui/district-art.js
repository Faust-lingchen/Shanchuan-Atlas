// Rendering deliberately reads, but never writes, physical terrain arrays.
const districtArt=(()=>{
  const fmt=placeArt.fmt,esc=s=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
  const svg=body=>'<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'">'+body+'</svg>';
  function palette(items,style){
    const base=districtData.styles[style.skin],out=[rgb(base[3])];
    for(const o of items){
      const f=style.opacity/100;
      out[o.id]=rgb(o.color).map((v,k)=>{
        if(style.skin==="paper")return 255;
        if(style.skin==="vintage")v=.68*v+.32*[239,218,177][k];
        return Math.round(f*v+(1-f)*out[0][k]);
      });
    }
    return out;
  }
  function surface(items,grid,style,ctx,raw=false,rect){
    const {x0,y0,x1,y1}=rect||{x0:0,y0:0,x1:w,y1:h};
    const g=ctx.createImageData(x1-x0,y1-y0),a=g.data,{root}=districtData.graph(items);
    const water=rgb(style.sea),colors=raw?[]:palette(items,style);
    if(raw)for(const o of items)colors[o.id]=rgb(o.color);
    const terrain=!raw&&style.skin==="relief";
    for(let y=y0,p=0;y<y1;y++)for(let i=y*w+x0,end=y*w+x1;i<end;i++,p+=4){
      const id=grid?.[i]||0;
      if(raw&&(!id||!mask[i]))continue;
      const c=mask[i]?colors[raw||style.subs?id:root[id]||0]:water;
      const l=terrain&&mask[i]?(model.shade[i]-128)*.84:0;
      for(let k=0;k<3;k++)a[p+k]=c[k]+l;
      a[p+3]=255;
    }
    ctx.putImageData(g,x0,y0);
  }
  // Two chamfer passes find an interior anchor in the broadest component of
  // each district, even for concave outlines, archipelagos and enclaves.
  function anchors(a){
    const dist=new Uint16Array(a.length),points=new Map();
    for(let i=0;i<a.length;i++){
      const id=a[i];if(!id)continue;
      dist[i]=Math.min(i%w&&a[i-1]===id?dist[i-1]+1:1,i>=w&&a[i-w]===id?dist[i-w]+1:1);
    }
    for(let i=a.length-1;i>=0;i--){
      const id=a[i];if(!id)continue;
      const x=i%w;
      const r=dist[i]=Math.min(dist[i],x<w-1&&a[i+1]===id?dist[i+1]+1:1,i<a.length-w&&a[i+w]===id?dist[i+w]+1:1);
      if((points.get(id)?.r||0)<r)points.set(id,{x:x+.5,y:Math.floor(i/w)+.5,r});
    }
    return points;
  }
  // Match the five-point filter on national boundaries. Opposite rings
  // use the same vertices in reverse order. At a junction the filter
  // stops, so a neighbouring coastline cannot pull a border inland.
  function ringPath(r,cell,stride){
    const size=r.length,x=i=>r[i]%stride,y=i=>(r[i]/stride)|0;
    const pin=new Uint8Array(size);
    for(let i=0;i<size;i++){
      const X=x(i),Y=y(i),a=cell(X-1,Y-1),b=cell(X,Y-1),c=cell(X,Y),d=cell(X-1,Y);
      pin[i]=(a!==b)+(b!==c)+(c!==d)+(d!==a)>2;
    }
    function filtered(i,coord){
      if(pin[i]||size<=4)return 2*coord(i);
      const l=(i+size-1)%size,t=(i+1)%size;
      return (coord(pin[l]?l:(l+size-1)%size)+4*coord(l)+6*coord(i)+
        4*coord(t)+coord(pin[t]?t:(t+1)%size))/8;
    }
    const px=new Float64Array(size),py=new Float64Array(size);
    for(let i=0;i<size;i++){px[i]=filtered(i,x);py[i]=filtered(i,y);}
    const half=(i,j)=>(px[i]+px[j])/2+" "+(py[i]+py[j])/2;
    let path="M"+half(size-1,0),skip=false;
    for(let i=0;i<size;i++){
      const p=(i+size-1)%size,n=(i+1)%size;
      if(px[p]+px[n]===2*px[i]&&py[p]+py[n]===2*py[i]){skip=true;continue;}
      if(skip)path+="L"+half(p,i);
      const center=px[i]+" "+py[i];
      path+=pin[i]?"L"+center+"L"+half(i,n):"Q"+center+" "+half(i,n);
      skip=false;
    }
    return path+"Z";
  }
  const contours=(a,budget)=>traceZones(a,w,h,budget,ringPath);
  function shapes(items,grid,style){
    if(!items.length)return {anchors:new Map(),zones:new Map(),borders:null,warning:false};
    const {root}=districtData.graph(items),split=style.subs&&items.some(t=>t.parent);
    const a=new Uint16Array(grid.length);
    for(let i=0;i<a.length;i++)if(mask[i])a[i]=split?grid[i]:root[grid[i]];
    const positions=anchors(a);
    const budget={edges:1600000};
    try{
      const zones=contours(a,budget);
      const borders=districtBorders.trace(a,mask,w,h,items,root);
      return {anchors:positions,zones,borders,warning:false};
    }catch(err){
      if(err.message!=="density")throw err;
      return {anchors:positions,zones:new Map(),borders:null,warning:true};
    }
  }
  function draw(items,style,shape){
    const faces=[],u=placeArt.unit(),colors=palette(items,style),boxes=[];
    const pos=shape.anchors;
    let labels="";
    const ordered=items.slice().sort((a,b)=>(pos.get(b.id)?.r||0)-(pos.get(a.id)?.r||0));
    for(const o of ordered){
      const id=o.id,path=shape.zones.get(id),q=pos.get(id);
      if(path)faces.push('<path data-district="'+id+'" fill="rgb('+colors[id].join(',')+')" fill-rule="evenodd" d="'+path+'"><title>'+esc(o.name)+'</title></path>');
      if(!style.labels||!q||q.r<u*5)continue;
      const alias=style.bilingual?o.alias:"";
      const fs=fmt(clamp(q.r*.39,(o.parent?11:13)*u,(o.parent?17:24)*u));
      const half=Math.max(Array.from(o.name).length*.55,alias.length*.29)*fs;
      const box={cx:q.x,cy:q.y,rx:half+u*3,ry:fs*(alias?1.08:.65)};
      if(half>q.r*3.8||q.x<half||q.x+half>w||q.y<box.ry||q.y+box.ry>h||
        boxes.some(b=>Math.abs(b.cx-q.x)<b.rx+box.rx&&Math.abs(b.cy-q.y)<b.ry+box.ry))continue;
      boxes.push(box);
      labels+='<text x="'+q.x+'" y="'+fmt(q.y+fs*(alias?.02:.34))+'" font-size="'+fs+'" letter-spacing="'+fmt(fs*.08)+'">'+esc(o.name)+
        (alias?'<tspan x="'+q.x+'" dy="'+fmt(fs*.82)+'" font-size="'+fmt(fs*.66)+'" letter-spacing="0">'+esc(alias)+'</tspan>':"")+'</text>';
    }
    // Round caps and the contrast casing can extend past the last land
    // vertex. Clip only the strokes, keeping labels free of this mask.
    const lines=districtBorders.draw(shape.borders,style,u);
    const clipped=lines?'<defs><clipPath id="da-land-clip"><path id="da-land-shape" d="'+(shape.land??=coastlineClip())+
      '"/></clipPath></defs><g clip-path="url(#da-land-clip)">'+lines+'</g>':"";
    const ink=clipped+
      '<g id="district-labels" text-anchor="middle" fill="#28343a" stroke="#fffaf0" stroke-opacity=".85" stroke-width="'+fmt(3*u)+'" paint-order="stroke" font-family="Times New Roman,SimSun,serif" font-weight="bold">'+labels+'</g>';
    return {boxes,ink,clipped:!!lines,faces:'<g id="district-fills" transform="scale(.5)">'+faces.join("")+'</g>'};
  }
  return {draw,surface,shapes,svg,esc,palette,contours};
})();
