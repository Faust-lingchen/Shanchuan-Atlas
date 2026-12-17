// Both preview and exports use the same map-space typography. Manual entries
// contain geometry only. Text always comes from the owning district.
const districtType=(()=>{
  const {fmt,esc}=placeArt,max=8;
  const canvasText=document.createElement("canvas").getContext("2d");
  function clean(p){
    return {x:fmt(clamp(p.x,0,w)),y:fmt(clamp(p.y,0,h)),
      size:fmt(numIn(p.size,6,80,19)),gap:fmt(numIn(p.gap,0,200,10)),
      angle:fmt(numIn(p.angle,-90,90,0)),bend:fmt(numIn(p.bend,-45,45,0)),locked:p.locked===true};
  }
  const read=a=>Array.isArray(a)?a.slice(0,max).filter(p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y)).map(clean):[];
  const level=o=>o.parent?"province":"country";
  const font=(o,s)=>districtLayers.fonts[s.layers[level(o)].font];
  const weight=o=>o.parent?600:700;
  const tint=o=>o.parent?"#253638":"#1d3037";
  const rotation=a=>a*Math.PI/180;
  const overlap=(a,b)=>Math.abs(a.cx-b.cx)<a.rx+b.rx&&Math.abs(a.cy-b.cy)<a.ry+b.ry;
  const unit=s=>placeArt.unit()/([1,1.2,1.85,2.65,1][s.level]||1);
  const allowed=(o,s)=>s.labels&&(!o.parent||s.subs)&&s.layers[level(o)+"Text"]&&(!s.focus||(o.parent||o.id)===s.focus);
  function anchor(o,shape){
    return (o.parent?shape.anchors:shape.centres).get(o.id);
  }
  function automatic(o,s,q){
    const cfg=s.layers[level(o)],u=unit(s);
    return clean({x:q.x,y:q.y,size:clamp(q.r*(o.parent?.31:.41),(o.parent?10:13)*u,(o.parent?15:25)*u)*cfg.size/100/placeArt.unit(),
      angle:cfg.angle,gap:cfg.gap});
  }
  function width(t,fs,gap){
    return canvasText.measureText(t).width*fs/100+Array.from(t).length*gap;
  }
  // x,y are the midpoint of the chord. Positive bend lifts the midpoint
  // by bend percent of the chord. Store no screen-space pixels.
  function measure(o,p,s){
    canvasText.font=weight(o)+" 100px "+font(o,s);
    const fs=placeArt.unit()*p.size,gap=fs*p.gap/100,alias=s.bilingual?o.alias:"";
    // A widely spaced short primary name must not force the same spacing
    // onto every letter of a longer translation.
    const main=width(o.name,fs,gap),secondary=alias?width(alias,fs*.63,0):0;
    const chars=Array.from(alias||"").length;
    const aliasGap=chars?Math.min(gap,fs*.07,Math.max(0,(main-secondary)/chars)):0;
    const half=Math.max(main,secondary+chars*aliasGap)/2;
    const tall=fs*(alias?1.08:.66),a=rotation(p.angle),cs=Math.cos(a),sn=Math.sin(a);
    const len=2*Math.max(fs,half+fs*.16),lift=p.bend*len/100;
    const dx=len/2+tall*Math.min(.7,Math.abs(p.bend)/40),dy=tall+Math.abs(lift)/2;
    const box={cx:p.x+sn*lift/2,cy:p.y-cs*lift/2,rx:Math.abs(cs)*dx+Math.abs(sn)*dy,ry:Math.abs(sn)*dx+Math.abs(cs)*dy};
    return {id:o.id,p,len,fs,alias,gap,aliasGap,cs,sn,lift,tall,box};
  }
  function world(m,x,y){
    return {x:m.p.x+x*m.cs-y*m.sn,y:m.p.y+x*m.sn+y*m.cs};
  }
  function local(m,p){
    const x=p.x-m.p.x,y=p.y-m.p.y;
    return {x:x*m.cs+y*m.sn,y:y*m.cs-x*m.sn};
  }
  function hit(m,p){
    const {x,y}=local(m,p),t=clamp(2*x/m.len,-1,1);
    return Math.abs(x)<=m.len/2+4*p.k&&Math.abs(y+m.lift*(1-t*t))<=m.tall+4*p.k;
  }
  function path(m,offset=0){
    return "M"+fmt(-m.len/2)+" "+fmt(offset)+" Q0 "+fmt(offset-2*m.lift)+" "+fmt(m.len/2)+" "+fmt(offset);
  }
  const transform=m=>"translate("+fmt(m.p.x)+" "+fmt(m.p.y)+") rotate("+fmt(m.p.angle)+")";
  function draw(o,m,s,key){
    const {fs,alias,p,gap}=m;
    // SVG includes the trailing letter spacing in the advance. Offset by
    // half of it to centre the ink. The guide follows a quadratic with
    // endpoint slope 4*lift/len, so its arc length is longer than the chord.
    const slope=4*Math.abs(m.lift)/m.len;
    const length=slope?m.len*(Math.hypot(1,slope)+Math.asinh(slope)/slope)/2:m.len;
    let body="";
    for(const [i,t] of [o.name,alias].entries()){
      if(!t)continue;
      const spacing=i?m.aliasGap:gap,shift=spacing/2;
      const offset=fs*(i?.84:alias?.02:.34),ref=key+"-arc-"+i;
      if(p.bend)body+='<defs><path id="'+ref+'" d="'+path(m,offset)+'"/></defs>';
      body+='<text data-owner="'+o.id+'" data-copy="'+m.index+'" font-size="'+fmt(i?fs*.63:fs)+'" letter-spacing="'+fmt(spacing)+'"'+
        (p.bend?'><textPath href="#'+ref+'" startOffset="'+fmt(50+100*shift/length)+'%">'+esc(t)+'</textPath>':' x="'+fmt(shift)+'" y="'+fmt(offset)+'">'+esc(t))+'</text>';
    }
    return '<g id="'+key+'" transform="'+transform(m)+'" font-family="'+font(o,s)+'" fill="'+tint(o)+'" font-weight="'+weight(o)+'" stroke-width="'+fmt(Math.min(fs*.18,placeArt.unit()*3.2))+'">'+body+'</g>';
  }
  function layout(items,s,shape){
    const u=unit(s),l=s.layers,names=[[],[]],boxes=[],marks=[];
    const pins=placeRoom.pinBoxes().filter(b=>districtLayers.place(b.o,s));
    pins.push(...routes.markerBoxes(s));
    const ranks=o=>Number(!!o.parent)===Number(l.mode==="local")?0:1;
    const location=o=>!o.parent&&s.subs&&l.mode==="legacy"&&!o.captions?shape.anchors.get(o.id):anchor(o,shape);
    const visible=items.map(o=>districtLayouts.effective(o,s)).filter(o=>allowed(o,s)&&location(o));
    visible.sort((a,b)=>ranks(a)-ranks(b)||location(b).r-location(a).r);
    // Reserve every pinned location before placing any automatic text.
    for(const o of visible)if(o.captions){
      o.captions.forEach((p,index)=>{
        const key="da-type-"+o.id+"-"+index,m={...measure(o,p,s),index,key};
        marks.push(m);boxes.push(m.box);names[+!!o.parent].push(draw(o,m,s,key));
      });
    }
    for(const o of visible){
      if(o.captions)continue;
      const q=location(o);if(q.r<u*5)continue;
      const k=+!!o.parent,id=o.id,cfg=l[level(o)],base=automatic(o,s,q);
      const fs=fmt(base.size*placeArt.unit()),alias=s.bilingual?o.alias:"",spacing=fs*cfg.gap/100;
      const extent=(t,size)=>Array.from(t).reduce((sum,c)=>sum+size*(c.charCodeAt(0)<128?.62:1)+spacing,0)/2;
      const half=Math.max(extent(o.name,fs),extent(alias,fs*.63)),tall=fs*(alias?1.05:.64);
      const sn=Math.abs(Math.sin(rotation(cfg.angle))),cs=Math.abs(Math.cos(rotation(cfg.angle)));
      const rx=half*cs+tall*sn+2*u,ry=half*sn+tall*cs+2*u;
      if(half>q.r*3.8)continue;
      let box,best=Infinity;
      for(const [dx,dy] of [[0,0],[0,.55],[0,-.55],[.55,0],[-.55,0],[.4,.4],[-.4,-.4]]){
        const cx=q.x+dx*q.r,cy=q.y+dy*q.r;
        if(cx<rx||cx+rx>w||cy<ry||cy+ry>h)continue;
        const b={cx,cy,rx,ry};
        if(boxes.some(other=>overlap(other,b)))continue;
        // Keep the name inside its territory and minimise covered city points.
        let cost=0;
        for(const pin of pins)if(overlap(pin,b))cost+=pin.o.kind==="capital"?5:1;
        if(cost<best){box=b;best=cost;}
        if(!cost)break;
      }
      if(!box)continue;
      boxes.push(box);
      const x=fmt(box.cx),y=fmt(box.cy),key="da-type-"+id+"-0";
      marks.push({...measure(o,{...base,x,y},s),box,key,index:0});
      names[k].push('<text id="'+key+'" data-owner="'+id+'" data-copy="0" x="'+x+'" y="'+fmt(box.cy+fs*(alias?.02:.34))+'" font-size="'+fmt(fs)+'" letter-spacing="'+fmt(spacing)+'"'+
        (cfg.angle?' transform="rotate('+cfg.angle+' '+x+' '+y+')"':'')+'>'+esc(o.name)+
        (alias?'<tspan x="'+x+'" dy="'+fmt(fs*.82)+'" font-size="'+fmt(fs*.63)+'">'+esc(alias)+'</tspan>':'')+'</text>');
    }
    const label=(key,k)=>'<g id="'+key+'-labels" font-family="'+districtLayers.fonts[l[key].font]+'" fill="'+(k?'#253638':'#1d3037')+'" font-weight="'+(k?600:700)+'">'+names[k].join("")+'</g>';
    const labels='<g id="district-labels" text-anchor="middle" stroke="#fffaf0" stroke-opacity=".85" stroke-width="'+fmt(2.6*u)+'" paint-order="stroke">'+label("country",0)+label("province",1)+'</g>';
    const placed=new Set(marks.map(m=>m.id));
    const omitted=visible.filter(o=>!placed.has(o.id)).map(o=>({id:o.id,p:automatic(o,s,location(o))}));
    return {boxes,marks,labels,omitted};
  }
  // Fit a quadratic to the perpendicular distance of the freehand samples.
  // Reversing the drawing direction keeps names readable from left to right.
  function fit(o,p,s,trace){
    let a=trace[0],b=trace.at(-1);
    if(b.x<a.x)[a,b]=[b,a];
    const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
    if(length<2)return null;
    let sum=0,norm=0;
    for(const q of trace){
      const x=q.x-a.x,y=q.y-a.y,t=(x*dx+y*dy)/(length*length);
      if(t<=0||t>=1)continue;
      const basis=4*t*(1-t);
      sum+=basis*(x*dy-y*dx)/length;
      norm+=basis*basis;
    }
    const angle=Math.atan2(dy,dx)*180/Math.PI,bend=norm>.001?clamp(sum/norm/length*100,-45,45):0;
    const next={...p,x:(a.x+b.x)/2,y:(a.y+b.y)/2,angle,bend:Math.abs(bend)<1?0:bend,gap:0};
    const plain=measure(o,next,s),n=Math.max(1,Array.from(o.name).length);
    if(length<plain.len)next.size=Math.max(6,p.size*length/plain.len);
    else {
      next.gap=clamp((length-plain.len)*100/(plain.fs*n),0,200);
      const fitted=measure(o,next,s);
      next.size=clamp(next.size*length/fitted.len,6,80);
    }
    return clean(next);
  }
  return {max,read,clean,layout,measure,draw,anchor,automatic,allowed,hit,path,world,local,transform,overlap,fit};
})();
