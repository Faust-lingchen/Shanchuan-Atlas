// The same measured text and order feed the stage, vector sheet and PNG bands.
// Selection decoration never enters the saved artwork.
const placeSheet=(()=>{
  const A=placeArt,keys=Object.keys(A.groups).filter(id=>!id.endsWith("Overlay"));
  const overlay=id=>keys.includes(id)?$("place-"+id):$(id);
  const wrap=body=>'<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'">'+body+'</svg>';
  const state=()=>studio.places;
  const stack=()=>state().stack;
  const layer=id=>stack().find(l=>l.id===id);
  const group=o=>A.types[o.kind][1];
  const enabled=l=>l.on&&l.opacity>0;
  const visible=o=>state().visible&&o.on&&o.min<=zoom&&enabled(layer(group(o)));
  const active=()=>!!model&&!["mask","source"].includes(tab);
  let boxes=[],lastZoom=1;
  function load(data){
    const list=Array.isArray(data?.items)?data.items.slice(0,1500):[];
    studio.places={visible:data?.visible!==false,stack:A.newStack(data?.stack),presets:placeFiles.presets(data?.presets),items:list.filter(o=>
      Number.isFinite(o?.x)&&Number.isFinite(o?.y)&&typeof o.name==="string"&&o.name.trim()).map(A.make)};
    keys.forEach(id=>{
      if(overlay(id))return;
      const el=document.createElement("div");
      el.id="place-"+id;el.className="placeOverlay";el.setAttribute("aria-hidden","true");paper.append(el);
    });
    clear();applyStack();
  }
  function allowed(id){
    if(!studio?.places)return true;
    return enabled(layer(id));
  }
  function applyStack(){
    stack().forEach((l,i)=>{
      const el=overlay(l.id);
      el.style.zIndex=stack().length-i;
      el.style.opacity=l.on?l.opacity/100:0;
      el.style.mixBlendMode=l.blend;
    });
  }
  function clear(){
    boxes=[];
    for(const id of keys)overlay(id)?.replaceChildren();
    $("pnHandles").replaceChildren();
  }
  function obstacles(mode,geo){
    const taken=mode==="political"?[...districts.boxes()]:[];let visit;
    if(mode==="topo"&&geo){
      const vector=geo.vector;
      if(!vector||labelLayerOn())for(const l of geo.labels){
        for(const g of l.glyphs)taken.push({cx:g.x,cy:g.y,rx:geo.size*.4,ry:geo.size*.64});
      }
      if(!vector||studio.layers.some(l=>l.id==="contour-lines"&&enabled(l)))visit=geo.room?.visit;
    }else if(mode==="temp"&&enabled(layer("isothermOverlay"))&&$("isoVisible").checked){
      const art=mapGuides.thermalArt();
      if(art){
        for(const l of art.placed)taken.push({cx:l.tx,cy:l.ty,rx:l.half,ry:l.half});
        visit=art.room.visit;
      }
    }
    if($("barOn").checked){
      const u=Math.min(w/1100,h/400),span=scaleSize(134*u).span;
      taken.push({cx:span/2+30*u,cy:h-34*u,rx:span/2+17*u,ry:24*u});
    }
    return {taken,visit};
  }
  function layout(mode,geo,print=false,include=null){
    if(!state().visible||!state().items.length)return [];
    const {taken,visit}=obstacles(mode,geo),positions=[];
    const items=state().items;
    const sorted=items.map((o,i)=>({o,i})).filter(({o})=>visible(o)&&o.name.trim()&&
      (mode!=="political"||!print&&pane==="places"||districts.showPlace(o))&&(!include||include(o)));
    sorted.sort((a,b)=>Number(b.o.manual)-Number(a.o.manual)||b.o.size-a.o.size);
    for(const {o} of sorted)if(A.point(o.kind)&&o.symbol!=="none"){
      const r=o.size*A.unit()*.4;taken.push({cx:o.x,cy:o.y,rx:r,ry:r});
    }
    for(const {o,i} of sorted){
      const m=A.place(A.measure(o),taken,visit);
      m.id=i;positions.push(m);taken.push(m);
      if(A.point(o.kind))taken.push({cx:o.x,cy:o.y,rx:m.size*.45,ry:m.size*.45});
    }
    return positions.sort((a,b)=>a.id-b.id);
  }
  function layerCode(l,positions){
    return positions.filter(m=>group(m.o)===l.id).map(m=>A.art(m,m.id)).join("");
  }
  function markup(positions){
    let body="";
    for(const l of [...stack()].reverse()){
      if(!keys.includes(l.id)||!enabled(l))continue;
      const code=layerCode(l,positions);
      if(code)body+='<g id="names-'+l.id+'" opacity="'+l.opacity/100+'" style="mix-blend-mode:'+l.blend+'">'+code+'</g>';
    }
    return body?'<g id="place-names">'+body+'</g>':"";
  }
  function atlas(geo,d){
    if(d.cfg.topoLines&&!geo.room)geo.room=contourIndex(d,geo.paths);
    return markup(layout("topo",{...geo,vector:true}));
  }
  function refresh(){
    if(!studio?.places)return;
    if(!active()||!state().items.length||!state().visible){clear();return;}
    let geo;
    if(tab==="topo"){
      const vector=!svgBox.hidden,d=vector?fittedData():topoData();
      geo={...isoDrawing(d,true),vector};
      if(d.cfg.topoLines&&!geo.room)geo.room=previewMarks?.room||contourIndex(d,geo.paths);
    }
    boxes=layout(tab,geo);lastZoom=zoom;
    for(const id of keys){
      const code=layerCode(layer(id),boxes);
      overlay(id).innerHTML=code?wrap(code):"";
    }
    places.handles();
  }
  function rescale(){
    if(!studio?.places||!model||!state().items.length)return;
    if(state().items.some(o=>(o.min<=zoom)!==(o.min<=lastZoom))){
      refresh();if(pane==="places")places.instruction();
    }
    else places.handles();
  }
  function pick(p){
    for(const l of stack()){
      if(l.locked||!keys.includes(l.id))continue;
      for(let j=boxes.length-1;j>=0;j--){
        const m=boxes[j],o=m.o;
        if(group(o)!==l.id)continue;
        if(A.point(o.kind)&&Math.hypot(p.x-o.x,p.y-o.y)<Math.max(m.size*.42,6*p.k))return {m,part:"anchor"};
        if(Math.abs(p.x-m.cx)<m.rx+3*p.k&&Math.abs(p.y-m.cy)<m.ry+3*p.k)return {m,part:"label"};
      }
    }
  }
  function svg(){
    if(!boxes.length)return hint("当前视图没有可见地名。请检查图层和显示层级。");
    download(new Blob([wrap(markup(boxes))],{type:"image/svg+xml;charset=utf-8"}),"names.svg");
  }
  function capture(guides,flowCode,mode=tab){
    const labels=mode==="political"?layout(mode,null,true):mode===tab?boxes:layout(mode);
    const result=[];
    const lines=routes.svg(mode==="political");
    if(lines)result.push({svg:lines,blend:"normal",clip:false,opacity:1});
    if(mode==="political")result.push({svg:districts.ink(),blend:"normal",clip:false,opacity:1});
    for(const l of [...stack()].reverse()){
      if(!enabled(l))continue;
      const body=keys.includes(l.id)?layerCode(l,labels):"";
      const svg=body?wrap(body):l.id==="flowOverlay"?flowCode:guides.parts[l.id];
      if(svg)result.push({svg,opacity:l.opacity/100,blend:l.blend,clip:!body});
    }
    return result;
  }
  return {allowed,load,clear,refresh,rescale,svg,atlas,applyStack,active,pick,capture,layer,group,visible,political:include=>markup(layout("political",null,true,include)),markup:()=>markup(boxes),boxes:()=>boxes};
})();
