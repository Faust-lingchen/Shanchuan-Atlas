// Linear map edges, with longitudes unwrapped eastward across the dateline.
// The user-calibrated drawing distance is independent of angular extent.
function wrapLongitude(deg){
  return ((deg+180)%360+360)%360-180;
}
function degreeText(value,latitude,precision=2){
  const abs=Math.abs(value).toFixed(precision);
  return abs+"°"+(+abs===0||(!latitude&&+abs===180)?"":latitude?(value>0?"N":"S"):(value>0?"E":"W"));
}
function geoPoint(x,y,W,H,lat,lon,span,latSpan=84){
  return {lat:lat+latSpan/2-y*latSpan/H,lon:wrapLongitude(lon+(x/W-.5)*span)};
}

const mapGuides=(()=>{
  let cache=null;
  const toggles=["gridOn","gridLabels","isoVisible","isoLabels","isoSmooth","isoLeaders","isoProbe"];
  const selects=["gridStep","isoInterval","isoBase"];
  const edges=["latN","latS","lonW","lonE"];
  const degrees=(a,b)=>b>a?b-a:b+360-a;
  const neat=x=>+x.toFixed(8);
  const compact=x=>+x.toFixed(3);
  const displayEdge=k=>k.startsWith("lon")&&!$("lonSpan").value?compact(range[k]):neat(range[k]);
  let range={latN:64,latS:-20,lonW:-90,lonE:90};
  const bounds=()=>latitudeBounds(range);
  // Draw the latitude actually used by the model until a rebuild succeeds.
  const applied=()=>model?.climate||bounds();
  const span=()=>degrees(range.lonW,range.lonE);
  const longitude=()=>range.lonW+span()/2;
  const autoWidth=()=>Math.min(360,84*w/h);
  function legacyLongitudes(lon,width){
    if(width===360&&lon===0)return {lonW:-180,lonE:180};
    // Preserve the starting meridian of a shifted, full-width 4.3.0 grid.
    const lonW=wrapLongitude(lon-width/2),end=lonW+width;
    return {lonW,lonE:width===360?lonW:end<=180?end:end-360};
  }
  function place(pane){
    const home=$(pane==="survey"?"boundsSurvey":"boundsHome");
    if($("geoBounds").parentNode!==home)home.append($("geoBounds"));
  }
  function settings(){
    const data={lonW:range.lonW,lonE:range.lonE,longitude:+$("longitude").value,
      lonSpan:$("lonSpan").value===""?null:+$("lonSpan").value};
    for(const k of toggles)data[k]=$(k).checked;
    for(const k of selects)data[k]=$(k).value;
    return data;
  }
  function load(data={},cfg={lat:22}){
    cache=null;
    const {latN,latS}=latitudeBounds(cfg);
    const lon=numIn(data?.longitude,-180,180,0);
    const width=data?.lonSpan==null?null:numIn(data.lonSpan,0,360,null);
    const {lonW,lonE}=data||{};
    const explicit=Number.isFinite(lonW)&&Number.isFinite(lonE)&&Math.abs(lonW)<=180&&Math.abs(lonE)<=180&&
      (lonW!==lonE||width===360)&&degrees(lonW,lonE)>0;
    const pair=explicit?{lonW,lonE}:legacyLongitudes(lon,width||autoWidth());
    setRange({latN,latS,...pair},false);
    if(!explicit||width===null){
      $("longitude").value=lon;
      $("lonSpan").value=width||"";
    }
    for(const k of edges)$(k).value=displayEdge(k);
    $("legacyCoords").open=false;
    for(const k of toggles)$(k).checked=typeof data?.[k]==="boolean"?data[k]:$(k).defaultChecked;
    for(const k of selects){
      const list=[...$(k).options];
      $(k).value=(list.find(o=>o.value===String(data?.[k]))||list.find(o=>o.defaultSelected)||list[0]).value;
    }
  }
  function issue(box){
    const {latN,latS,lonW,lonE}=box;
    if(!edges.every(k=>Number.isFinite(box[k])))return "请填全四条边界。";
    if(Math.max(Math.abs(latN),Math.abs(latS))>90)return "纬度须在 −90° 到 90° 之间。";
    if(Math.max(Math.abs(lonW),Math.abs(lonE))>180)return "经度须在 −180° 到 180° 之间。";
    if(latN<=latS)return "北界必须大于南界。";
    const shiftedWorld=range.lonW===range.lonE&&lonW===neat(range.lonW)&&lonE===lonW;
    if((lonW===lonE&&!shiftedWorld)||degrees(lonW,lonE)<=0)return "东西界不能重合。全球请填 −180° 到 180°。";
    if(neat(latN)===neat(latS)||neat(degrees(lonW,lonE))===0)return "范围过小，请扩大边界。";
    return "";
  }
  const inputs=()=>Object.fromEntries(edges.map(k=>[k,$(k).valueAsNumber]));
  const differs=(a,b)=>a.latN!==b.latN||a.latS!==b.latS;
  function status(){
    const box=inputs();
    const message=issue(box),info=$("boundsStatus");
    const pending=model&&(differs(box,applied())||pendingEdits.has("lat"));
    const width=box.lonW===displayEdge("lonW")&&box.lonE===displayEdge("lonE")?span():degrees(box.lonW,box.lonE);
    const show=d=>compact(d)||neat(d);
    info.textContent=message||("纬差 "+show(box.latN-box.latS)+"° · 经差 "+show(width)+"°"+
      (box.lonW>box.lonE?" · 跨 180°":""));
    info.classList.toggle("invalid",!!message);
    $("applyLatitude").hidden=!pending;
    $("applyLatitude").disabled=!!message||!!worker;
    return message;
  }
  function valid(){
    const message=status();
    if(message)hint(message+" 请在底图或测绘中修正。");
    return !message;
  }
  function setRange(next,edit=true,auto=false){
    const moved=differs(range,next);
    range={...next};
    $("lat").value=bounds().lat;
    $("longitude").value=neat(wrapLongitude(longitude()));
    $("lonSpan").value=auto?"":neat(span());
    for(const k of edges)$(k).value=displayEdge(k);
    if(!edit)return;
    if(model&&moved){
      if(differs(range,applied()))outOfDate("lat");
      else if(pendingEdits.delete("lat"))refreshDerived();
    }
    if(tab==="temp"&&model)refresh();else drawGrid();
    describeProject();queueSave();
  }
  function resetBounds(){
    setRange({latN:64,latS:-20,...legacyLongitudes(0,autoWidth())},true,true);
  }
  function commit(){
    if(status())return;
    const next=inputs();
    // Editing only one axis must not round the other, e.g. an old auto span.
    const same=next.lonW===displayEdge("lonW")&&next.lonE===displayEdge("lonE");
    if(same){
      next.lonW=range.lonW;next.lonE=range.lonE;
    }
    setRange(next,true,same&&!$("lonSpan").value);
  }
  function point(x,y){
    const {lat,latN,latS}=applied();
    return geoPoint(x+.5,y+.5,w,h,lat,longitude(),span(),latN-latS);
  }
  function coords(p){
    const c=point(p.x,p.y);
    const precision=width=>clamp(2-Math.floor(Math.log10(width)),2,8);
    return degreeText(c.lat,true,precision(applied().latN-applied().latS))+"  "+degreeText(c.lon,false,precision(span()));
  }
  const wrap=body=>'<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'">'+body+'</svg>';
  const visible=()=>!!model&&tab!=="mask"&&tab!=="source";
  const gridEnabled=()=>visible()&&$("gridOn").checked;
  function gridArtwork(){
    const {latN,latS}=applied();
    const labels=[],lines=[],axes=[],unit=Math.max(w,h)/1350;
    const fmt=x=>+x.toFixed(3);
    function axis(vertical,min,max,len){
      const count=len/(unit*(vertical?109:84));
      const target=Math.max(1e-8,(max-min)/count),scale=10**Math.floor(Math.log10(target));
      const step=+$("gridStep").value||(target<.1?[1,2,5,10].find(k=>k*scale>=target)*scale:
        [.1,.2,.5,1,2,5,10,15,20,30,45,60,90].find(d=>d>=target)||90);
      const precision=clamp(-Math.floor(Math.log10(step)),0,8);
      let last=-Infinity;
      // Iterate in unwrapped longitude so paths stay ordered across 180°.
      for(let i=Math.ceil(min/step);i<=Math.floor(max/step);i++){
        const angle=i*step,deg=vertical?wrapLongitude(angle):angle;
        const dist=(angle-min)*len/(max-min),v=fmt(vertical?dist:len-dist);
        (Math.abs(deg)<1e-7?axes:lines).push(vertical?'M'+v+' 0V'+h:'M0 '+v+'H'+w);
        if(!$("gridLabels").checked||dist-last<(vertical?66+precision*9:36)*unit)continue;
        if(vertical?(v<(60+precision*9)*unit||w-v<(34+precision*5)*unit):(v<42*unit||h-v<70*unit))continue;
        const text=degreeText(deg,!vertical,precision);
        labels.push('<text x="'+(vertical?v:fmt(9*unit))+'" y="'+(vertical?fmt(20*unit):v)+'" text-anchor="'+(vertical?'middle':'start')+'">'+text+'</text>');
        last=dist;
      }
    }
    axis(true,range.lonW,range.lonW+span(),w);axis(false,latS,latN,h);
    // A faint under-stroke keeps the grid legible over both ocean and snow.
    const strokes=(d,dashed)=>d.length?'<g'+(dashed?' stroke-dasharray="'+fmt(6*unit)+' '+fmt(5*unit)+'"':'')+'>'+
      '<path d="'+d.join("")+'" stroke="#f1fffc" stroke-opacity=".35" stroke-width="'+fmt((dashed?2.3:3.1)*unit)+'"/>'+
      '<path d="'+d.join("")+'" stroke="#102f48" stroke-opacity="'+(dashed ? .60 : .78)+'" stroke-width="'+fmt((dashed?1.1:1.7)*unit)+'"/></g>':"";
    return '<g id="graticule" fill="none">'+strokes(lines,true)+strokes(axes,false)+
      '<g fill="#12384b" stroke="#fffdf5" stroke-width="'+fmt(3.6*unit)+'" stroke-linejoin="round" paint-order="stroke" font-family="Times New Roman,serif" font-size="'+fmt(17*unit)+'" font-weight="bold" dominant-baseline="central">'+labels.join("")+'</g></g>';
  }
  const drawn=new WeakMap();
  function setOverlay(el,markup){
    if(drawn.get(el)===markup)return;
    drawn.set(el,markup);
    el.hidden=!markup;
    if(!markup)el.replaceChildren();
    else el.innerHTML=wrap(markup);
  }
  function syncClimate(){
    $("gridLatitude").value=bounds().lat;
    status();
    $("applySeason").hidden=!(model&&(+$("season").value!==model.climate?.season||pendingEdits.has("season")));
  }
  function drawGrid(){
    const on=$("gridOn").checked;
    $("gridToggle").setAttribute("aria-pressed",String(on));
    $("gridToggle").title=(on?"隐藏":"显示")+"经纬网 · 在测绘中调整";
    $("gridLabels").disabled=!on;
    syncClimate();
    if(!w||!h)return;
    const {latN:north,latS:south}=applied();
    const {lonW:west,lonE:east}=range;
    const fixed=(n,isLat)=>degreeText(n,isLat,Math.max(1,(String(compact(n)).split(".")[1]||"").length));
    $("geoExtent").textContent=(model&&differs(range,applied())?"当前图面 · 纬度待应用\n":"")+
      "北界 "+fixed(north,true)+" · 南界 "+fixed(south,true)+"\n"+
      (span()===360?"经度覆盖 360°":"西界 "+fixed(west,false)+" · 东界 "+fixed(east,false));
    $("lonSpan").placeholder="自动 "+autoWidth().toFixed(1);
    setOverlay($("gridOverlay"),gridEnabled()?gridArtwork():"");
  }
  function thermal(){
    const step=+$("isoInterval").value,smooth=$("isoSmooth").checked,labels=$("isoLabels").checked;
    if(cache?.source!==model.temperature||cache.mask!==model.mask||cache.step!==step||cache.smooth!==smooth){
      const result=traceIsotherms(model.temperature,model.mask,w,h,step,smooth);
      cache={source:model.temperature,mask:model.mask,step,smooth,result};
    }
    const leaders=$("isoLeaders").checked;
    if(cache.labels!==labels||cache.leaders!==leaders||cache.rivers!==model.rivers){
      cache.art=isothermArt(cache.result,w,h,labels,leaders,model.mask,labels?channelPixels():null);
      cache.labels=labels;cache.leaders=leaders;cache.rivers=model.rivers;
    }
    return cache;
  }
  function temperatureReadout(e){
    const room=cache?.art?.room;
    if(!room||$("isothermOverlay").hidden||!$("isoProbe").checked){
      clearContourProbe();return null;
    }
    const {x,y,k}=markMouse(e),t=nearestContour(room,x,y,Math.min(5,3*k));
    highlightContour(t==null?null:$("isotherms")?.querySelector('[data-celsius="'+t+'"] path'));
    return t;
  }
  function clear(){
    cache=null;
    setOverlay($("gridOverlay"),"");setOverlay($("isothermOverlay"),"");
    $("isoStatus").textContent="生成后可查看陆地等温线。";
  }
  function refresh(){
    drawGrid();
    const active=tab==="temp"&&!!model;
    const enabled=$("isoVisible").checked;
    clearContourProbe();
    $("isoLabels").disabled=$("isoSmooth").disabled=$("isoProbe").disabled=!enabled;
    $("isoLeaders").disabled=!enabled||!$("isoLabels").checked;
    $("thermalPanel").classList.toggle("thermal-active",active);
    $("openThermal").textContent=active&&enabled?"正在查看":"查看等温线";
    if(!active||!enabled){
      setOverlay($("isothermOverlay"),"");
      $("isoStatus").textContent=active?"等温线已隐藏。打开开关可恢复线条。":"在气温、地形或素色底图上叠加陆地等温线。";
      return;
    }
    try{
      const {result,art}=thermal();
      setOverlay($("isothermOverlay"),art.levels?art.markup:"");
      const season=model.climate.season;
      const period=s=>s>0?"七月":s<0?"一月":"年平均";
      const when=pendingEdits.has("season")||pendingEdits.has("lat")?"气候参数待应用":
        period(season)+(model.link?" · "+(model.link.spec.season===season?"":period(model.link.spec.season))+"联动":"");
      $("isoStatus").textContent=!art.levels?"当前陆地没有相应的等温线。可减小等温距或重算气温。":
        when+"　"+result.low+" 至 "+result.high+" °C\n"+art.levels+" 档"+($("isoLabels").checked?" · "+art.count+" 处注记":"")+" · 仅陆地气温";
    }catch(e){
      if(e.message!=="vector-density")throw e;
      setOverlay($("isothermOverlay"),"");
      $("isoStatus").textContent="等温线过密，请增大等温距或开启平滑。";
    }
  }
  function backdrop(c){
    if($("isoBase").value==="temp")return climateUI.paintTemperature(c);
    if($("isoBase").value==="relief")return paint(c,"relief");
    const g=ctx(c),im=g.createImageData(w,h),d=im.data;
    for(let i=0,j=0;i<w*h;i++,j+=4){
      const land=model.mask[i];d[j]=land?250:191;d[j+1]=land?247:217;d[j+2]=land?235:231;d[j+3]=255;
    }
    g.putImageData(im,0,0);
  }
  function legend(){
    const base=$("isoBase").value==="temp"?climateUI.temperatureKey():"";
    if(!$("isothermOverlay").hidden)return base+'<span>等温距 '+$("isoInterval").value+' °C</span>';
    return base||"等温线未显示";
  }
  // The exact same SVG paths are used by the preview, transparent SVG and
  // composite PNG. Dedicated terrain and hydrology exports stay independent.
  function capture(mode=tab){
    // Pin the overlays at click time, before asynchronous SVG rasterisation.
    const body=[$("gridOverlay"),$("isothermOverlay")].map(el=>drawn.get(el)||"").join("");
    const u=Math.min(w/1100,h/400),clip=new Path2D();
    clip.rect(0,0,w,h);
    if($("barOn").checked)clip.rect(15*u,h-56*u,scaleSize(134*u).span+30*u,45*u);
    const parts={};
    for(const el of [$("gridOverlay"),$("isothermOverlay")]){
      const code=drawn.get(el);if(code)parts[el.id]=wrap(code);
    }
    if(mode!==tab){
      // Build an offscreen climate or watershed layer without changing the active editor.
      delete parts.isothermOverlay;
      if(mode==="temp"&&$("isoVisible").checked){
        const {art}=thermal();
        if(art.levels)parts.isothermOverlay=wrap(art.markup);
      }
      if($("gridOn").checked&&!parts.gridOverlay)parts.gridOverlay=wrap(gridArtwork());
    }
    return {id:readID,svg:body?wrap(body):"",parts,clip};
  }
  function exportSVG(grid){
    if(!model||worker||dirtyMap)return hint("请先生成地图或应用待处理的修改。");
    try{
      const art=grid?null:thermal().art;
      if(art&&!art.levels)return hint("没有可导出的等温线，请减小等温距或重算气温。");
      download(new Blob([wrap(grid?gridArtwork():art.markup)],{type:"image/svg+xml"}),grid?"graticule.svg":"isotherms.svg");
    }catch(e){
      if(e.message!=="vector-density")throw e;
      hint("等温线过密，请增大等温距。");
    }
  }
  function open(lines=false){
    if(!model)return hint("请先生成地图。");
    if(lines&&!$("isoVisible").checked){$("isoVisible").checked=true;queueSave();}
    switchPane("simulation");show("temp");
  }
  function init(){
    $("gridToggle").onclick=()=>{
      $("gridOn").checked=!$("gridOn").checked;
      drawGrid();queueSave();
      if(!visible())hint("经纬网将在地图生成后的专题视图中显示。");
    };
    for(const id of ["gridLabels","gridOn","gridStep"])$(id).onchange=drawGrid;
    for(const id of edges){
      $(id).oninput=status;
      $(id).onchange=commit;
      $(id).onkeydown=e=>{
        if(e.key==="Enter")$(id).blur();
        if(e.key==="Escape"){for(const k of edges)$(k).value=displayEdge(k);status();}
      };
    }
    $("defaultExtent").onclick=resetBounds;
    $("worldExtent").onclick=()=>setRange({latN:90,latS:-90,lonW:-180,lonE:180});
    for(const id of ["longitude","lonSpan"])$(id).onchange=()=>{
      const lon=numIn($("longitude").value,-180,180,0);
      const width=numIn($("lonSpan").value,1,360,null);
      setRange({...range,...legacyLongitudes(lon,width||autoWidth())},true,width===null);
    };
    $("gridLatitude").onchange=()=>{
      const lat=Math.round(numIn($("gridLatitude").value,-45,45,22));
      setRange({...range,latN:lat+42,latS:lat-42},true,!$("lonSpan").value);
    };
    $("lat").addEventListener("input",()=>{
      const lat=clamp(+$("lat").value,-45,45);
      setRange({...range,latN:lat+42,latS:lat-42},true,!$("lonSpan").value);
    });
    $("applyLatitude").onclick=()=>requestRebuild("weather");
    $("openThermal").onclick=()=>open(true);
    $("season").addEventListener("input",syncClimate);
    $("season").addEventListener("change",()=>{if(tab==="temp")refresh();});
    $("applySeason").onclick=()=>{
      if(!model||worker)return;
      if(tab!=="temp")show("temp");
      requestRebuild("weather");
    };
    for(const id of ["isoInterval","isoVisible","isoBase","isoLabels","isoSmooth","isoLeaders","isoProbe"]){
      $(id).onchange=()=>{if(model)show("temp");};
    }
    stage.addEventListener("pointerleave",()=>{$("coords").textContent="";});
  }
  return {exportSVG,thermalArt:()=>cache?.art,init,place,valid,bounds,resetBounds,settings,load,coords,point,syncClimate,clear,refresh,open,backdrop,legend,capture,temperatureReadout};
})();
