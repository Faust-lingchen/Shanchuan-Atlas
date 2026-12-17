let markEdits={pins:[],hidden:[]},markPast=[],markNext=[],markTool="pan",markDrag=null,previewMarks=null;
const markHelp={
  pan:"指向等高线可在底栏读数。密集处的数字由引线连至对应位置，▲ 为峰顶，单位为米。",
  line:"点击等高线补上沿线数字，自动吸附到最近一条可见等高线。放大后更容易选准。",
  spot:"点陆地放置测点，数值取该点的原始高程。移动数字时测点保持原位。",
  move:"拖动数字。放在原等高线附近会重新贴线，移远时保留原锚点并画引线。",
  remove:"点击要隐藏的数字，或点击峰顶三角形、测点圆点。可撤销。"
};
function hasMarkEdits(){return !!(markEdits.pins.length||markEdits.hidden.length);}
function markControls(){
  const active=$("topoLines").checked&&$("topoLabels").checked;
  const unit=Math.max(.72,Math.max(w||0,h||0)/1200);
  $("markFontVal").textContent=+Math.max(5,+$("markFont").value*unit).toFixed(1)+" px";
  $("markDensityVal").textContent=$("markDensity").value+"%";
  $("markMinVal").textContent=$("markMin").value+" m";
  $("markLimitVal").textContent=$("markLimit").value;
  for(const id of ["markEvery","markDensity","markFont","markCurve","markGap","markLeaders","markBalance","markPeaks","markMin","markLimit"])
    $(id).disabled=!active||(["markMin","markLimit"].includes(id)&&!$("markPeaks").checked);
  $("markProbe").disabled=!$("topoLines").checked;
  $("markUndo").disabled=!markPast.length;$("markRedo").disabled=!markNext.length;
  $("resetMarks").disabled=!hasMarkEdits();
  for(const el of document.querySelectorAll("[data-mark]"))el.disabled=el.dataset.mark!=="pan"&&(!model||!active);
  if(!active&&markTool!=="pan")selectMark("pan");
  if(!model)$("markReport").textContent="生成地形后可在地图上标注。";
}
function reportMarks(d){
  if(!d.cfg.topoLabels||!d.cfg.topoLines)markCache=null;
  const paths=d.paths.filter(l=>!d.cfg.topoOnly||!(l.iso%d.major));
  clearContourProbe();
  const geo=previewMarks=markLayout(d,paths);
  geo.owner=model.elevation;geo.vector=!!d.byLevel;
  const enabled=d.cfg.topoLabels&&d.cfg.topoLines;
  if(!enabled&&d.cfg.topoLines&&d.cfg.markProbe)geo.room=contourIndex(d,paths);
  const invisible=!!d.byLevel&&!labelLayerOn();
  const line=geo.labels.filter(l=>l.type==="line"),count=new Set(line.map(l=>l.iso)).size;
  const moved=line.filter(l=>l.detached).length;
  const peaks=geo.labels.filter(l=>l.type==="peak").length,spots=geo.labels.length-line.length-peaks;
  const every=markLevel(d),asked=Number(d.cfg.markEvery);
  const info=(asked>1&&asked!==every?"已对齐现有等高线，":"")+"每 "+every+" m · 已标 "+count+" 档";
  $("markReport").textContent=!enabled?"请同时开启等高线与高程注记。":invisible?"标高图层已隐藏，请在图层存档中开启。":
    info+"\n沿线 "+(line.length-moved)+"　引线 "+moved+"　▲ "+peaks+"　● "+spots;
  $("markSummary").textContent=!enabled||invisible?"已隐藏":line.length+" 处 · "+peaks+" 峰";
  markControls();
}
function selectMark(k){
  markTool=k;markDrag=null;$("markGhost").hidden=true;
  for(const b of document.querySelectorAll("[data-mark]"))b.classList.toggle("selected",b.dataset.mark===k);
  $("markHelp").textContent=markHelp[k];
  if(pane==="atlas")stage.style.cursor=k==="pan"?"grab":k==="move"?"move":"crosshair";
}
function loadMarks(data){
  const valid=p=>p&&["line","peak","spot"].includes(p.type)&&Number.isInteger(p.iso)&&p.iso>=0&&p.iso<=9000&&
    Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.y>=0&&p.x<w&&p.y<h&&
    (p.tx==null||Number.isFinite(p.tx)&&Number.isFinite(p.ty)&&p.tx>=0&&p.tx<w&&p.ty>=0&&p.ty<h);
  const read=list=>Array.isArray(list)?list.filter(valid).map(({x,y,iso,type,tx,ty})=>({x,y,iso,type,...(tx==null?{}:{tx,ty})})):[];
  markEdits={pins:read(data?.pins),hidden:read(data?.hidden)};markPast=[];markNext=[];
  markCache=null;previewMarks=null;selectMark("pan");markControls();
}
function markChanged(){
  markControls();refreshTopo();queueSave();
}
function editMarks(fn){
  markPast.push(structuredClone(markEdits));if(markPast.length>40)markPast.shift();
  markNext=[];fn();markChanged();
}
function recallMarks(forward){
  const from=forward?markNext:markPast,to=forward?markPast:markNext;
  if(!from.length||worker)return;
  to.push(markEdits);markEdits=from.pop();markChanged();
}
function markAnchor(l){return {type:l.type,iso:l.iso,x:l.x,y:l.y};}
function hideMark(l){
  if(l.pin!=null)markEdits.pins.splice(l.pin,1);
  else markEdits.hidden.push({...markAnchor(l),...(l.detached?{tx:l.tx,ty:l.ty}:{})});
}
function markMouse(e){
  const rect=canvas.getBoundingClientRect(),k=w/rect.width;
  const x=(e.clientX-rect.left)*k,y=(e.clientY-rect.top)*k;
  return {x,y,k,inMap:x>=0&&x<w&&y>=0&&y<h};
}
function hitMark(p,geo){
  let best=null,min=Infinity;
  for(const l of geo.labels){
    const d=Math.min(...l.glyphs.map(g=>Math.hypot(p.x-g.x,p.y-g.y)),Math.hypot(p.x-l.x,p.y-l.y));
    if(d<min&&d<Math.max(8*p.k,geo.size*.75)){min=d;best=l;}
  }
  return best;
}
function markDown(e){
  if(pane!=="atlas"||tab!=="topo"||!model||worker||!previewMarks||spaceHeld||markTool==="pan"||markDrag||e.button!==0||e.target.closest("button,#legend,#busy"))return;
  const p=markMouse(e);if(!p.inMap)return;
  e.preventDefault();e.stopImmediatePropagation();
  if(!svgBox.hidden&&!labelLayerOn())return hint("请先在图层存档中显示标高图层。");
  const geo=previewMarks,size=geo.size;
  if(markTool==="line"){
    if(!svgBox.hidden&&!studio.layers.some(l=>l.id==="contour-lines"&&l.on&&l.opacity>0))return hint("请先显示等高线图层。");
    // Replacing a deleted callout at its former text location should
    // restore the original contour, even when the text was offshore.
    const removed=markEdits.hidden.findLast(l=>l.type==="line"&&l.tx!=null&&Math.hypot(l.tx-p.x,l.ty-p.y)<size*.7);
    if(removed&&closestMarkLine(geo.paths,removed.x,removed.y,2,removed.iso,size,$("markCurve").checked)){
      editMarks(()=>{markEdits.pins.push(removed);markEdits.hidden.splice(markEdits.hidden.indexOf(removed),1);});
      return;
    }
    const a=closestMarkLine(geo.paths,p.x,p.y,Math.max(2,p.k*10),null,size,$("markCurve").checked);
    if(!a)return hint("没有选中等高线，请靠近线条点击。");
    if(a.chain.len<markWidth(a.iso,size)*1.6||!markFits(a,size))return hint("此处空间不足，试试附近较长的线段。");
    if(markEdits.pins.some(l=>Math.hypot((l.tx??l.x)-a.x,(l.ty??l.y)-a.y)<size*2))return hint("太靠近已有的手动标注。");
    const crowded=!geo.room.clear(a,size);
    const out=crowded&&$("markLeaders").checked&&openCallout([a],size,geo.room,channelPixels(),geo.labels,5);
    editMarks(()=>markEdits.pins.push({...markAnchor(a),...(out?{tx:out.tx,ty:out.ty}:{})}));
    if(crowded&&!out)hint("此处线条密集，请用「移动文字」将数字拖至空白处。");
    return;
  }
  if(markTool==="spot"){
    if(!nearLand(p.x,p.y))return hint("请在陆地上选取测点。");
    const x=Math.floor(p.x)+.5,y=Math.floor(p.y)+.5,iso=Math.round(model.meters[Math.floor(y)*w+Math.floor(x)]);
    const spot=placePoint(x,y,iso,"spot",size,a=>geo.labels.some(l=>l.pin!=null&&Math.hypot(l.tx-a.tx,l.ty-a.ty)<size*2.5));
    if(!spot)return hint("此处空间不足，请稍微移动测点。");
    editMarks(()=>markEdits.pins.push({...markAnchor(spot),tx:spot.tx,ty:spot.ty}));return;
  }
  const item=hitMark(p,geo);if(!item)return hint("请点选已有数字。");
  if(markTool==="remove"){editMarks(()=>hideMark(item));return;}
  markDrag={item,id:e.pointerId,p};
  stage.setPointerCapture(e.pointerId);
  const ghost=$("markGhost");
  ghost.textContent=item.iso;ghost.hidden=false;ghost.style.fontSize=Math.max(10,size/p.k)+"px";moveMark(e);
}
function moveMark(e){
  if(!markDrag||markDrag.id!==e.pointerId)return;
  const ghost=$("markGhost");ghost.style.left=e.clientX+"px";ghost.style.top=e.clientY+"px";
}
function finishMark(e){
  if(!markDrag||markDrag.id!==e.pointerId)return;
  const {item,p:start}=markDrag,p=markMouse(e);markDrag=null;$("markGhost").hidden=true;
  if(e.type!=="pointerup"||!p.inMap||Math.hypot(p.x-start.x,p.y-start.y)<p.k*2)return;
  const size=previewMarks.size;
  let next;
  if(item.type==="line"){
    const snapped=closestMarkLine(previewMarks.paths,p.x,p.y,Math.max(2,Math.min(9,p.k*7)),item.iso,size,$("markCurve").checked);
    if(snapped&&markFits(snapped,size)&&snapped.chain.len>markWidth(item.iso,size)*1.6)next=markAnchor(snapped);
  }
  if(!next){
    const pad=markWidth(item.iso,size)*.5+1;
    next={...markAnchor(item),tx:clamp(p.x,pad,w-pad),ty:clamp(p.y,size*.55,h-size*.55)};
  }
  editMarks(()=>{hideMark(item);markEdits.pins.push(next);});
}
function initMarks(){
  document.querySelectorAll("[data-mark]").forEach(b=>b.onclick=()=>selectMark(b.dataset.mark));
  const panel=$("annotationTools"),aside=$("panelScroll");
  // The annotation card is now the final section. Reserve enough scroll
  // space for the shortcut to align it with the top of a tall inspector.
  const alignCard=()=>{panel.style.minHeight=Math.max(0,aside.clientHeight-20)+"px";};
  new ResizeObserver(()=>{if(panel.style.minHeight)alignCard();}).observe(aside);
  $("markShortcut").onclick=()=>{
    alignCard();
    aside.scrollTop+=panel.getBoundingClientRect().top-aside.getBoundingClientRect().top-10;
  };
  $("markUndo").onclick=()=>recallMarks(false);$("markRedo").onclick=()=>recallMarks(true);
  $("resetMarks").onclick=()=>editMarks(()=>markEdits={pins:[],hidden:[]});
  stage.addEventListener("pointerdown",markDown,true);stage.addEventListener("pointermove",moveMark,true);
  for(const k of ["pointerup","pointercancel","lostpointercapture"])stage.addEventListener(k,finishMark,true);
  document.addEventListener("keydown",e=>{
    if(e.target.closest("#downloads")&&(!$("menu").hidden||e.code==="Space"))return;
    if(pane!=="atlas"||tab!=="topo"||e.target.matches("input,select,textarea")||$("keyPopup").open)return;
    if(e.key==="Escape"){selectMark("pan");return;}
    if(markTool!=="pan"&&e.code==="Space"){spaceHeld=true;e.preventDefault();}
    if((e.ctrlKey||e.metaKey)&&["z","y"].includes(e.key)){e.preventDefault();recallMarks(e.key==="y"||e.shiftKey);}
  });
}
