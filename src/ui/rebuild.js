const rebuildDescriptions={
  all:"更新降水、气温、生态、水深、晕渲、环流、流域和等高图。保留现有高程、海岸、河道和手动注记。",
  rain:"按现有地形、降水量、增湿和减湿约束计算。保留气温与河道。",
  temp:"根据高程、纬度、季节和沿岸洋流更新气温。保留降水与河道。",
  weather:"一起更新降水、气温与生态。已开启的环流联动会从新基准计算。",
  eco:"按已生成的气温、降水、河道和当前生态种子重算生境。",
  depth:"根据岸距、海底起伏与现有河口重算相对水深，内陆湖单独设色。",
  shade:"按当前地形坡度重绘明暗，保留原始高程。",
  atlas:"按现有高程和水深重新绘制色带、等高线及自动标注，保留手动注记。",
  flow:"重新计算并显示洋流与近地风。不会改变降水、气温和生态。",
  catchment:"按现有高程与河道重新划分汇水区，打开测绘面板。",
  route:"保留高程，重算河网、气候与生态。将替换手绘河道并关闭气候联动。",
  full:"按底图及参数重建地形和水系。将替换手工修改的地形、河道和注记。"
};
function rebuildState(){
  const k=$("rebuildTarget").value,busy=!!worker;
  $("rebuildTarget").disabled=busy||!model;
  $("rebuildNow").disabled=busy||!mask;
  $("applySeason").disabled=$("applyLatitude").disabled=busy||!model;
  $("newRain").disabled=$("newWeather").disabled=$("showTemp").disabled=busy||!model;
  $("rebuildNow").textContent=!model?"从底图生成地图":k==="all"?"更新全部派生图层":
    k==="route"||k==="full"?"继续并确认":"重算所选图层";
  $("rebuildHelp").textContent=!model?"请先在底图面板检查海陆识别。生成后可逐项更新。":rebuildDescriptions[k]+
    (["rain","temp"].includes(k)?(model.link?" 同步更新联动前后的生态。":" 生态可另行更新。"):"");
  $("rebuildHelp").classList.toggle("warning",!!model&&["route","full"].includes(k));
  if(!model){$("layerHealth").textContent="尚无高程快照";return;}
  const absent=[];
  if(!model.habitat)absent.push("生态过渡带");
  if(!model.rainfall.some(Boolean))absent.push("降水");
  if(!model.temperature.some(Boolean))absent.push("气温");
  if(!model.depth.some(Boolean))absent.push("水深");
  if(!model.shade.some(Boolean))absent.push("晕渲");
  $("layerHealth").textContent=absent.length?"可补算 · "+absent.join("、"):
    (dirtyMap?"参数有变更 · ":"")+w+" × "+h+"　·　"+model.rivers.length+" 段河道";
}
function clearAtlas(){
  oceanCache=null;vectorCache=null;topoCache=null;markCache=null;streamAvoid=null;
}
function requestRebuild(target){
  if(worker||stroke||drawing||branch.length)return hint("请先完成当前操作。");
  if(!model)return startFull();
  if(!mapGuides.valid())return;
  if(target==="full")return ask("重新生成全图将替换未锁定高程、全部河道和手动注记。确定继续？",()=>run());
  if(target==="route")return $("redrain").click();
  if(target==="atlas"){clearAtlas();switchPane("atlas");return;}
  if(target==="catchment"){invalidateBasins();switchPane("survey");computeBasins();return;}
  if(target==="flow"){
    if(!$("flowOcean").checked&&!$("flowWind").checked)$("flowOcean").checked=$("flowWind").checked=true;
    circulation.invalidate();switchPane("simulation");show("relief");queueSave();return;
  }
  const {mask,meters,rivers,elevation,link}=model;
  const both=target==="all"||target==="weather",single=target==="rain"||target==="temp";
  const cfg={...settings(),...simConfig()};
  // A single layer must keep the latitude grid shared by the other layers.
  if(single)Object.assign(cfg,latitudeBounds(model.climate));
  if(!cfg.seed.trim())cfg.seed=$("seed").value="314159";
  const climate=both?{...latitudeBounds(cfg),season:cfg.season,current:cfg.current}:model.climate;
  const spec=link&&(both||single)?(both?climateUI.config(climate):link.spec):null;
  const data={target,w,h,mask,cfg,climate,ecology:ecoSettings(),spec,
    ecoClimate:climateUI.ecoClimateFor({climate},spec||link?.spec)};
  if(target!=="shade"&&target!=="depth")data.meters=meters;
  if(both||spec||target==="eco"||target==="depth")data.rivers=rivers;
  if(target==="shade"||target==="all")data.elevation=elevation;
  if(target==="all")data.flowParams=circulation.parameters(climate);
  if(both||single)data.layers=Object.fromEntries(Object.entries(fields).filter(([k])=>k==="wet"||k==="dry"));
  if(single&&link){
    const other=target==="rain"?"temperature":"rainfall";
    data.base={[other]:link.base[other]};data.preserved=model[other];data.stale=link.stale;
  }
  if(target==="eco"){data.rainfall=model.rainfall;data.temperature=model.temperature;}
  run("rebuild",data);
}
function refreshDerived(view=tab){
  // Heights and channels were never replaced. Invalidate only their visual
  // derivatives, without marking an already refreshed climate link as stale.
  clearAtlas();basinBase=null;
  dirtyMap=pendingEdits.size>0;
  for(const b of document.querySelectorAll("#menu button"))b.disabled=dirtyMap&&b.dataset.file!=="project";
  $("save").disabled=false;describeProject();
  updateTopoPanel();historyButtons();updateRunButtons();
  show(view==="basin"&&!basin?"relief":view);
  if(pane==="ecology")ecoPanelState();
  $("stats").textContent=(dirtyMap?"另有未应用的参数":"已更新图层")+"　·　"+model.rivers.length+" 段河道　·　"+w+" × "+h;
  queueSave();
}
function finishRebuild({flow,basins,...next},{target,flowParams}){
  const keys=Object.keys(next),old=Object.fromEntries(keys.map(k=>[k,model[k]]));
  const applied=target==="all"||target==="weather"?["rain","wet","dry","lat","season","monsoon","current"]:
    target==="rain"?["rain","wet","dry"]:[];
  const cleared=applied.filter(k=>pendingEdits.delete(k));
  Object.assign(model,next);
  if(next.ecoSpec)putEcoSpec(next.ecoSpec);
  const appliedValue=k=>k==="lat"?JSON.stringify(mapGuides.bounds()):$(k)?.value;
  const appliedValues=new Map(cleared.map(k=>[k,appliedValue(k)]));
  let undone=false;
  const bytes=Object.values(old).reduce((n,a)=>n+(a?.byteLength||0),0)+(old.link?w*h*7:0);
  const hadEco=keys.includes("ecoSpec");
  record(()=>{
    for(const k of keys)[model[k],old[k]]=[old[k],model[k]];
    for(const [k,v] of appliedValues){
      if(!undone)pendingEdits.add(k);
      else if(v===appliedValue(k))pendingEdits.delete(k);
    }
    undone=!undone;
    if(hadEco)putEcoSpec(model.ecoSpec);
    circulation.invalidate();
  },bytes,"rebuild");
  if(basins){invalidateBasins();installBasins(basins);renderProfile();}
  if(flow)circulation.install(flow,flowParams);
  const views={rain:"rain",temp:"temp",weather:"rain",eco:"biome",depth:"topo",shade:"relief",all:"topo"};
  refreshDerived(tab==="temp"&&["all","weather"].includes(target)?"temp":views[target]);
  hint(dirtyMap?"图层已更新。另有参数尚未应用，请核对生成设置。":"重算完成，已保留高程与河道。",3000);
}
$("rebuildTarget").onchange=rebuildState;
$("rebuildNow").onclick=()=>requestRebuild($("rebuildTarget").value);
$("newRain").onclick=()=>requestRebuild("rain");
$("newWeather").onclick=()=>requestRebuild("weather");
$("openRebuild").onclick=()=>switchPane("organize");
$("showTemp").onclick=()=>{ $("isoBase").value="temp"; $("isoVisible").checked=false; mapGuides.open();queueSave(); };

