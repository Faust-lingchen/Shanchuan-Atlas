// Local-only version store. JSON exports carry a compressed, self-contained
// snapshot, independent of IndexedDB and any later changes to the generator.
const grids={meters:Float32Array,elevation:Uint8Array,mask:Uint8Array,shade:Uint8Array,biome:Uint8Array,
  rainfall:Uint8Array,temperature:Int8Array,depth:Uint8Array,locks:Uint8Array};
let saveTimer,dbOpen,writing=false,waiting=false;
function initRecords(){
  $("autoSave").onchange=()=>{
    if(!$("autoSave").checked){clearTimeout(saveTimer);$("saveStatus").textContent="自动保存已关";}
    else queueSave();
  };
  $("checkpoint").onclick=()=>keepVersion(false);
  $("reloadHistory").onclick=listHistory;
  document.addEventListener("change",e=>{
    if(e.target.closest("#terrainCompare,#censusDialog"))return;
    if(e.target.matches("input,select")&&!e.target.matches("#file,#layerFile,#riverList,#autoSave,#rsRoute,#rsLimit,#rsMarks"))queueSave();
  });
  document.addEventListener("click",e=>{
    if(e.target.closest("#topoReset,#resetPens,#waterDefault,#geoReset,#reset,#dice"))queueSave();
  });
}
function queueSave(){
  clearTimeout(saveTimer);
  if(!w||!$("autoSave").checked||!studio)return;
  $("saveStatus").textContent="待保存";
  saveTimer=setTimeout(()=>keepVersion(true),1800);
}
function collectProject(){
  const detail={display:studio.display,settlements:settlements.settings(),population:population.settings(),routes:routes.settings(),districts:districts.settings(),places:studio.places,png:pngExport.settings(),geography:mapGuides.settings(),tools:workspaceTools(),pending:[...pendingEdits],climateView:climateUI.options(),circulation:circulation.settings(),ecology:ecoUiState(),annotations:markEdits,bands:studio.bands,layers:studio.layers,bar:$("barOn").checked,km:+$("mapKm").value,
    profile,modified,dirty:dirtyMap,tab:tab==="basin"?"relief":tab,localSeed:$("localSeed").value};
  // Keep the 4.2 snapshot byte layout readable by earlier clients.
  return {type:"az-relief-4.2",version:"4.12.0",heightSource:heightInput?.source,sim:simConfig(),topography:readTopo(),preferTopo,layers:projectLayers(),label,
    png:base.toDataURL(),cfg:settings(),sea,invert:$("invert").checked,streams:$("streams").checked,
    studio:structuredClone(detail)};
}
async function encoded(buffers){
  let b=new Blob(buffers),gzip=!!window.CompressionStream;
  if(gzip)b=await new Response(b.stream().pipeThrough(new CompressionStream("gzip"))).blob();
  const data=await new Promise((ok,fail)=>{
    const rd=new FileReader();rd.onload=()=>ok(rd.result.split(",")[1]);rd.onerror=fail;rd.readAsDataURL(b);
  });
  return {gzip,data};
}
async function decode(raw,size){
  if(typeof raw?.data!=="string"||raw.data.length>2*size+1000)throw Error("Invalid block");
  const binary=atob(raw.data),a=new Uint8Array(binary.length);
  for(let i=0;i<a.length;i++)a[i]=binary.charCodeAt(i);
  if(!raw.gzip){if(a.length!==size)throw Error("Invalid length");return a;}
  const r=new Blob([a]).stream().pipeThrough(new DecompressionStream("gzip")).getReader();
  const bytes=new Uint8Array(size);let pos=0;
  while(true){
    const {value,done}=await r.read();if(done)break;
    if(value.length+pos>size){await r.cancel();throw Error("Invalid length");}
    bytes.set(value,pos);pos+=value.length;
  }
  if(pos!==size)throw Error("Short block");return bytes;
}
async function packProject(){
  const doc=collectProject();
  if(model){
    const snap={w,h,created:model.created,lakes:model.lakes,gridCount:model.gridCount,rivers:structuredClone(model.rivers)};
    const bytes=Object.keys(grids).map(key=>key==="locks"?locks:model[key]);
    if(model.habitat){snap.ecoVersion=1;bytes.push(model.habitat);}
    snap.climate=structuredClone(model.climate);snap.ecoSpec=structuredClone(model.ecoSpec);
    if(model.link){
      const {base,spec,stale}=model.link;
      snap.link={version:1,spec,stale:!!stale,habitat:!!base.habitat,ecoSpec:structuredClone(base.ecoSpec)};
      bytes.push(base.temperature,base.rainfall,base.biome);
      if(base.habitat)bytes.push(base.habitat);
    }
    // Keep the fixed-layout snapshot readable in older versions. A sparse
    // bit mask for sub-grid island estimates compresses independently.
    const flags=model.rainEstimated;
    snap.fields=await encoded(bytes);
    if(flags?.some(Boolean))snap.rainEstimated=await encoded([flags]);
    doc.studio.snapshot=snap;
  }
  return doc;
}
async function exportProject(){
  if(routes.pending())return hint("请先应用或取消线路修改。");
  if(!w||worker||stroke||drawing)return hint("请等待当前操作结束。");
  districts.flushEntry();
  if(districts.unfinished())return hint("请先闭合或取消政区草图。");
  if(branch.length)return hint("请先完成或取消未画完的河道。");
  try{
    const doc=await packProject();
    download(new Blob([JSON.stringify(doc)],{type:"application/json"}),"Shanchuan-Atlas-v4.12.0.json");
  }catch(e){console.error(e);hint("工程打包失败，建议检查可用内存。");}
}
async function floatPackage(){
  if(!model)return;
  const grid={format:"Float32-LE",units:"m",rowOrder:"north-to-south",water:0,w,h,mapWidthKm:kmStep()*w};
  Object.assign(grid,{geography:mapGuides.settings(),cfg:settings(),sim:simConfig(),topography:readTopo()});
  grid.samples=await encoded([model.meters]);
  download(new Blob([JSON.stringify(grid)],{type:"application/json"}),"heights-f32.json");
}
function validPath(r){
  return Number.isInteger(r.id)&&r.id>0&&Number.isInteger(r.parent)&&r.parent>=0&&
    typeof r.sink==="string"&&/^[a-z]+$/i.test(r.sink)&&
    Number.isFinite(r.discharge)&&r.discharge>=0&&
    (r.outflow==null||Number.isFinite(r.outflow))&&(r.factor==null||Number.isFinite(r.factor)&&r.factor>=.1&&r.factor<=3.5)&&
    (!r.name||typeof r.name==="string")&&Array.isArray(r.path)&&r.path.length>=2&&
    r.path.every(p=>Array.isArray(p)&&p.length===2&&p.every(v=>Number.isFinite(v)&&Math.abs(v)<12000))&&
    Array.isArray(r.flux)&&r.flux.length===r.path.length&&r.flux.every(Number.isFinite);
}
async function restoreModel(doc,id){
  const s=doc.studio.snapshot;
  if(s.w!==w||s.h!==h||!Array.isArray(s.rivers)||!s.rivers.every(validPath))throw Error("Invalid river or size");
  const linked=s.link?.version===1;
  const extra=linked?(s.link.habitat?7:3):0;
  const n=w*h,bytes=await decode(s.fields,n*Object.values(grids).reduce((a,t)=>a+t.BYTES_PER_ELEMENT,extra+(s.ecoVersion===1?4:0)));
  const rainEstimated=s.rainEstimated?await decode(s.rainEstimated,Math.ceil(n/8)):null;
  if(id!==readID)return;
  const m={w,h,rainEstimated,rivers:s.rivers,warnings:[],created:+s.created||0,gridCount:+s.gridCount||0,lakes:+s.lakes||0,deltas:s.rivers.filter(r=>r.delta).length};
  let offset=0;
  for(const [key,C] of Object.entries(grids)){
    m[key]=new C(bytes.buffer,offset,n).slice();offset+=n*C.BYTES_PER_ELEMENT;
  }
  for(let i=0;i<n;i++)if(!(m.meters[i]>=0&&m.meters[i]<=9000)||m.mask[i]>1||m.biome[i]>=bioNames.length||!!m.meters[i]!==!!m.mask[i])throw Error("Invalid grid");
  if(s.ecoVersion===1){
    m.habitat=new Uint32Array(bytes.slice(offset,offset+4*n).buffer);offset+=4*n;
    for(let i=0;i<n;i++)if((!m.mask[i]&&m.habitat[i])||(m.habitat[i]&&dominantHabitat(m.habitat[i])!==m.biome[i]))throw Error("Invalid habitat");
  }
  const climate={...doc.cfg,...doc.sim,...s.climate};
  // The applied bounds can differ from the pending settings in a saved edit.
  const applied=s.climate?.latN!=null?s.climate:s.climate?.lat!=null?{lat:numIn(s.climate.lat,-45,45,22)}:doc.cfg;
  m.climate={...latitudeBounds(applied),season:numIn(climate.season,-1,1,0),current:numIn(climate.current,-100,100,0)};
  m.ecoSpec=validEcoSpec(s.ecoSpec||{seed:doc.cfg.seed});
  if(m.habitat&&s.ecoSpec?.boundary==null)m.ecoSpec.boundary=s.ecoSpec?.cleanWetlands===true?0:-1;
  if(linked){
    const p=s.link.spec;
    if(!p||!m.habitat)throw Error("Missing climate state");
    const spec={...latitudeBounds(m.climate),current:m.climate.current,season:numIn(p.season,-1,1,0),
      turn:numIn(p.turn,-90,90,0),terrain:numIn(p.terrain,0,100,85),monsoon:numIn(p.monsoon,0,100,35),strength:numIn(p.strength,10,100,100)};
    const base={temperature:new Int8Array(bytes.buffer,offset,n).slice(),rainfall:bytes.slice(offset+n,offset+2*n),
      biome:bytes.slice(offset+2*n,offset+3*n),ecoSpec:validEcoSpec(s.link.ecoSpec)};
    if(s.link.habitat)base.habitat=new Uint32Array(bytes.slice(offset+3*n).buffer);
    for(let i=0;i<n;i++)if(base.biome[i]>=bioNames.length||(!m.mask[i]&&(base.habitat?.[i]||base.biome[i]))||
      (base.habitat?.[i]&&dominantHabitat(base.habitat[i])!==base.biome[i]))throw Error("Invalid climate reference");
    m.link={base,spec,stale:s.link.stale===true};
  }
  locks=m.locks;delete m.locks;
  model=m;dirtyMap=false;modified=!!doc.studio.modified;
  applyMask(m.mask);$("localSeed").value=String(doc.studio.localSeed??"271828").slice(0,45);
  $("stats").textContent="已恢复工程　·　"+m.rivers.length+" 段河道　·　"+w+" × "+h;
  $("save").disabled=false;exportMenu.refresh();
  const next=["relief","topo","rain","biome","elev","temp","climate","political","population"].includes(doc.studio.tab)?doc.studio.tab:"relief";
  const raw=["source","mask"].includes(doc.studio.tab)&&doc.studio.display;
  if(raw)show(doc.studio.tab);
  else if(next==="climate"&&m.link){switchPane("simulation");show("climate");}
  else if(next==="population")switchPane("population");else if(next==="political")switchPane("districts");else if(next==="temp")mapGuides.open();else if(next==="topo")switchPane("atlas");else if(next==="biome")switchPane("ecology");else show(next);
  afterModel(!!raw);
  updateTopoPanel();
  if(doc.studio.dirty){
    const edits=doc.studio.pending;
    if(Array.isArray(edits))for(const k of edits)if(typeof k==="string")pendingEdits.add(k);
    outOfDate(pendingEdits.values().next().value||"map");hint("已恢复上次地图，另有尚未生成的参数。");}
  else hint(doc.missing.length?"已读取工程。缺少的参数已补齐，详见底图面板。":"已恢复工程参数、高程与河道。",2600);
  rebuildState();
}
function vault(){
  return dbOpen??=new Promise((ok,fail)=>{
    if(!window.indexedDB)return fail(Error("IndexedDB"));
    const q=indexedDB.open("azgaar-relief-39",1);
    q.onupgradeneeded=()=>{q.result.createObjectStore("info");q.result.createObjectStore("data");};
    q.onsuccess=()=>ok(q.result);q.onerror=()=>fail(q.error);
  });
}
async function storeGet(store,key){
  const db=await vault();
  return new Promise((ok,fail)=>{
    const o=db.transaction(store).objectStore(store);
    const q=key===undefined?o.getAll():o.get(key);
    q.onerror=()=>fail(q.error);q.onsuccess=()=>ok(q.result);
  });
}
async function transaction(fn){
  const db=await vault();
  return new Promise((ok,fail)=>{
    const t=db.transaction(["data","info"],"readwrite");
    t.oncomplete=ok;t.onabort=()=>fail(t.error);t.onerror=()=>fail(t.error);
    fn(t.objectStore("data"),t.objectStore("info"));
  });
}
async function keepVersion(auto){
  if(!w||!studio)return;
  if(worker||stroke||drawing){
    if(auto)queueSave();else hint("请等待此次操作完成。");
    return;
  }
  if(writing){if(auto)waiting=true;else hint("正在保存，请稍后再试。");return;}
  clearTimeout(saveTimer);writing=true;
  const old=session;
  try{
    const time=Date.now(),doc=await packProject();
    const info={time,auto,name:doc.label};
    const earlier=(await storeGet("info")).filter(v=>v.auto).sort((a,b)=>b.time-a.time);
    await transaction((data,meta)=>{
      data.put(doc,time);meta.put(info,time);
      if(auto)for(const item of earlier.slice(4)){data.delete(item.time);meta.delete(item.time);}
    });
    if(old===session){
      const status=(auto?"已自动保存 ":"版本已保存 ")+new Date(time).toLocaleTimeString("zh-CN");
      $("saveState").textContent=$("saveStatus").textContent=status;
      if(pane==="organize")listHistory();
    }
  }catch(e){
    $("saveState").textContent=$("saveStatus").textContent="本地保存失败，请下载工程";
    hint("浏览器存储不可用或空间不足，请下载 JSON 工程。");
  }finally{writing=false;if(waiting){waiting=false;queueSave();}}
}
async function listHistory(){
  const root=$("previous");
  try{
    const list=(await storeGet("info")).sort((a,b)=>b.time-a.time);
    root.replaceChildren();if(!list.length)root.textContent="还没有历史版本";
    for(const item of list){
      const row=document.createElement("div");row.className="version";
      const title=document.createElement("span");title.textContent=(item.auto?"自动":"手动")+" · "+new Date(item.time).toLocaleString("zh-CN")+"　"+item.name;
      const open=document.createElement("button"),remove=document.createElement("button");
      open.textContent="恢复";remove.textContent="删除";
      open.onclick=()=>ask("恢复此版本将替换当前工作区。未保存的修改会丢失。",async()=>{
        const doc=await storeGet("data",item.time);
        if(!doc)return hint("该版本已失效。");
        try{await openDocument(doc,doc.label);}catch{hint("本地版本的参数格式无效。");}
      });
      remove.onclick=()=>ask("删除这一个本地版本？",async()=>{
        await transaction((data,meta)=>{data.delete(item.time);meta.delete(item.time);});listHistory();
      });
      row.append(title,open,remove);root.append(row);
    }
  }catch{root.textContent="无法访问本地历史，请使用 JSON 文件。";}
}