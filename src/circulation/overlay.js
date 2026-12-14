// Cartographic overlays. Only small display settings enter the project document.
const circulation=(()=>{
  const layer=$("flowOverlay"),open=$("flowOpen"),state=$("flowState"),point=$("flowPoint");
  const ocean=$("flowOcean"),air=$("flowWind"),motion=$("flowPlay"),period=$("flowSeason");
  const defaults={turn:0,terrain:85,density:100};
  const controls={turn:$("flowTurn"),terrain:$("flowRelief"),density:$("flowDensity")};
  const directions=["北","东北","东","东南","南","西南","西","西北"];
  const colors={warm:"#ff946d",cold:"#67ceff",neutral:"#6be1c8",wind:"#fffdf4"};
  const enabled=()=>air.checked||ocean.checked;
  const eligible=()=>model&&["topo","biome","rain","relief","elev","climate","temp"].includes(tab);
  const visible=()=>!!(enabled()&&eligible());
  let task=null,source=null,result=null,key="",timer=0,coast=null,markup="",previous=[true,true];
  let drawnMode="";
  function settings(){
    const out={ocean:ocean.checked,wind:air.checked,play:motion.checked,season:period.value};
    for(const [name,el] of Object.entries(controls))out[name]=+el.value;
    return out;
  }
  function labels(){
    for(const [name,el] of Object.entries(controls)){
      el.previousElementSibling.textContent=(name==="turn"&&+el.value>0?"+":"")+el.value+(name==="turn"?"°":"%");
    }
    open.setAttribute("aria-pressed",String(visible()));
    open.title=visible()?"隐藏洋流与风向":"显示环流并打开模拟面板";
    $("flowKey").classList.toggle("no-sea",!ocean.checked);
    $("flowKey").classList.toggle("no-air",!air.checked);
    $("flowRefresh").disabled=!model||!enabled();
  }
  function ready(ok){
    $("flowPng").disabled=$("flowSvg").disabled=!ok;
    if(!ok){layer.hidden=true;layer.replaceChildren();markup="";point.textContent="指向地图查看局部流向和相对强度";}
  }
  function invalidate(){
    clearTimeout(timer);task?.terminate();task=null;
    key="";source=null;result=null;coast=null;ready(false);labels();
  }
  function load(data){
    invalidate();
    ocean.checked=data?.ocean===true;air.checked=data?.wind===true;
    motion.checked=data?.play===true;
    previous=[true,true];
    period.value=["map","0","1","-1"].includes(data?.season)?data.season:"map";
    for(const [name,el] of Object.entries(controls)){
      el.value=numIn(data?.[name],+el.min,+el.max,defaults[name]);
    }
    labels();
  }
  const fmt=x=>Number(x.toFixed(2));
  function svgGroup(paths,wind){
    const unit=Math.max(w,h)/1514;
    const groups={};
    for(const path of paths){
      const pts=path.points,kind=wind?"wind":path.kind;
      const tier=wind?(path.speed>.76?2:path.speed>.36?1:0):
        (path.speed>1.18?3:path.speed>.72?2:path.speed>.39?1:0);
      const id=kind+"-"+tier;
      const group=groups[id]??={kind,lines:[],heads:[]};
      // Arrow tangents use only points belonging to the same thermal segment.
      const steps=wind?1:pts.length<9?0:Math.max(1,Math.round((pts.length-1)/40));
      group.lines.push("M"+pts.map(([x,y])=>fmt(x)+" "+fmt(y)).join("L"));
      for(let i=0;i<steps;i++){
        const at=Math.min(pts.length-1,Math.max(2,Math.round((i+(wind ? .91:.61))*pts.length/steps)));
        const [x,y]=pts[at],[x0,y0]=pts[at-2];
        const len=Math.hypot(x-x0,y-y0)||1;
        const a=(wind?7.4:8.3+tier*1.15)*unit/len,dx=(x-x0)*a,dy=(y-y0)*a;
        const wing=wind ? .46:.48;
        group.heads.push("M"+fmt(x-dx-dy*wing)+" "+fmt(y-dy+dx*wing)+"L"+fmt(x)+" "+fmt(y)+"L"+fmt(x-dx+dy*wing)+" "+fmt(y-dy-dx*wing));
      }
    }
    const startGroup='<g id="'+(wind?"wind-vectors":"surface-currents")+'" fill="none" stroke-linecap="round" stroke-linejoin="round"'+(wind?'':' clip-path="url(#flow-sea)"')+'>';
    let casing="",out="";
    for(const [id,g] of Object.entries(groups)){
      const tier=Number(id.slice(-1)),thick=wind?1.45+tier*.22:[1.55,2.2,3.05,4.65][tier];
      const d=g.lines.join(""),tips=g.heads.join("");
      const weight=fmt(thick*unit),edge=fmt((thick+(wind?2.2:2.15))*unit);
      casing+='<path stroke-width="'+edge+'" d="'+d+tips+'"/>';
      out+='<g id="flow-'+id+'" stroke="'+colors[g.kind]+'" stroke-width="'+weight+'">'+
        '<path d="'+d+'" opacity="'+(wind ? .82:.96)+'"/>'+
        '<path d="'+tips+'" stroke-width="'+fmt((thick+.7)*unit)+'"/>'+
        '<path class="flowPulse" d="'+d+'" stroke="'+(wind?"#fbcb6c":"#fff")+'" stroke-dasharray="'+fmt(unit*4)+' '+fmt(unit*32)+'" stroke-width="'+fmt(unit*(thick+.7))+'" opacity="0"/></g>';
    }
    // All outlines go behind all colours, including the rounded split points.
    return startGroup+'<g stroke="#082233" opacity="'+(wind ? .58:.65)+'">'+casing+'</g>'+out+'</g>';
  }
  function paint(){
    if(!visible()||!result)return;
    const mode=Number(air.checked)+2*Number(ocean.checked);
    if(markup&&drawnMode===mode)return;
    drawnMode=mode;
    let defs="";
    if(ocean.checked){
      coast??="M0 0H"+w+"V"+h+"H0Z"+coastlineClip();
      defs='<defs><clipPath id="flow-sea"><path clip-rule="evenodd" d="'+coast+'"/></clipPath></defs>';
    }
    const start='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'" width="'+w+'" height="'+h+'"><title>山川图志 · 洋流与风向</title>';
    // On combined views, keep the wind glyphs clear of nearby ocean arrows.
    let windPaths=result.wind;
    if(ocean.checked&&air.checked){
      const minDist=(Math.max(w,h)/1514*11)**2, samples=[];
      for(const r of result.ocean)for(let i=0;i<r.points.length;i+=2)samples.push(r.points[i]);
      windPaths=windPaths.filter(r=>!r.points.some(([x,y],i)=>i%2===0&&samples.some(([a,b])=>(a-x)**2+(b-y)**2<minDist)));
    }
    const countPaths=(air.checked?windPaths.length:0)+(ocean.checked?result.ocean.length:0);
    if(!countPaths){
      ready(false);
      state.textContent="当前图幅没有可绘制的流线。请检查外海范围或开启风向。";
      return;
    }
    const paths=defs+(ocean.checked?svgGroup(result.ocean,false):"")+(air.checked?svgGroup(windPaths,true):"");
    markup=start+paths.replace(/<path class="flowPulse"[^>]*\/>/g,"")+"</svg>";
    layer.innerHTML=start+paths+"</svg>";
    layer.style.setProperty("--drift",String(-36*Math.max(w,h)/1514));
    layer.classList.toggle("playing",motion.checked);
    layer.hidden=false;ready(true);
    const season=+result.season===1?"七月":+result.season===-1?"一月":"年平均";
    const count=[season];
    if(ocean.checked)count.push(result.ocean.length?"洋流 "+result.ocean.length+" 段":"无可绘制海流");
    if(air.checked)count.push("风向 "+windPaths.length+" 组");
    state.textContent=count.join("　·　");
    probe(null);
  }
  function parameters(climate){
    const opt=settings();
    return {lat:climate.lat??+$("lat").value,season:opt.season==="map"?climate.season??0:+opt.season,
      monsoon:+$("monsoon").value,current:climate.current??0,turn:opt.turn,terrain:opt.terrain,density:opt.density};
  }
  function install(data,params){
    invalidate();source=model;key=JSON.stringify(params);result={...data,season:params.season};
  }
  function sync(delay=0){
    labels();
    if(!visible()){
      if(task||timer)invalidate();else ready(false);
      state.textContent=!model?"先生成或载入地图。":!eligible()?"当前视图暂不显示环流。":"开启洋流或风向后自动计算。";
      return;
    }
    const params=parameters(model.climate||{});
    const signature=JSON.stringify(params);
    if(source===model&&key===signature){
      if(result)paint();
      return;
    }
    invalidate();source=model;key=signature;
    state.textContent="正在计算近地风与表层洋流…";
    const fail=()=>{
      invalidate();
      state.textContent="环流计算未完成，请点击重新计算。";
    };
    timer=setTimeout(()=>{
      timer=0;
      if(!visible()||source!==model)return;
      const url=URL.createObjectURL(new Blob([$("flowEngine").textContent],{type:"text/javascript"}));
      try{
        const job=task=new Worker(url);
        job.onmessage=({data})=>{
          if(task!==job||source!==model)return;
          task=null;job.terminate();result={...data,season:params.season};
          paint();
        };
        job.onerror=()=>{if(task===job)fail();};
        job.postMessage({mask:model.mask,meters:model.meters,w,h,...params});
      }catch{fail();}finally{URL.revokeObjectURL(url);}
    },delay);
  }
  function probe(p){
    if(layer.hidden||!result||$("simulation").hidden)return;
    if(!p){point.textContent="指向地图查看局部流向和相对强度";return;}
    const description=[];
    for(const wind of [true,false]){
      if(!(wind?air:ocean).checked)continue;
      const v=sampleFlow(result.f,p.x+.5,p.y+.5,wind);
      const name=wind?"风":!v?"洋流":v.heat>1?"暖流":v.heat< -1?"寒流":"洋流";
      if(!v){description.push("洋流　陆地或非外海");continue;}
      const bearing=(Math.round(Math.atan2(v.u,-v.v)*180/Math.PI)+360)%360;
      const dir=directions[Math.round(bearing/45)%8];
      description.push(name+"　"+(v.speed<.02?"静稳":"向"+dir+" "+bearing+"°　相对强度 "+v.speed.toFixed(2)));
    }
    const text=description.join("\n");
    if(point.firstChild)point.firstChild.nodeValue=text;
    else point.textContent=text;
  }
  async function raster(code){
    const img=new Image(),url=URL.createObjectURL(new Blob([code],{type:"image/svg+xml;charset=utf-8"}));
    try{img.src=url;await img.decode();return img;}finally{URL.revokeObjectURL(url);}
  }
  async function exportPNG(){
    if(!visible()||!markup||worker)return hint("请等待环流计算完成。");
    try{
      const code=markup,c=document.createElement("canvas");
      c.width=w;c.height=h;
      const b=ctx(c),token=readID;
      // Reserve the same inset as the printed scale, in both vector and raster views.
      const u=Math.min(w/1100,h/400);
      const scaleWidth=$("barOn").checked?scaleSize(134*u).span+28*u:0;
      if(tab==="topo"&&!svgBox.hidden){
        const atlas=atlasSVG(fittedData(),false,1);
        b.drawImage(await raster(atlas),0,0);
      }else{
        b.drawImage(canvas,0,0);if(!lines.hidden)b.drawImage(lines,0,0);
        printScale(b,w,h);
      }
      if(scaleWidth){
        b.beginPath();b.rect(0,0,c.width,c.height);
        b.rect(15*u,c.height-56*u,scaleWidth+2*u,45*u);
        b.clip("evenodd");
      }
      b.drawImage(await raster(code),0,0);
      if(token!==readID)return;
      c.toBlob(blob=>blob?download(blob,"flow-map.png"):hint("图幅过大，导出失败。"));
    }catch(e){console.error(e);hint("环流合成失败，请切换地形视图重试。");}
  }
  for(const el of [ocean,air,period])el.addEventListener("change",()=>{
    if(enabled()&&model&&!eligible())show("relief");
    sync();
  });
  motion.onchange=()=>layer.classList.toggle("playing",motion.checked);
  for(const el of Object.values(controls))el.oninput=()=>sync(140);
  open.addEventListener("click",()=>{
    if(!model)return hint("请先生成或载入地图。");
    if(visible()){
      previous=[ocean.checked,air.checked];ocean.checked=air.checked=false;
    }else{
      if(branch.length||stroke||drawing)return hint("请先完成当前绘制。");
      if(!enabled())[ocean.checked,air.checked]=previous;
      switchPane("simulation");
      if(!eligible())show("relief");
    }
    sync();queueSave();
  });
  $("flowRefresh").onclick=()=>{invalidate();sync();};
  $("flowReset").onclick=()=>{
    const chosen={ocean:ocean.checked,wind:air.checked};
    load(chosen);sync();queueSave();
  };
  $("flowSvg").onclick=()=>{if(markup)download(new Blob([markup],{type:"image/svg+xml;charset=utf-8"}),"circulation.svg");};
  $("flowPng").onclick=exportPNG;
  stage.addEventListener("pointerleave",()=>probe(null));
  return {sync,load,settings,invalidate,parameters,install,visible,exportPNG,probe};
})();

