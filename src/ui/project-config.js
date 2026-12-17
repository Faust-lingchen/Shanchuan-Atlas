// One compatibility path for JSON files and local history. Never inherit a
// missing setting from the document that happened to be open before this one.
const toolKeys=["brush","power","erase","visible","reverseLayer","diam","gain","targetZ","rise","feather","areaCut","showDivides"];
function workspaceTools(){
  return {selected,tool,waterTool,...Object.fromEntries(toolKeys.map(k=>{
    const el=$(k);
    return [k,el.type==="checkbox"?el.checked:+el.value];
  }))};
}
function normalizeProject(p){
  const object=v=>!!v&&typeof v==="object"&&!Array.isArray(v);
  if(!object(p)||!/^az-relief-(?:1|2(?:\.1)?|3(?:\.[01256789])?|4\.[01234])$/.test(p.type)||
     typeof p.png!=="string"||!p.png.startsWith("data:image/png;base64,")||
     (p.cfg!=null&&!object(p.cfg))||(p.studio!=null&&!object(p.studio)))throw Error("Invalid project");
  const input=p.cfg||{},studio=p.studio||{},snap=studio.snapshot;
  if(snap!=null&&(!object(snap)||!snap.fields||!Array.isArray(snap.rivers)))throw Error("Invalid snapshot");
  const missing=[];
  const useDefault=(k,v)=>{missing.push(k);return v;};
  const read=(k,v)=>{
    const el=$(k),choice=el.options;
    const initial=choice?([...choice].find(o=>o.defaultSelected)||choice[0]).value:el.defaultValue;
    if(v==null||v===""||!["string","number"].includes(typeof v)){
      v=useDefault(k,p.type==="az-relief-1"&&simulationKeys.includes(k)&&k!=="taper"?0:initial);
    }
    if(choice&&![...choice].some(o=>o.value===String(v)))throw Error("Invalid choice "+k);
    if(k==="seed"||k==="mode")return String(v).slice(0,45);
    if(!Number.isFinite(+v))throw Error("Invalid number "+k);
    return choice?+v:clamp(+v,+el.min,+el.max);
  };
  const cfg={},sim={};
  for(const k of params)cfg[k]=read(k,input[k]??p.sim?.[k]??snap?.climate?.[k]);
  for(const k of simulationKeys)sim[k]=read(k,p.sim?.[k]??input[k]??snap?.climate?.[k]);
  const bounds=input.latN!=null||input.latS!=null?input:snap?.climate;
  if(bounds?.latN!=null||bounds?.latS!=null){
    if(!Number.isFinite(bounds.latN)||!Number.isFinite(bounds.latS))throw Error("Invalid latitude bounds");
    Object.assign(cfg,latitudeBounds(bounds));
  }else Object.assign(cfg,latitudeBounds({lat:clamp(cfg.lat,-45,45)}));
  const sea=p.sea??input.sea??useDefault("sea",[34,81,119]);
  if(!Array.isArray(sea)||sea.length!==3||!sea.every(v=>Number.isInteger(v)&&v>=0&&v<=255))throw Error("Invalid colour");
  function flag(k,d){
    const v=p[k]??input[k];
    if(typeof v==="boolean")return v;
    if([0,1,"0","1"].includes(v))return !!+v;
    return useDefault(k,d);
  }
  const topography={...input.topography,...p.topography};
  for(const k in topoDefaults)if(topography[k]==null&&input[k]!=null)topography[k]=input[k];
  // Snapshot metadata is a fallback only. A document may contain pending edits.
  const ecology={...studio.ecology,settings:{seed:cfg.seed,...snap?.ecoSpec,...studio.ecology?.settings}};
  const circulation={...studio.circulation},climateView={...studio.climateView};
  if(snap?.link?.spec){
    const spec=snap.link.spec;
    circulation.turn??=spec.turn;
    circulation.terrain??=spec.terrain;
    circulation.season??=String(spec.season);
    climateView.strength??=spec.strength;
  }
  return {...p,cfg,sim,sea,topography,streams:flag("streams",true),invert:flag("invert",false),
    studio:{...studio,ecology,circulation,climateView},missing};
}
function restoreWorkspace(project,sample){
  const data=project?.studio?.tools||{};
  selectTool(Object.hasOwn(kinds,data.selected)?data.selected:"ridge");
  tool=Object.hasOwn(brushNotes,data.tool)?data.tool:"raise";
  waterTool=Object.hasOwn(riverNotes,data.waterTool)?data.waterTool:"node";
  for(const k of toolKeys){
    const el=$(k),v=data[k];
    if(el.type==="checkbox")el.checked=typeof v==="boolean"?v:el.defaultChecked;
    else el.value=numIn(v,+el.min,+el.max,k==="brush"?kinds[selected][3]:+el.defaultValue);
  }
  $("localSeed").value=String(project?.studio?.localSeed??"271828").slice(0,45);
  stage.style.cursor="";
  update();outputs();readSliders();ecoOutputs();surveyButtons();updateTopoPanel();repaint();
  $("configDetails").open=false;
  $("configList").replaceChildren();
  const missing=project?.missing||[];
  $("projectOrigin").textContent=project?.fromHeights?"浮点高程包 · 保留原始海拔，补算河网和气候":project?
    "工程 "+(/^4\.\d{1,2}\.\d{1,3}(?:-(?:beta|rc)\d{1,3}(?:\.\d{1,3})?)?$/.test(project.version)?project.version:project.type.slice(10))+" · "+(project.studio.snapshot?"读取快照":"从底图生成")+
    (missing.length?" · "+missing.length+" 项已补齐":" · 已载入参数"):
    sample?"拖入底图或 JSON 工程，也可点击上传。":"图片不含工程参数。确认海陆识别后生成地图。";
  $("configDetails").dataset.fallback=missing.join(",");
  $("rebuildTarget").value="all";
  rebuildState();
}
function describeProject(){
  const container=$("configList");
  if(!$("configDetails").open)return;
  const missing=new Set($("configDetails").dataset.fallback?.split(","));
  const expanded=new Set([...container.querySelectorAll("details[open]")].map(d=>d.dataset.title));
  const initial=!container.childElementCount;
  container.replaceChildren();
  let group;
  const add=(name,value,fallback=false)=>{
    const row=document.createElement("div"),caption=document.createElement("span"),val=document.createElement("b");
    caption.textContent=name;
    val.textContent=value+(fallback?" · 补齐":"");
    row.append(caption,val);group.append(row);
  };
  const names={latN:"北界 / °",latS:"南界 / °",lonW:"西界 / °",lonE:"东界 / °",gridOn:"经纬网",gridLabels:"度数标注",isoVisible:"等温线",isoSmooth:"平滑线条",isoLabels:"温度注记",isoLeaders:"密集处引线",isoProbe:"悬停读数",flowWind:"近地风",flowOcean:"洋流",markFont:"字号基准",topoLabels:"高程注记",topoLines:"等高线",climateLink:"环流气候联动",brush:"约束笔刷",gain:"精修强度",power:"约束强度",weight:"河流线宽",threshold:"识别阈值",topoShade:"地形晕渲",barOn:"比例尺",ecoKey:"生态图例",streams:"河流",areaCut:"最小显示面积",topoKeyExport:"地形图例"};
  const section=(title,keys)=>{
    group=document.createElement("details");
    group.dataset.title=title;
    group.open=expanded.has(title)||(initial&&!container.childElementCount);
    const head=document.createElement("summary");head.textContent=title;
    group.append(head);container.append(group);
    for(const k of keys){
      const el=$(k),name=names[k]||el.closest(".slider")?.firstChild.textContent.trim()||el.labels?.[0]?.firstChild?.textContent?.trim()||
        el.labels?.[0]?.textContent.trim()||el.getAttribute("aria-label")||k;
      const unit=["threshold","markFont"].includes(k)?"":k==="bearing"||k==="flowTurn"||k==="lat"?"°":
        ["diam","brush","feather","clean"].includes(k)?" px":k==="markMin"?" m":k==="ecoWarmth"?" °C":
        k==="markLimit"?" 处":k==="lakes"?" 处":k==="erosion"?" 轮":"%";
      const v=k==="lonSpan"&&!el.value?"自动":k==="lat"?(+el.value===0?"赤道":Math.abs(+el.value)+"° "+(+el.value>0?"N":"S")):
        el.type==="checkbox"?(el.checked?"开启":"关闭"):
        el.options?el.selectedOptions[0]?.textContent:el.value+(el.type==="range"?unit:"");
      add(name,v,missing.has(k));
    }
  };
  section("底图与生成",[...params.filter(k=>k!=="lat"),"invert","streams"]);
  add("海色",sea.join(" / "),missing.has("sea"));
  section("地貌、水系与气候",simulationKeys);
  section("环流与生态",["flowOcean","flowWind","flowSeason","flowTurn","flowRelief","flowDensity","flowPlay","climateLink","climateStrength","ecoSeed",...Object.values(ecoInputs),"ecoBoundary","ecoWidth","ecoShade","ecoKey"]);
  section("分层与标注",Object.keys(topoDefaults));
  if($("topoBands").value==="custom")for(const [v,c] of studio.bands)add(v+" m",c);
  for(const l of studio.layers)add(layerNames[l.id]+"图层",l.on?l.opacity+"%":"隐藏");
  section("经纬网与等温线",["latN","latS","lonW","lonE","gridOn","gridLabels","gridStep","isoVisible","isoLabels","isoSmooth","isoLeaders","isoProbe","isoInterval","isoBase"]);
  section("编辑与测绘",[...toolKeys,"localSeed","mapKm","barOn"]);
  add("约束工具",kinds[selected][0]);
}
$("configDetails").ontoggle=describeProject;
$("inspectSettings").onclick=()=>{
  switchPane("setup");$("configDetails").open=true;describeProject();
  $("configDetails").scrollIntoView({block:"start"});
};
for(const event of ["input","change"])document.addEventListener(event,e=>{
  if(e.target.matches("select,input"))describeProject();
});
document.addEventListener("click",e=>{
  if(e.target.closest("button")&&$("configDetails").open)describeProject();
});


// A heights-f32.json file has geometry but no river or climate snapshot.
// Its grayscale canvas is only a preview. Feed the original floats to the
// fixed-height path and keep the source when a new project is saved.
let heightInput=null;
async function readHeightInput(grid){
  const {w:W,h:H}=grid;
  if(grid.format!=="Float32-LE"||grid.units!=="m"||grid.rowOrder!=="north-to-south"||grid.water!==0||
    !Number.isInteger(W)||!Number.isInteger(H)||Math.min(W,H)<32||Math.max(W,H)>4096||
    W*H>10500000||Math.max(W/H,H/W)>12)throw Error("Invalid height package");
  const heights=new Float32Array((await decode(grid.samples,W*H*4)).buffer);
  if(!heights.every(z=>z>=0&&z<=9000))throw Error("Invalid heights");
  const source={format:grid.format,units:grid.units,water:0,rowOrder:grid.rowOrder,w:W,h:H,samples:grid.samples};
  return {source,heights};
}
async function openDocument(doc,name){
  const raw=doc.format==="Float32-LE";
  const height=raw||doc.heightSource?await readHeightInput(raw?doc:doc.heightSource):null;
  if(raw){
    const c=document.createElement("canvas");c.width=doc.w;c.height=doc.h;
    const b=ctx(c),im=b.createImageData(c.width,c.height);
    for(let i=0,j=0;i<height.heights.length;i++,j+=4){
      const z=height.heights[i];
      im.data[j]=im.data[j+1]=im.data[j+2]=z?clamp(Math.round((z**(1/1.96)-2)*255/80),1,255):0;
      im.data[j+3]=255;
    }
    b.putImageData(im,0,0);
    doc={type:"az-relief-4.2",label:name,png:c.toDataURL(),cfg:{...doc.cfg,mode:"dem",threshold:0,clean:0},
      sim:doc.sim,topography:doc.topography,studio:{km:doc.mapWidthKm,geography:doc.geography},invert:false,streams:true};
  }
  const p=normalizeProject(doc);
  p.height=height;p.fromHeights=raw;
  loadImage(p.png,String(p.label||name),p,true);
}
function fixedInput(){
  if(!heightInput||mode!=="dem"||+$("threshold").value!==0||$("invert").checked)return null;
  const z=heightInput.heights;
  return originalMask.every((v,i)=>!!v===!!z[i])?z:null;
}
