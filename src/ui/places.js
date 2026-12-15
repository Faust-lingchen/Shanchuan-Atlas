const places=(()=>{
  const A=placeArt,S=placeSheet;
  const state=()=>studio.places,items=()=>state().items,locked=o=>S.layer(S.group(o)).locked;
  const current=()=>items()[selected]||draftName;
  const root=$("places"),handlesBox=$("pnHandles");
  const fields={pnName:"name",pnAlias:"alias",pnFont:"font",pnFamily:"family",pnSymbol:"symbol",pnContrast:"autoHalo",pnColor:"color",pnHalo:"halo",pnBold:"bold",pnMin:"min",pnPeak:"peak",pnSnap:"snap"};
  const pens={size:["字号",9,64,1,""],width:["描边",0,6,.5,""],gap:["字距",0,24,1,""],angle:["角度",-90,90,1,"°"],bend:["弧度",-80,80,1,"%"]};
  const snapLabels={river:"沿附近河道估算走向",lake:"放置到湖内宽阔处",range:"沿附近高地估算走向",strait:"沿海峡水面估算走向"};
  let selected=-1,draftName,armed=false,view="edit",dragName=null,lastInput=null;
  let history=[],redo=[],checked=new Set(),handlePoints=[],lastSaved=null;
  function saveBar(){
    const save=$("pnSave"),note=$("pnSaveNote");
    const active=pane==="places"&&view==="edit"&&selected>=0&&!armed&&!!model&&!worker;
    save.hidden=note.hidden=!active;
    save.parentElement.classList.toggle("pnSaveBar",active);
    if(!active)return;
    const o=current();
    save.textContent=locked(o)?"结束查看":"保存地名";
    const name=o.name.trim();
    note.textContent=(locked(o)?"正在查看「":"正在编辑「")+(name.length>10?name.slice(0,10)+"…":name)+"」";
    note.title=o.name;
  }
  // Edits already live in the indexed entry so previews, undo and autosave
  // stay in sync. Finishing must never append a second entry or export a file.
  function finishName(){
    if(pane!=="places"||view!=="edit"||selected<0||armed||worker||dragName||!model)return;
    const o=items()[selected];
    if(!o)return;
    const readonly=locked(o);
    if(!readonly){
      if(!$("pnName").value.trim()){
        $("pnName").focus();hint("请先填写地名。");return;
      }
      lastSaved=o;
      queueSave();
    }
    checked.clear();$("pnQuery").value=$("pnFilter").value="";
    draftName=A.make({kind:o.kind});
    select(-1);
    changeView("index");
    if(!readonly){
      const row=$("pnRows").querySelector(".pnSavedRow");
      if(row)$("pnRows").scrollTop+=row.getBoundingClientRect().top-$("pnRows").getBoundingClientRect().top;
      $("pnSaved").focus({preventScroll:true});
      hint("已保存「"+o.name.trim()+"」，已退出编辑。",2200);
    }
  }
  function reset(data){
    lastSaved=null;S.load(data);history=[];redo=[];checked.clear();
    $("pnQuery").value=$("pnFilter").value="";
    dragName=null;lastInput=null;selected=-1;armed=false;
    draftName=A.make();view="edit";
    $("pnVisible").checked=state().visible;
    $("pnPresetName").value="";updatePresets(0);ui();changeView(view);
  }
  function remember(){
    history.push({items:structuredClone(items()),selected});
    if(history.length>32)history.shift();
    redo=[];lastInput=null;
  }
  function undo(forward=false){
    const from=forward?redo:history,to=forward?history:redo;
    if(!from.length||dragName)return;
    const back=from.at(-1);
    for(const l of state().stack.filter(l=>l.locked)){
      const group=a=>JSON.stringify(a.filter(o=>S.group(o)===l.id));
      if(group(back.items)!==group(items()))return hint("请先解锁「"+A.groups[l.id]+"」。");
    }
    to.push({items:items(),selected});from.pop();
    state().items=back.items;selected=back.selected;lastInput=null;armed=false;checked.clear();changed();
  }
  function changed(repaint=true){
    lastSaved=null;
    if(repaint)ui();
    S.refresh();queueSave();
    if(view==="index")directory();
  }
  function instruction(){
    const o=current(),layer=S.layer(S.group(o));
    let msg=selected<0?"输入名称后放置，拖动空白处平移地图。":mapGuides.coords(o)+" · "+(o.manual?"手动位置":"自动避让");
    if(armed)msg="点击地图确定位置，按 Esc 取消。";
    else if(locked(o))msg="图层已锁定，前往「图层」解锁后编辑。";
    else if(!state().visible||!layer.on||!layer.opacity||!o.on)msg="地名已隐藏。请检查名录和图层的显示开关。";
    else if(o.min>zoom)msg="放大至 "+Math.round(o.min*100)+"% 后显示。";
    else if(selected>=0)msg+=A.point(o.kind)?"。拖动文字或圆点，菱形手柄调整弧度。":"。拖动文字定位，菱形手柄调整弧度。";
    $("pnHint").textContent=msg;
    $("pnPlace").textContent=armed?"取消放置":"在图上放置";
    $("pnPlace").hidden=selected>=0&&!armed;
    $("pnEditButtons").hidden=selected<0||armed;
    if(pane==="places"&&!drag)stage.style.cursor=armed?"crosshair":"";
    saveBar();
  }
  function ui(){
    const o=current(),fixed=locked(o)&&selected>=0;
    if(!root.hidden&&selected<0&&view==="edit")$("pnName").placeholder="输入"+A.types[o.kind][0]+"名称";
    $("pnTitle").textContent=selected<0?"新建地名":"编辑地名";
    $("pnListUndo").disabled=$("pnUndo").disabled=!history.length;
    $("pnListRedo").disabled=$("pnRedo").disabled=!redo.length;
    $("pnAuto").disabled=fixed||selected<0||!o.manual;
    $("pnMove").disabled=$("pnDelete").disabled=$("pnResetStyle").disabled=fixed;
    $("pnTotal").textContent=items().length;
    $("pnDemo").hidden=label!=="海岬群岛 · 示例.png"||w!==1514||h!==744||!!items().length;
    $("pnPeakRow").hidden=o.kind!=="peak";$("pnSnapRow").hidden=!snapLabels[o.kind];
    $("pnSnapLabel").textContent=snapLabels[o.kind]||"";
    for(const b of $("pnKinds").children){
      b.setAttribute("aria-pressed",String(b.dataset.kind===o.kind));
      b.disabled=fixed;
    }
    for(const [id,key] of Object.entries(fields)){
      const input=$(id);input.disabled=fixed;
      if(input.type==="checkbox")input.checked=o[key];else input.value=o[key];
      if(pens[key])input.nextElementSibling.value=o[key]+pens[key][4];
    }
    $("pnSymbolRow").hidden=!A.point(o.kind);
    $("pnHalo").disabled=fixed||o.autoHalo;
    $("pnPresetApply").disabled=fixed||!state().presets.length;
    instruction();
  }
  function select(idx){
    if(idx>=0)lastSaved=null;
    selected=idx;armed=false;lastInput=null;
    ui();handles();
  }
  function fresh(source={}){
    draftName=A.make({...source,on:true,manual:false,dx:0,dy:0});select(-1);
    changeView("edit");$("pnName").focus({preventScroll:true});$("pnName").select();
  }
  function drawStack(){
    const el=$("pnLayers");
    renderLayerList(el,state().stack,A.groups,el.dataset.open,()=>{
      S.applyStack();ui();changed(false);
    });
  }
  function changeView(v){
    view=v;
    if(v!=="index")lastSaved=null;
    if(v!=="edit")armed=false;
    if(v==="index")ui();
    for(const b of root.querySelectorAll("[data-place-view]"))b.setAttribute("aria-pressed",String(b.dataset.placeView===view));
    $("pnEditor").hidden=v!=="edit";$("pnIndex").hidden=v!=="index";$("pnStack").hidden=v!=="stack";
    if(v==="index")directory();
    if(v==="stack"){
      drawStack();
      layersPanel();
    }
    if(pane==="places")$("panelScroll").scrollTop=0;
    instruction();handles();
  }
  function enter(){
    root.inert=!model||!!worker;
    if(pane==="places"){
      picking=false;$("pnBase").append($("vectorLayers"));
      ui();changeView(view);
    }else{
      $("layerHome").append($("vectorLayers"));lastSaved=null;armed=false;handlesBox.replaceChildren();
    }
  }
  function setKind(kind){
    const o=current();
    if(selected>=0&&(locked(o)||S.layer(A.types[kind][1]).locked))return hint("请先解锁该图层。");
    if(selected>=0)remember();
    Object.assign(o,A.make({kind,x:o.x,y:o.y,name:o.name,alias:o.alias,on:o.on,min:o.min,manual:o.manual,dx:o.dx,dy:o.dy}));
    if(selected>=0)changed();else ui();
  }
  function arm(){
    if(armed){armed=false;instruction();return;}
    const o=current();
    if(!o.name.trim()){$("pnName").focus();return hint("请先输入地名。");}
    if(locked(o))return hint("请在图层中解锁「"+A.groups[S.group(o)]+"」。");
    if(!S.active())show("relief");
    if(!S.layer(S.group(o)).on||!S.layer(S.group(o)).opacity)return hint("请先显示「"+A.groups[S.group(o)]+"」图层。");
    if(o.min>zoom){zoom=o.min;applyZoom();}
    state().visible=true;$("pnVisible").checked=true;armed=true;instruction();S.refresh();
  }
  function placeAt(p){
    if(selected<0&&items().length>=1500)return hint("本图最多保存 1500 个地名。");
    if(locked(current())||!current().name.trim())return;
    remember();
    const o=current();Object.assign(o,{x:p.x,y:p.y,dx:0,dy:0,manual:false,on:true});
    const aligned=!o.snap||A.align(o);
    if(!aligned)hint("此处没有合适的"+A.types[o.kind][0]+"形态，已保留点击位置与文字角度。");
    if(selected<0){selected=items().push({...o})-1;draftName=A.make({kind:o.kind});}
    armed=false;changed();
    if(aligned)hint("位置已确定。点「保存地名」结束编辑。",2600);
  }
  function remove(ids){
    if(!ids.size)return;
    remember();state().items=items().filter((o,i)=>!ids.has(i)||locked(o));
    checked.clear();draftName=A.make();selected=-1;armed=false;changed();
  }
  function directory(){
    const filter=$("pnFilter").value,q=$("pnQuery").value.trim().toLowerCase(),list=$("pnRows");
    list.replaceChildren();
    const saved=lastSaved&&!q&&!filter&&items().includes(lastSaved);
    $("pnSaved").hidden=!saved;
    if(saved){
      $("pnSavedText").textContent="已保存「"+lastSaved.name.trim()+"」";
      $("pnSavedDetail").textContent=$("autoSave").checked?"已退出编辑。点地名可再次编辑。":"已写入当前工程。自动保存已关，关闭前请下载工程。";
    }
    const rows=items().map((o,i)=>({o,i})).filter(({o})=>(!filter||o.kind===filter)&&(o.name+" "+o.alias).toLowerCase().includes(q));
    const tally=()=>{
      $("pnBulk").hidden=!checked.size;$("pnSummary").textContent=rows.length+" 条结果 · 已选 "+checked.size+" 条";
    };
    for(const {o,i} of rows){
      const line=document.createElement("div");line.className="pnItem";
      if(saved&&o===lastSaved)line.classList.add("pnSavedRow");
      const check=document.createElement("input");check.type="checkbox";check.disabled=locked(o);
      check.checked=checked.has(i);check.setAttribute("aria-label","选择"+o.name);
      check.onchange=()=>{if(check.checked)checked.add(i);else checked.delete(i);tally();};
      const name=document.createElement("button");name.textContent=o.name;name.title=o.alias||o.name;
      const note=document.createElement("small");note.textContent=A.types[o.kind][0]+" · "+mapGuides.coords(o);name.append(note);
      name.onclick=()=>{
        select(i);changeView("edit");
        zoom=Math.max(o.min,zoom,1.5);left=topY=0;applyZoom();
        const k=canvas.getBoundingClientRect().width/w;
        left=(w/2-o.x)*k;topY=(h/2-o.y)*k;applyZoom();
      };
      const eye=document.createElement("button");eye.textContent=o.on?"显示":"隐藏";eye.disabled=locked(o);
      eye.setAttribute("aria-pressed",String(o.on));eye.onclick=()=>{remember();o.on=!o.on;changed();};
      line.append(check,name,eye);list.append(line);
    }
    if(!rows.length)list.textContent=items().length?"没有匹配的地名。":"尚无地名，先在「地名标注」中添加。";
    $("pnAll").onclick=()=>{checked=new Set(rows.filter(p=>!locked(p.o)).map(p=>p.i));directory();};
    tally();
  }
  function importRivers(){
    if(S.layer("water").locked)return hint("请先解锁水域地名。");
    const names=new Set(items().filter(o=>o.kind==="river").map(o=>o.name));
    const group=[];
    for(const r of model.rivers){
      const name=r.name?.trim().slice(0,48);
      if(!name||names.has(name)||items().length+group.length>=1500)continue;
      const [x,y]=r.path[Math.floor(r.path.length/2)];
      const o=A.make({kind:"river",name,x,y});A.follow(o,[r],true);
      group.push(o);names.add(name);
    }
    if(!group.length)return hint("没有新的河名。可在「河道」中先命名。");
    remember();items().push(...group);changed();hint("已导入 "+group.length+" 条河名，可独立编辑。");
  }
  function handles(){
    handlesBox.replaceChildren();handlePoints=[];
    if(pane!=="places"||view!=="edit"||selected<0||!model)return;
    const m=S.boxes().find(m=>m.id===selected);
    if(!m||locked(m.o))return;
    const {cx,cy,rx,ry,cs,sn,half,bend,o}=m;
    const k=w/(canvas.getBoundingClientRect().width||w),r=4.5*k;
    const hx=cx+cs*half-sn*bend,hy=cy+sn*half+cs*bend;
    handlePoints=[{x:hx,y:hy,part:"bend"}];
    if(A.point(o.kind))handlePoints.push({x:o.x,y:o.y,part:"anchor"});
    handlesBox.innerHTML='<svg viewBox="0 0 '+w+' '+h+'" fill="none" stroke="#00796b" stroke-width="'+1.5*k+'">'+
      '<rect x="'+(cx-rx)+'" y="'+(cy-ry)+'" width="'+2*rx+'" height="'+2*ry+'" rx="'+r+'" stroke-dasharray="'+4*k+' '+3*k+'"/>'+
      (A.point(o.kind)?'<circle cx="'+o.x+'" cy="'+o.y+'" r="'+r+'" fill="#fff"/>':"")+'<rect transform="translate('+hx+' '+hy+') rotate(45)" x="'+(-r)+'" y="'+(-r)+'" width="'+2*r+'" height="'+2*r+'" fill="#ffdf98"/></svg>';
  }
  function begin(e){
    if(pane!=="places"||!model||worker||picking||e.button!==0||spaceHeld||dragName||!S.active())return;
    const p=markMouse(e);if(!p.inMap)return;
    if(armed){
      e.preventDefault();e.stopImmediatePropagation();placeAt(p);return;
    }
    const handle=handlePoints.find(a=>Math.hypot(p.x-a.x,p.y-a.y)<8*p.k);
    const hit=handle?{part:handle.part,m:S.boxes().find(m=>m.id===selected)}:S.pick(p);
    if(view==="stack"||!hit?.m)return;
    e.preventDefault();e.stopImmediatePropagation();
    const {m,part}=hit;
    select(m.id);if(view!=="edit")changeView("edit");
    dragName={id:e.pointerId,m,part,p,old:{...m.o},moved:false};
    stage.setPointerCapture(e.pointerId);stage.style.cursor="grabbing";
  }
  function move(e){
    const d=dragName;if(!d||e.pointerId!==d.id)return;
    e.stopImmediatePropagation();const p=markMouse(e),dx=p.x-d.p.x,dy=p.y-d.p.y;
    if(!d.moved&&Math.hypot(dx,dy)<2*p.k)return;
    if(!d.moved){remember();d.moved=true;}
    const {old,m,part}=d,o=m.o;
    if(part==="bend"){
      o.snap=false;
      o.bend=clamp(Math.round(old.bend+100*(dy*m.cs-dx*m.sn)/m.half),-80,80);
      $("pn_bend").value=o.bend;$("pn_bend").nextElementSibling.value=o.bend+"%";
    }else if(part==="anchor"){
      o.x=clamp(old.x+dx,0,w-.01);o.y=clamp(old.y+dy,0,h-.01);
      o.dx=o.dy=0;o.manual=false;
    }else{
      const x=clamp(m.cx+dx,0,w-.01),y=clamp(m.cy+dy,0,h-.01);
      if(!A.point(o.kind)){o.x=x;o.y=y;}
      o.dx=x-o.x;o.dy=y-o.y;o.manual=true;
    }
    S.refresh();
  }
  function stop(e){
    const d=dragName;if(!d||e.pointerId!==d.id)return;
    dragName=null;
    if(d.moved){
      if(e.type==="pointercancel"){Object.assign(d.m.o,d.old);history.pop();}
      changed();
    }
    stage.style.cursor="";handles();
  }
  function updatePresets(index){
    const el=$("pnPreset"),list=state().presets;
    el.replaceChildren();
    if(!list.length)el.add(new Option("暂无预设",""));
    list.forEach((t,i)=>el.add(new Option(t.title,i)));
    el.selectedIndex=Math.max(0,Math.min(index,el.length-1));
    $("pnPresetRemove").disabled=el.disabled=!list.length;
    $("pnPresetApply").disabled=!list.length||selected>=0&&locked(current());
  }
  function savePreset(){
    const list=state().presets,title=$("pnPresetName").value.trim();
    if(!title){$("pnPresetName").focus();return hint("请给预设起个名字。");}
    if(list.some(o=>o.title===title))return hint("这个预设名称已存在，请换个名字。");
    if(list.length>=32)return hint("当前工程最多支持 32 个预设。");
    list.push({title,...placeFiles.style(current())});
    $("pnPresetName").value="";updatePresets(list.length-1);queueSave();
    hint("「"+title+"」已保存到本工程。");
  }
  async function importTable(){
    const file=$("pnFile").files[0],project=state();$("pnFile").value="";
    if(!file||worker||!model)return;
    if(file.size>5*1024*1024)return hint("地名表不能超过 5 MB。");
    try{
      const body=await file.text();
      if(worker||!model||project!==state()||pane!=="places")return;
      const batch=placeFiles.parse(body,/\.json$/i.test(file.name));
      if(items().length+batch.length>1500)return hint("导入后将超过 1500 个地名，未导入。");
      if(batch.some(locked))return hint("表格中有锁定图层的地名，请先在「图层」解锁。");
      remember();items().push(...batch);checked.clear();lastSaved=null;
      $("pnQuery").value=$("pnFilter").value="";
      select(-1);changeView("index");changed(false);
      hint("已追加 "+batch.length+" 个地名，可在名录中撤销。");
    }catch(e){hint(e instanceof SyntaxError?"JSON 格式错误，未导入。":e.message);}
  }
  function init(){
    for(const [id,title] of Object.entries(A.symbols))$("pnSymbol").add(new Option(title,id));
    $("pnPresetSave").onclick=savePreset;
    $("pnPresetRemove").onclick=()=>{
      const list=state().presets,i=$("pnPreset").selectedIndex;
      if(!list[i])return;
      ask("删除「"+list[i].title+"」预设？已应用的地名样式会保留。",()=>{
        list.splice(i,1);updatePresets(i);queueSave();
      });
    };
    $("pnPresetApply").onclick=()=>{
      const preset=state().presets[$("pnPreset").selectedIndex],o=current();
      if(!preset||selected>=0&&locked(o))return;
      if(selected>=0)remember();
      Object.assign(o,placeFiles.style(preset));
      if(selected>=0)changed();else ui();
      hint("已应用「"+preset.title+"」。");
    };
    $("pnImportFile").onclick=()=>$("pnFile").click();
    $("pnFile").onchange=importTable;
    for(const [kind,[title,,,,,,path]] of Object.entries(A.types)){
      const b=document.createElement("button");b.dataset.kind=kind;
      b.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="'+path+'"/></svg>'+title;
      b.onclick=()=>setKind(kind);$("pnKinds").append(b);$("pnFilter").add(new Option(title,kind));
    }
    for(const [key,[title,min,max,step]] of Object.entries(pens)){
      const row=document.createElement("div");row.className="pen";const id="pn_"+key;
      row.innerHTML='<label for="'+id+'">'+title+'</label><input id="'+id+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'"><output for="'+id+'"></output>';
      fields[id]=key;$("pnPens").append(row);
    }
    for(const [id,key] of Object.entries(fields)){
      const el=$(id);
      el.oninput=()=>{
        const o=current();
        if(selected>=0&&locked(o))return;
        if(selected>=0&&lastInput!==el){remember();lastInput=el;}
        o[key]=el.type==="checkbox"?el.checked:el.type==="range"||key==="min"?+el.value:el.value;
        if(key==="family")o.family=A.family(el.value);
        if(key==="autoHalo")$("pnHalo").disabled=o.autoHalo;
        if((key==="angle"||key==="bend")&&snapLabels[o.kind])o.snap=$("pnSnap").checked=false;
        if(pens[key])el.nextElementSibling.value=o[key]+pens[key][4];
        if(selected>=0){
          if(key==="name"&&!o.name.trim())o.name=history.at(-1)?.items[selected]?.name||"未命名";
          $("pnUndo").disabled=false;$("pnRedo").disabled=true;
          changed(false);instruction();
        }
      };
      el.onchange=el.onblur=()=>{lastInput=null;if(id==="pnFamily")el.value=current().family;if(id==="pnName"&&!el.value.trim())el.value=current().name;};
    }
    for(const b of root.querySelectorAll("[data-place-view]"))b.onclick=()=>changeView(b.dataset.placeView);
    $("pnPlace").onclick=$("pnMove").onclick=arm;
    $("pnSave").onclick=finishName;
    $("pnAdd").onclick=()=>fresh({kind:current().kind});
    root.addEventListener("keydown",e=>{
      if(e.key==="Escape"&&armed){armed=false;instruction();}
    });
    $("pnName").onkeydown=$("pnAlias").onkeydown=e=>{
      if(e.key!=="Enter"||e.isComposing||e.keyCode===229||e.repeat)return;
      e.preventDefault();
      if(selected>=0&&!armed)finishName();
      else if(!armed)arm();
    };
    $("pnNew").onclick=()=>fresh({kind:current().kind});
    $("pnCopy").onclick=()=>fresh({...current()});
    $("pnDelete").onclick=()=>remove(new Set([selected]));
    $("pnAuto").onclick=()=>{remember();Object.assign(current(),{manual:false,dx:0,dy:0});changed();};
    $("pnResetStyle").onclick=()=>setKind(current().kind);
    $("pnListUndo").onclick=$("pnUndo").onclick=()=>undo();
    $("pnListRedo").onclick=$("pnRedo").onclick=()=>undo(true);
    $("pnVisible").onchange=()=>{state().visible=$("pnVisible").checked;changed();};
    $("pnQuery").oninput=$("pnFilter").onchange=()=>{lastSaved=null;checked.clear();directory();};
    $("pnImport").onclick=importRivers;
    $("pnNone").onclick=()=>{checked.clear();directory();};
    $("pnRemove").onclick=()=>ask("删除选中的 "+checked.size+" 个地名？锁定图层中的地名会保留。",()=>remove(checked));
    for(const id of ["pnShow","pnHide","pnApplyTint"])$(id).onclick=()=>{
      remember();for(const i of checked)if(!locked(items()[i])){
        if(id==="pnApplyTint")items()[i].color=$("pnTint").value;
        else items()[i].on=id==="pnShow";
      }
      changed();
    };
    const sources=new MutationObserver(()=>{
      if(pane==="places"&&view==="stack"&&model&&studio?.places)drawStack();
    });
    for(const id of ["gridOverlay","isothermOverlay","flowOverlay"])sources.observe($(id),{attributes:true,attributeFilter:["hidden"]});
    $("pnLayersReset").onclick=()=>{state().stack=A.newStack();S.applyStack();changed();changeView(view);};
    $("pnDemo").onclick=demo;
    stage.addEventListener("pointerdown",begin,true);stage.addEventListener("pointermove",move,true);
    for(const ev of ["pointerup","lostpointercapture","pointercancel"])stage.addEventListener(ev,stop,true);
    document.addEventListener("keydown",e=>{
    if(e.target.closest("#downloads")&&(!$("menu").hidden||e.code==="Space"))return;
      if(pane!=="places"||!model||document.querySelector("dialog[open]")||e.isComposing)return;
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="s"&&!e.altKey&&!e.shiftKey&&!$("pnSave").hidden){
        e.preventDefault();if(!e.repeat)finishName();return;
      }
      if(e.target.matches("input,select,textarea"))return;
      if(e.key==="Escape"){armed=false;instruction();}
      if((e.ctrlKey||e.metaKey)&&["z","y"].includes(e.key)){
        e.preventDefault();e.stopImmediatePropagation();undo(e.shiftKey||e.key==="y");
      }
      if(e.key==="Delete"&&selected>=0&&view==="edit"&&!locked(current()))remove(new Set([selected]));
    },true);
  }
  function demo(){
    if(items().length||label!=="海岬群岛 · 示例.png"||w!==1514||h!==744)return;
    remember();
    // Reference points on the bundled 1514 × 744 fictional archipelago only.
    const list=[
      ["capital","岬港","Cape Haven",741,194,0,0,22],
      ["sea","北澜海","",320,69,9,-10,30],
      ["strait","青屿海峡","",1027,391,-7,10,20],
      ["sea","南溟海","Meridian Sea",766,647,-8,10,28],
      ["region","白桦原","",1018,146,-8,5,25],
      ["range","云脊山脉","",301,437,12,-15,23],
      ["range","苍岭","",669,418,-35,12,20],
      ["lake","镜湖","",520,342,0,0,15],
      ["city","松溪","",416,252,0,0,17],
      ["city","鹭湾","",1005,330,0,0,18],
      ["city","西岬","",220,550,0,0,17],
      ["city","栖风","",912,158,0,0,17],
      ["river","绮川","",606,346,-58,8,16],
      ["peak","白石峰","",1108,517,0,0,17],
      ["island","青屿","Verdant Isle",1088,604,0,0,20]
    ];
    for(const [kind,name,alias,x,y,angle,bend,size] of list){
      const o=A.make({kind,name,alias,x:x*w/1514,y:y*h/744,angle,bend,size});
      if(!locked(o))items().push(o);
    }
    changed();changeView("index");
  }
  function capitalAt(name,x,y){
    if(S.layer("settlement").locked)return hint("请先在地名面板解锁城市与首都图层。");
    if(items().length>=1500)return hint("地名数量已达上限。");
    remember();items().push(A.make({name,x,y,kind:"capital"}));changed(false);
    districts.refresh();S.refresh();hint("已添加首都「"+name+"」，可在地名面板编辑。");
  }
  return {init,enter,reset,handles,instruction,saveBar,capitalAt,has:()=>!!studio?.places?.items.length};
})();
