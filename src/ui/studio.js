// Studio state is local to one base image. Exported snapshots include this
// state, the underlying simulation fields, and all post-generation edits.
const defaultBands=()=>[0,50,100,200,500,1000,1500,2000,3000,4000,5000].map((v,i)=>[v,topoThemes.classic.land[i]]);
const layerNames={"elevation-labels":"标高","rivers":"河流","coastline":"海岸线","contour-lines":"等高线","hypsometry":"色带"};
const makeLayers=()=>Object.keys(layerNames).map(id=>({id,on:true,opacity:100,locked:false,blend:'normal'}));
let studio,locks=new Uint8Array(0),box=null,stroke=null,tool="raise",waterTool="node",activeId=null,branch=[],profile=[],session=0;
let changes=[],future=[],modified=false,baseJob=null,basin=null,siteWorker=null,chosen=0;
const special=()=>["sculpt","channels","survey","places","districts","population","routes","organize"].includes(pane);
const draft=$("draft"),locksCanvas=$("protected");
const numIn=(n,lo,hi,fallback)=>Number.isFinite(+n)&&n!==""?clamp(+n,lo,hi):fallback;
function ask(text,action){
  const dlg=$("keyPopup");
  $("question").textContent=text;
  dlg.returnValue="no";
  dlg.onclose=()=>{if(dlg.returnValue==="yes")action();};
  dlg.showModal();
}
function initStudio(){
  mapGuides.init();places.init();districts.init();population.init();routes.init();initSculpt();initChannels();initSurvey();initRecords();initMarks();initEcology();
  $("addBand").onclick=()=>{
    const a=studio.bands;
    if(a.length>=48)return hint("最多使用 48 个色阶。");
    let j=0;
    for(let i=1;i<a.length-1;i++)if(a[i+1][0]-a[i][0]>a[j+1][0]-a[j][0])j=i;
    const v=a.length===1?100:Math.floor((a[j][0]+a[j+1][0])/2);
    if(a.some(b=>b[0]===v))return hint("相邻色阶不足 1 米，请先调整海拔。");
    const c=rgb(a[j][1]),d=rgb(a[j+1]?.[1]||"#ffffff");
    a.splice(j+1,0,[v,"#"+c.map((x,k)=>Math.round((x+d[k])/2).toString(16).padStart(2,"0")).join("")]);
    applyBands();
  };
  $("resetBands").onclick=()=>{
    studio.bands=defaultBands().map(([v,c],i)=>[v,topoThemes[$("topoStyle").value].land[i]]);
    applyBands();
  };
  $("defaultLayers").onclick=()=>{studio.layers=makeLayers();layersPanel();syncLayers();};
  $("toVector").onclick=()=>{if(!model)return hint("请先生成地图。");$("topoMode").value="vector";updateTopoPanel();show("topo");};
  document.querySelectorAll("[data-act]").forEach(b=>b.onclick=()=>{
    if(b.dataset.act==="pan"){
      if(pane==="sculpt")selectSculpt("pan");
      if(pane==="channels")selectWater("pan");
      if(pane==="survey"){surveyMode="pan";surveyButtons();}
      stage.style.cursor="grab";hint("拖动平移，点选工具继续。");
    }else historyStep(b.dataset.act==="redo");
  });
  document.addEventListener("keydown",e=>{
    if(e.target.closest("#downloads")&&(!$("menu").hidden||e.code==="Space"))return;
    if(pane==="routes"||pane==="population"||!special()||!model||e.target.matches("input,select,textarea")||$("keyPopup").open)return;
    if(e.code==="Space"){spaceHeld=true;e.preventDefault();}
    if(e.key==="Escape"){branch=[];box=null;redrawDraft();lockStatus();}
    if(e.key==="Enter"&&pane==="channels")finishChannel();
    if((e.ctrlKey||e.metaKey)&&["z","y"].includes(e.key)){e.preventDefault();historyStep(e.shiftKey||e.key==="y");}
  });
  stage.addEventListener("pointerdown",beginWork,true);
  stage.addEventListener("pointermove",moveWork,true);
  for(const ev of ["pointerup","lostpointercapture","pointercancel"])stage.addEventListener(ev,finishWork,true);
}
function resetStudio(project){
  const data=project?.studio||{};
  clearTimeout(saveTimer);session++;
  const valid=Array.isArray(data.bands)&&data.bands.length>0&&data.bands.length<=48&&data.bands.every((b,i,a)=>
    Array.isArray(b)&&Number.isInteger(b[0])&&b[0]<=9000&&(i?b[0]>a[i-1][0]:b[0]===0)&&/^#[0-9a-f]{6}$/i.test(b[1]));
  const list=data.layers;
  const ok=Array.isArray(list)&&list.length===5&&new Set(list.map(l=>l.id)).size===5&&list.every(l=>Object.hasOwn(layerNames,l.id));
  // Detach the shared editor while it can still read the outgoing project.
  if(places.editingTowns())settlements.close();
  studio={bands:valid?data.bands:defaultBands(),layers:ok?list.map(l=>({id:l.id,on:!!l.on,opacity:numIn(l.opacity,0,100,100),locked:l.locked===true,blend:typeof l.blend==="string"&&Object.hasOwn(placeArt.blends,l.blend)?l.blend:"normal"})):makeLayers()};
  studio.display=displayPanel.read(data.display);
  districts.reset(data.districts);
  population.reset(data.population);
  settlements.reset(data.settlements);
  places.reset(data.places);
  routes.reset(data.routes);
  pngExport.load(data.png);
  mapGuides.load(data.geography,project?.cfg);circulation.load(data.circulation);climateUI.load(data.climateView);
  loadMarks(data.annotations);loadEcoPanel(data.ecology,project?.cfg?.seed);
  $("mapKm").value=numIn(data.km,1,100000,6000);
  $("barOn").checked=data.bar!==false;
  profile=Array.isArray(data.profile)?data.profile.slice(0,250).filter(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&p[0]>=0&&p[0]<w&&p[1]>=0&&p[1]<h):[];
  for(const c of [draft,locksCanvas]){c.width=w;c.height=h;}
  tool="raise";waterTool="node";surveyMode="measure";box=null;branch=[];stroke=null;activeId=null;
  layersPanel();paintBands(true);readSliders();
  $("saveStatus").textContent="";$("saveState").textContent="在右上角「导出地图」保存工程 JSON。";
}
function resetModelTools(){
  pendingEdits.clear();oceanCache=null;invalidateBasins();modified=false;changes=[];future=[];box=null;activeId=null;stroke=null;branch=[];
  locks=new Uint8Array(w*h);baseJob=null;locksCanvas.hidden=true;draft.hidden=true;
  historyButtons();
  $("riverList").replaceChildren();$("profileGraph").replaceChildren();$("traceInfo").textContent="";
}
function afterModel(keepRaw=false){
  baseJob={cfg:settings(),invert:$("invert").checked};
  if(!keepRaw&&(tab==="mask"||tab==="source"))show("relief");
  enterStudio();scaleIndicator();historyButtons();
}
function leaveStudio(next){
  if(pane==="population"&&next!==pane)settlements.close();
  if(pane==="routes"&&next!==pane)routes.exit();
  if(tab==="population"&&next!=="population"&&next!=="display"&&model)show("relief");
  if(pane==="districts"&&next!==pane)districts.exit();
  if(pane==="atlas"&&next!=="atlas")selectMark("pan");
  if(stroke)finishWork({pointerId:stroke.id});
  spaceHeld=false;branch=[];cursorRing.hidden=true;
  if(tab==="basin"&&next!=="survey"&&model)show("relief");
}
function updateRunButtons(){
  climateUI.update();rebuildState();
  $("redrain").disabled=!model||!!worker;
  $("landCompare").disabled=!!worker||!!dem||!originalMask;
  exportMenu.refresh();
  places.saveBar();
  const eco=pane==="ecology"&&!!model&&!worker;
  $("routes").inert=!!worker||!model;
  $("population").inert=!!worker||!model;
  $("districts").inert=!!worker||!model;
  $("places").inert=!!worker||!model;
  $("ecology").inert=!!worker||!model;
  $("ecoRoll").hidden=!eco;
  $("displayOpen").disabled=!model||!!worker;
  $("display").inert=!model||!!worker;
  $("run").hidden=eco||pane==="display"||(special()&&!!model&&!dirtyMap&&!worker);
  if(!worker&&dirtyMap)$("run").textContent="应用修改并生成";
  if(!worker&&!dirtyMap&&model)$("run").textContent=modified?"重新生成全图":"生成地形与河流";
}
function enterStudio(){
  updateRunButtons();
  if(studio?.places)places.enter();
  for(const id of ["sculpt","channelEditor","survey"])$(id).inert=!model;
  $("workGuide").hidden=!!model||!special()||pane==="organize";
  if(!studio||!model){draft.hidden=locksCanvas.hidden=true;if(pane==="organize")listHistory();return;}
  if(special()&&["mask","source"].includes(tab))show("relief");
  if(pane==="display")displayPanel.enter();
  if(pane==="districts")districts.enter();
  if(pane==="population")show("population");
  if(pane==="routes")routes.enter();
  if(pane==="ecology")ecoPanelState();
  if(pane==="sculpt"){selectSculpt(tool);showLocks();}
  if(pane==="channels"){selectWater(waterTool);channelList();}
  if(pane==="survey"){renderProfile();surveyButtons();}
  if(pane==="organize"){layersPanel();listHistory();}
  redrawDraft();historyButtons();
}
// Classification replaces the land mask and invalidates its edit history.
function confirmMaskChange(action){
  if(!model||!baseJob||(!modified&&!hasMarkEdits()&&!locks.some(Boolean)))return action();
  const keys=["threshold","mode","clean"],next=keys.map(id=>$(id).value),inv=$("invert").checked;
  keys.forEach(id=>$(id).value=baseJob.cfg[id]);$("invert").checked=baseJob.invert;
  if($("keyPopup").open)return;
  ask("重新识别海陆会清除地形精修、锁区、手动注记和手动河道。确定重新识别？",()=>{
    loadMarks(null);keys.forEach((id,i)=>$(id).value=next[i]);$("invert").checked=inv;action();
  });
}
function startFull(){
  if(worker)return cancel();
  if(!mapGuides.valid())return;
  if(model&&(modified||hasMarkEdits()||locks.some(Boolean)))return ask("重新生成全图将替换未锁定高程、全部河道和手动注记。要保留当前版本，请先下载工程。",()=>run());
  run();
}
function preserveFixed(next){
  const old=model;
  if(old)loadMarks(null);
  if(old&&locks.some(Boolean)){
    const original=old.link?.base||old;
    if(old.rainEstimated&&!next.rainEstimated)next.rainEstimated=new Uint8Array(old.rainEstimated.length);
    for(let i=0;i<locks.length;i++)if(locks[i]){
      if(next.rainEstimated){
        const bit=1<<(i&7),byte=i>>3;
        next.rainEstimated[byte]=(next.rainEstimated[byte]&~bit)|(old.rainEstimated?.[byte]&bit);
      }
      if(next.habitat)next.habitat[i]=original.habitat?.[i]||0;
      for(const key of ["meters","mask","elevation","shade","biome","rainfall","depth","temperature"])next[key][i]=(original[key]||old[key])[i];
    }
  }
  changes=[];future=[];modified=false;activeId=null;branch=[];invalidateBasins();
  if(old||!isSampleMap(label))setTimeout(queueSave,0);
}
function historyButtons(){
  for(const b of document.querySelectorAll('[data-act="undo"]'))b.disabled=!changes.length;
  for(const b of document.querySelectorAll('[data-act="redo"]'))b.disabled=!future.length;
}
function record(swap,bytes=0,kind="map"){
  changes.push({swap,bytes,kind});future=[];
  while(changes.length>1&&(changes.length>32||changes.reduce((n,r)=>n+r.bytes,0)>110000000))changes.shift();
  historyButtons();
}
function historyStep(forward){
  if(worker||stroke||!model)return;
  const a=forward?future:changes,b=forward?changes:future;
  const r=a.pop();if(!r)return;
  r.swap();b.push(r);
  if(r.kind==="rebuild")return refreshDerived();
  if(r.kind==="climate")return climateUI.refresh();
  if(r.kind==="eco")return refreshEcology();
  branch=[];changedMap();historyButtons();
}
function changedMap(){
  if(model.link)model.link.stale=true;
  circulation.invalidate();
  modified=true;streamAvoid=null;topoCache=null;vectorCache=null;invalidateBasins();
  model.deltas=model.rivers.filter(r=>r.delta).length;
  $("stats").textContent="精修　·　"+model.rivers.length+" 段河道　·　"+w+" × "+h+"　·　Float32";
  show(tab==="basin"||["mask","source"].includes(tab)?"relief":tab);
  enterStudio();queueSave();
}
function readSliders(){
  for(const [id,suffix] of [["diam"," px"],["gain","%"],["feather"," px"],["riverFactor","%"]]){
    $(id).previousElementSibling.textContent=$(id).value+suffix;
  }
}
function paintBands(force=false){
  if(!studio)return;
  const enabled=$("topoBands").value==="custom"&&$("topoStyle").value!=="paper";
  $("customKey").hidden=!enabled;
  const container=$("bands"),key=JSON.stringify(studio.bands);
  if(!force&&container.dataset.key===key)return;
  container.dataset.key=key;container.replaceChildren();
  studio.bands.forEach(([z,c],id)=>{
    const row=document.createElement("div");row.className="bandRow";
    row.innerHTML='<input type="color" aria-label="色阶颜色"><input type="number" aria-label="海拔下限" min="0" max="9000"><span>m</span><button title="删除色阶">×</button>';
    const [color,alt,unit,remove]=row.children;color.value=c;alt.value=z;
    alt.disabled=remove.disabled=!id;
    color.onchange=()=>{studio.bands[id][1]=color.value;applyBands();};
    alt.onchange=()=>{
      const value=Math.round(+alt.value);
      if(!value||value<1||value>9000||studio.bands.some((a,j)=>j!==id&&a[0]===value)){
        alt.value=z;return hint("请输入不重复的 1 至 9000 米海拔。");
      }
      studio.bands[id][0]=value;studio.bands.sort((a,b)=>a[0]-b[0]);applyBands();
    };
    remove.onclick=()=>{studio.bands.splice(id,1);applyBands();};
    container.append(row);
  });
}
function applyBands(){paintBands(true);refreshTopo();queueSave();}
function layersPanel(){
  const root=$("mapLayers");
  renderLayerList(root,studio.layers,layerNames,root.dataset.open,onlyLock=>onlyLock?queueSave():syncLayers());
}
function syncLayers(){
  clearContourProbe();
  if(model){
    if(tab!=="topo"||svgBox.hidden)$("toVector").click();
    else{
      if(vectorCache)vectorCache.template=null;
      const parent=svgBox.querySelector("#map-sheet");
      terrainView.restyle();
      const pens=parent.querySelector("#contour-lines");
      if(pens&&parent.ownerSVGElement.querySelector("#number-cuts")){
        if(labelLayerOn())pens.setAttribute("mask","url(#number-cuts)");else pens.removeAttribute("mask");
      }
      for(const l of [...studio.layers].reverse()){
        const node=parent.querySelector("#"+l.id);
        if(node){node.setAttribute("opacity",l.on?l.opacity/100:0);node.style.mixBlendMode=l.blend||"normal";parent.insertBefore(node,parent.querySelector("#km-scale"));}
      }
    }
  }
  placeSheet.refresh();queueSave();
}
// Vector markup comes from our own fixed group templates only. Keep all
// geometry intact, including clip paths, when compositing exported layers.
function arrangeLayers(svg,coast){
  const start=svg.indexOf('<g id="hypsometry"');
  const stop=svg.indexOf('<g id="km-scale"',start);
  const tail=stop>=0?stop:svg.lastIndexOf('</g>',svg.indexOf('<g id="legend-atlas"')>0?svg.indexOf('<g id="legend-atlas"'):svg.length);
  const nodes=[];
  for(const key of Object.keys(layerNames)){
    const index=svg.indexOf(' id="'+key+'"',start);
    if(index>0)nodes.push([svg.lastIndexOf("<",index),key]);
  }
  nodes.sort((a,b)=>a[0]-b[0]);
  const table={};
  nodes.forEach(([pos,key],i)=>table[key]=svg.slice(pos,nodes[i+1]?.[0]??tail));
  const merged=[...studio.layers].reverse().map(l=>(table[l.id]||"").replace(' id="',' style="mix-blend-mode:'+(l.blend||"normal")+'" opacity="'+(l.on?l.opacity/100:0)+'" id="')).join("");
  const baseColor='<path fill="#fffdf6" fill-rule="evenodd" '+coast+'/>';
  return svg.slice(0,start)+baseColor+merged+svg.slice(tail);
}