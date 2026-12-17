const places=(()=>{
  const A=placeArt,S=placeSheet;
  const state=()=>studio.places,items=()=>state().items,locked=o=>S.layer(S.group(o)).locked;
  const current=()=>items()[selected]||draftName;
  const root=$("pnWorkspace"),handlesBox=$("pnHandles");
  const fields={pnName:"name",pnAlias:"alias",pnFont:"font",pnFamily:"family",pnSymbol:"symbol",pnContrast:"autoHalo",pnColor:"color",pnHalo:"halo",pnBold:"bold",pnMin:"min",pnPeak:"peak",pnSnap:"snap"};
  const pens={size:["字号",9,64,1,""],width:["描边",0,6,.5,""],gap:["字距",0,24,1,""],angle:["角度",-90,90,1,"°"],bend:["弧度",-80,80,1,"%"]};
  const snapLabels={river:"沿附近河道估算走向",lake:"放置到湖内宽阔处",range:"沿附近高地估算走向",strait:"沿海峡水面估算走向"};
  let selected=-1,draftName,armed=false,view="edit",dragName=null,lastInput=null;
  let books,towns=false,checked=new Set(),handlePoints=[],lastSaved=null;
  // @include port-editor
  function saveBar(){
    const save=$("pnSave"),note=$("pnSaveNote");
    const active=editing()&&view==="edit"&&selected>=0&&!armed&&!!model&&!worker;
    save.hidden=note.hidden=!active;
    save.parentElement.classList.toggle("pnSaveBar",active);
    if(!active)return;
    const o=current();
    save.textContent=locked(o)?"结束查看":towns?"保存城市":"保存地名";
    const name=o.name.trim();
    note.textContent=(locked(o)?"正在查看「":"正在编辑「")+(name.length>10?name.slice(0,10)+"…":name)+"」";
    note.title=o.name;
  }
  // Edits already live in the indexed entry so previews, undo and autosave
  // stay in sync. Finishing must never append a second entry or export a file.
  function finishName(){
    if(!editing()||view!=="edit"||selected<0||armed||worker||dragName||!model)return;
    const o=items()[selected];
    if(!o)return;
    const readonly=locked(o);
    if(!readonly){
      if(!$("pnName").value.trim()){
        $("pnName").focus();hint(towns?"请先输入城市名称。":"请先填写地名。");return;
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
  // A single editor follows the active panel. The two directories share the
  // project array, so keep selections by reference across insertions/removals.
  const editing=()=>towns?pane==="population":pane==="places";
  const belongs=o=>placeRoom.city(o)===towns;
  const blank=()=>A.make({kind:towns?"city":"landmark"});
  const book=cities=>books[Number(cities)];
  const cityTargets=()=>JSON.stringify(items().filter(placeRoom.city).map(o=>o.popTarget??null));
  function palette(){
    $("pnKinds").replaceChildren();
    $("pnFilter").replaceChildren(new Option("全部类别",""));
    for(const [kind,[title,,,,,,path]] of Object.entries(A.types)){
      if(!belongs({kind}))continue;
      const b=document.createElement("button");b.dataset.kind=kind;
      b.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="'+path+'"/></svg>'+title;
      b.onclick=()=>setKind(kind);$("pnKinds").append(b);$("pnFilter").add(new Option(title,kind));
    }
    const shapes={dot:"圆点",star:"五角星",ring:"双圈",town:"方块"};
    $("pnSymbol").replaceChildren();
    for(const [id,title] of Object.entries(A.symbols)){
      $("pnSymbol").add(new Option(towns?title:shapes[id]||title,id));
    }
    $("pnQuery").setAttribute("aria-label",towns?"搜索城市":"搜索地名");
    $("pnListTitle").textContent=towns?"城市名录":"地名名录";
    $("pnTableTitle").textContent=towns?"城市表":"地名表";
    $("pnImportFile").textContent=towns?"追加城市 CSV / JSON":"追加地名 CSV / JSON";
  }
  function context(next){
    if(next===towns)return;
    if(dragName)stop({pointerId:dragName.id,type:"pointercancel"});
    book(towns).desk={draftName,view,entry:items()[selected],query:$("pnQuery").value,filter:$("pnFilter").value};
    towns=next;
    $(towns?"stDock":"places").append(root);
    const desk=book(towns).desk;
    selected=items().indexOf(desk?.entry);
    view=desk?.view||"edit";draftName=desk?.draftName||blank();
    lastSaved=lastInput=hoverPoint=null;armed=false;checked.clear();
    handlePoints=[];handlesBox.replaceChildren();stage.style.cursor="";
    palette();$("pnQuery").value=desk?.query||"";$("pnFilter").value=desk?.filter||"";
    $("pnSave").title=towns?"保存当前城市并退出编辑（Ctrl+S）":"保存当前地名并退出编辑（Ctrl+S）";
    saveBar();
  }
  function openTowns(v,city){
    context(true);
    if(city&&placeRoom.city(city))select(items().indexOf(city));
    else if(v==="edit")select(-1);
    changeView(v);S.refresh();
  }
  function reset(data){
    if(towns)context(false);
    books=[0,1].map(()=>({past:[],future:[]}));
    lastSaved=null;S.load(data);checked.clear();palette();
    $("pnQuery").value=$("pnFilter").value="";
    dragName=null;hoverPoint=null;lastInput=null;selected=-1;armed=false;
    draftName=blank();view="edit";
    $("pnVisible").checked=state().visible;$("pnSmart").checked=state().smart;
    $("pnPresetName").value="";updatePresets(0);ui();changeView(view);
  }
  // Store only the edited category. Undoing a city operation cannot restore
  // deleted landmarks or move a facility that was edited in the other panel.
  // City and facility edits have separate history stacks. Keep a shared
  // identity for earlier snapshots of a city that later acquires a port.
  const townRefs=new WeakMap();
  function townRef(t){
    if(!townRefs.has(t))townRefs.set(t,{id:t.townKey});
    return townRefs.get(t);
  }
  function snapshot(cities){
    const rows=[];
    items().forEach((o,i)=>{if(placeRoom.city(o)===cities)rows.push({i,o});});
    const copy=structuredClone(rows);
    if(cities)copy.forEach(({o},j)=>townRefs.set(o,townRef(rows[j].o)));
    return {rows:copy,index:rows.findIndex(r=>r.i===selected)};
  }
  function remember(cities=towns){
    const {past,future}=book(cities);
    const action=snapshot(cities);past.push(action);
    if(past.length>32)past.shift();
    future.length=0;lastInput=null;
    return action;
  }
  function undo(forward=false,cities=towns){
    const {past,future}=book(cities),from=forward?future:past,to=forward?past:future;
    if(!from.length||dragName)return;
    const back=from.at(-1);
    if(cities&&back.targets!==cityTargets())return hint("已修改城市人口，请先撤销人口设定。");
    const restored=items().filter(o=>placeRoom.city(o)!==cities);
    if(restored.length+back.rows.length>1500)return hint("本图最多保存 1500 个地名。");
    for(const {i,o} of back.rows){
      if(cities&&townRefs.get(o)?.id)o.townKey=townRefs.get(o).id;
      restored.splice(i,0,o);
    }
    for(const l of state().stack.filter(l=>l.locked)){
      const group=a=>JSON.stringify(a.filter(o=>S.group(o)===l.id));
      if(group(restored)!==group(items()))return hint("请先解锁「"+A.groups[l.id]+"」。");
    }
    const keep=items()[selected],inverse=snapshot(cities);
    if(back.portMove){
      if(!routes.portHistory(back.portMove,forward))return hint("请先在交通面板撤回后续线路编辑，或退出规划。");
      inverse.portMove=back.portMove;
      if(back.bindings){
        inverse.bindings=back.bindings;
        for(const {ref,key} of back.bindings){
          const city=restored.find(o=>placeRoom.city(o)&&townRef(o)===ref);
          if(!city)continue;
          if(forward)city.townKey=key;
          else if(city.townKey===key&&!restored.some(o=>o.portOf===key))delete city.townKey;
        }
      }
    }
    inverse.sites=back.sites;
    to.push(inverse);from.pop();
    state().items=restored;
    if(cities)inverse.targets=cityTargets();
    selected=restored.indexOf(cities===towns?back.rows[back.index]?.o:keep);
    lastInput=null;armed=false;checked.clear();changed(true,cities);
  }
  function changed(repaint=true,recount=false){
    const last=book(true).past.at(-1);
    if(last&&last.targets===undefined)last.targets=cityTargets();
    if(recount&&towns)population.townsChanged();
    lastSaved=null;
    if(repaint)ui();
    S.refresh();if(!items().length||!state().visible)handles();queueSave();
    if(view==="index")directory();
  }
  function instruction(){
    const o=current(),layer=S.layer(S.group(o));
    let msg=selected<0?"输入名称后放置，拖动空白处平移地图。":mapGuides.coords(o)+" · "+(o.manual?"手动位置":"自动避让");
    if(selected<0&&A.facility(o.kind))msg=o.kind==="port"?"独立港口可参与航线生成，不计入城市人口。":"在地图上标注位置，不计入城市人口。";
    if(armed)msg="点击地图确定位置，按 Esc 取消。";
    else if(locked(o))msg="图层已锁定，请在「地名 → 图层」解锁。";
    else if(!state().visible||!layer.on||!layer.opacity||!o.on)msg="地名已隐藏。请检查名录和图层的显示开关。";
    else if(o.min>zoom)msg="放大至 "+Math.round(o.min*100)+"% 后显示。";
    else if(selected>=0)msg+=A.point(o.kind)?"。拖动文字或圆点，菱形手柄调整弧度。":"。拖动文字定位，菱形手柄调整弧度。";
    if(townSnap.eligible(o)&&state().routeSnap&&!locked(o)&&(selected>=0||armed))msg+=" 按住 Alt 暂停路网吸附。";
    $("pnHint").textContent=msg;
    $("pnPlace").textContent=armed?"取消放置":"在图上放置";
    $("pnPlace").hidden=selected>=0&&!armed;
    $("pnEditButtons").hidden=selected<0||armed;
    if(editing()&&!drag)stage.style.cursor=armed?"crosshair":"";
    saveBar();
  }
  function ui(){
    const o=current(),fixed=locked(o)&&selected>=0;
    $("pnName").placeholder="输入{类型}名称".replace("{类型}",A.types[o.kind][0]);
    $("pnRouteSnapRow").hidden=!townSnap.eligible(o);$("pnRouteSnap").checked=state().routeSnap!==false;
    $("pnPinRow").hidden=selected<0||!o.siteRole;
    $("pnPin").checked=!!(o.siteLocked||o.popTarget!=null||o.manual);
    $("pnPin").disabled=fixed||o.popTarget!=null||!!o.manual;
    $("stManual").textContent=towns&&selected>=0&&view==="edit"?"编辑城市":"手动添加";
    $("pnTitle").textContent=towns?(selected<0?"新建城市":"编辑城市"):(selected<0?"新建地标或地名":"编辑地名");
    $("pnListUndo").disabled=$("pnUndo").disabled=!book(towns).past.length;
    $("pnListRedo").disabled=$("pnRedo").disabled=!book(towns).future.length;
    $("pnAuto").disabled=fixed||selected<0||!o.manual;
    $("pnMove").disabled=$("pnDelete").disabled=$("pnResetStyle").disabled=fixed;
    const count=items().filter(belongs).length;
    $("pnTotal").textContent=count;
    $("pnDemo").hidden=!isSampleMap(label)||w!==1514||h!==744||!!count;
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
    $("pnSymbolRow").hidden=!A.point(o.kind)||A.facility(o.kind)&&o.kind!=="landmark";
    $("pnVisible").checked=state().visible;$("pnSmart").checked=state().smart;
    $("pnHalo").disabled=fixed||o.autoHalo;
    $("pnPresetApply").disabled=fixed||!state().presets.length;
    portEditor.panel();
    instruction();
  }
  function select(idx){
    if(idx>=0)lastSaved=null;
    selected=idx;armed=false;lastInput=null;
    ui();if(editing()&&model)S.refresh();else handles();
  }
  function fresh(source={}){
    draftName=A.make({...source,townKey:undefined,dock:undefined,siteRole:undefined,popTarget:undefined,on:true,manual:false,dx:0,dy:0});select(-1);
    changeView("edit");$("pnName").focus({preventScroll:true});$("pnName").select();
  }
  function drawStack(){
    const el=$("pnLayers");
    renderLayerList(el,state().stack,A.groups,el.dataset.open,()=>{
      S.applyStack();ui();changed(false);
    });
  }
  function changeView(v){
    const update=selected>=0&&(view==="edit")!==(v==="edit");
    view=v;
    $("stManual").setAttribute("aria-pressed",towns&&view==="edit");
    $("stDirectory").setAttribute("aria-pressed",towns&&view==="index");
    if(v!=="index")lastSaved=null;
    if(v!=="edit")armed=false;
    if(v==="index"||towns)ui();
    for(const b of root.querySelectorAll("[data-place-view]"))b.setAttribute("aria-pressed",String(b.dataset.placeView===view));
    $("pnEditor").hidden=v!=="edit";$("pnIndex").hidden=v!=="index";$("pnStack").hidden=v!=="stack";
    if(v==="index")directory();
    if(v==="stack"){
      drawStack();
      layersPanel();
    }
    if(editing())$("panelScroll").scrollTop=0;
    instruction();if(update&&editing()&&model)S.refresh();else handles();
  }
  function enter(){
    root.inert=!model||!!worker;
    if(towns&&pane==="population"){
      changeView(view);
    }else if(pane==="places"){
      picking=false;$("pnBase").append($("vectorLayers"));
      ui();changeView(view);
    }else{
      $("layerHome").append($("vectorLayers"));lastSaved=null;armed=false;handlesBox.replaceChildren();
    }
  }
  function setKind(kind){
    if(!belongs({kind}))return;
    const o=current();
    if(selected>=0&&(locked(o)||S.layer(A.types[kind][1]).locked))return hint("请先解锁该图层。");
    if(selected>=0)remember();
    if(kind!==o.kind){delete o.siteRole;delete o.siteLocked;delete o.portOf;delete o.dock;}
    else protect(o);
    if(kind!=="city"&&kind!=="capital")delete o.popTarget;
    Object.assign(o,A.make({kind,x:o.x,y:o.y,name:o.name,alias:o.alias,on:o.on,min:o.min,manual:o.manual,dx:o.dx,dy:o.dy}));
    if(selected>=0)changed(true,towns);else ui();
  }
  function arm(){
    portEditor.clear();handles();
    if(armed){armed=false;targetAt(null,true);instruction();return;}
    const o=current();
    if(!o.name.trim()){$("pnName").focus();return hint(towns?"请先输入城市名称。":"请先输入地名。");}
    if(locked(o))return hint("请在图层中解锁「"+A.groups[S.group(o)]+"」。");
    if(!S.active())show("relief");
    if(!S.layer(S.group(o)).on||!S.layer(S.group(o)).opacity)return hint("请先显示「"+A.groups[S.group(o)]+"」图层。");
    if(o.min>zoom){zoom=o.min;applyZoom();}
    state().visible=true;$("pnVisible").checked=true;armed=true;instruction();S.refresh();
  }
  function placeAt(p,free){
    if(selected<0&&items().length>=1500)return hint("本图最多保存 1500 个地名。");
    if(locked(current())||!current().name.trim())return;
    if(portEditor.snapping())return portEditor.put(p);
    remember();
    const o=current(),target=townSnap.find(o,p,free),[x,y]=target?.pt||[p.x,p.y];
    protect(o);Object.assign(o,{x,y,dx:0,dy:0,manual:false,on:true});
    const aligned=!o.snap||A.align(o);
    if(!aligned)hint("此处没有合适的"+A.types[o.kind][0]+"形态，已保留点击位置与文字角度。");
    if(selected<0){selected=items().push({...o})-1;draftName=A.make({kind:o.kind});}
    armed=false;changed(true,towns);
    if(target)hint(townSnap.caption(target));
    else if(aligned)hint(towns?"位置已确定。点「保存城市」结束编辑。":"位置已确定。点「保存地名」结束编辑。",2600);
  }
  function remove(ids){
    if(!ids.size)return;
    remember();state().items=items().filter((o,i)=>!belongs(o)||!ids.has(i)||locked(o));
    checked.clear();draftName=blank();selected=-1;armed=false;changed(true,towns);
  }
  function directory(){
    const filter=$("pnFilter").value,q=$("pnQuery").value.trim().toLowerCase(),list=$("pnRows");
    list.replaceChildren();
    const saved=lastSaved&&!q&&!filter&&items().includes(lastSaved);
    $("pnSaved").hidden=!saved;
    if(saved){
      $("pnSavedText").textContent="已保存「"+lastSaved.name.trim()+"」";
      $("pnSavedDetail").textContent=$("autoSave").checked?"已退出编辑。点击名称可再次编辑。":"已写入当前工程。自动保存已关，关闭前请下载工程。";
    }
    const rows=items().map((o,i)=>({o,i})).filter(({o})=>belongs(o)&&(!filter||o.kind===filter)&&(o.name+" "+o.alias).toLowerCase().includes(q));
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
    if(!rows.length)list.textContent=items().some(belongs)?"没有匹配的条目。":towns?"还没有城市。可自动生成或手动添加。":"还没有地名。可在「标注」中添加地标、设施或自然地名。";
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
    if(!group.length)return hint("没有新的河名。可在「水系」中先命名。");
    remember();items().push(...group);changed();hint("已导入 "+group.length+" 条河名，可独立编辑。");
  }
  function handles(){
    handlesBox.replaceChildren();handlePoints=[];
    if(!editing()||view!=="edit"||!model)return;
    const k=w/(canvas.getBoundingClientRect().width||w),r=4.5*k;
    const mooring=portEditor.guides(k);
    if(mooring)handlesBox.innerHTML='<svg fill="none" viewBox="0 0 '+w+' '+h+'">'+mooring+'</svg>';
    if(selected<0)return;
    const m=S.boxes().find(m=>m.id===selected);
    if(!m||locked(m.o))return;
    const {cx,cy,rx,ry,cs,sn,half,bend,o}=m;
    const hx=cx+cs*half-sn*bend,hy=cy+sn*half+cs*bend;
    handlePoints=[{x:hx,y:hy,part:"bend"}];
    if(A.point(o.kind))handlePoints.push({x:o.x,y:o.y,part:"anchor"});
    const halo=dragName?.target?townSnap.marker(dragName.target,k):"";
    handlesBox.innerHTML='<svg viewBox="0 0 '+w+' '+h+'" fill="none" stroke="#00796b" stroke-width="'+1.5*k+'">'+
      '<rect x="'+(cx-rx)+'" y="'+(cy-ry)+'" width="'+2*rx+'" height="'+2*ry+'" rx="'+r+'" stroke-dasharray="'+4*k+' '+3*k+'"/>'+
      (A.point(o.kind)?'<circle cx="'+o.x+'" cy="'+o.y+'" r="'+r+'" fill="#fff"/>':"")+'<rect transform="translate('+hx+' '+hy+') rotate(45)" x="'+(-r)+'" y="'+(-r)+'" width="'+2*r+'" height="'+2*r+'" fill="#ffdf98"/>'+halo+mooring+'</svg>';
  }
  function begin(e){
    if(!editing()||!model||worker||picking||e.button!==0||spaceHeld||dragName||!S.active())return;
    const candidate=e.target.closest("[data-harbor]");
    if(candidate&&handlesBox.contains(candidate)){
      e.preventDefault();e.stopImmediatePropagation();portEditor.choose(+candidate.dataset.harbor);return;
    }
    const p=markMouse(e);if(!p.inMap)return;
    if(armed){
      e.preventDefault();e.stopImmediatePropagation();placeAt(p,e.altKey);return;
    }
    const handle=handlePoints.find(a=>Math.hypot(p.x-a.x,p.y-a.y)<8*p.k);
    const hit=handle?{part:handle.part,m:S.boxes().find(m=>m.id===selected)}:S.pick(p,belongs);
    if(view==="stack"||!hit?.m)return;
    e.preventDefault();e.stopImmediatePropagation();
    const {m,part}=hit;
    select(m.id);if(view!=="edit")changeView("edit");
    dragName={id:e.pointerId,m,part,p,old:{...m.o},moved:false};
    stage.setPointerCapture(e.pointerId);stage.style.cursor="grabbing";
  }
  function snapAnchor(d,p,free){
    const x=clamp(d.old.x+p.x-d.p.x,0,w-.01),y=clamp(d.old.y+p.y-d.p.y,0,h-.01);
    d.pointer=p;
    if(portEditor.snapping())return portEditor.drag(d,p,x,y);
    d.target=townSnap.find(d.m.o,{...p,x,y},free);
    const pt=d.target?.pt||[x,y];
    Object.assign(d.m.o,{x:pt[0],y:pt[1],dx:0,dy:0,manual:false});
    if(d.target)$("pnHint").textContent=townSnap.caption(d.target)+" · "+"按住 Alt 暂停路网吸附。";
    else instruction();
  }
  let hoverPoint=null;
  function targetAt(p,free){
    hoverPoint=p;
    handlesBox.querySelector("[data-snap-hover]")?.remove();
    if(p&&armed&&portEditor.snapping())return portEditor.preview(p);
    const hit=p&&armed&&townSnap.find(current(),p,free);
    if(!hit){if(armed)instruction();return;}
    const g='<svg data-snap-hover viewBox="0 0 '+w+' '+h+'" style="position:absolute;inset:0">'+townSnap.marker(hit,p.k)+'</svg>';
    handlesBox.insertAdjacentHTML("beforeend",g);
    $("pnHint").textContent=townSnap.caption(hit)+" · "+"按住 Alt 暂停路网吸附。";
  }
  function move(e){
    if(armed&&editing()&&!dragName&&model&&!worker&&(townSnap.eligible(current())||portEditor.snapping())){
      targetAt(markMouse(e),e.altKey);return;
    }
    const d=dragName;if(!d||e.pointerId!==d.id)return;
    e.stopImmediatePropagation();const p=markMouse(e),dx=p.x-d.p.x,dy=p.y-d.p.y;
    if(!d.moved&&Math.hypot(dx,dy)<2*p.k)return;
    if(!d.moved){portEditor.clear();remember();d.moved=true;}
    const {old,m,part}=d,o=m.o;
    if(part==="bend"){
      o.snap=false;
      o.bend=clamp(Math.round(old.bend+100*(dy*m.cs-dx*m.sn)/m.half),-80,80);
      $("pn_bend").value=o.bend;$("pn_bend").nextElementSibling.value=o.bend+"%";
    }else if(part==="anchor"){
      snapAnchor(d,p,e.altKey);
    }else{
      const x=clamp(m.cx+dx,0,w-.01),y=clamp(m.cy+dy,0,h-.01);
      if(!A.point(o.kind)){o.x=x;o.y=y;}
      o.dx=x-o.x;o.dy=y-o.y;o.manual=true;
    }
    S.refresh();
  }
  function stop(e){
    const d=dragName;if(!d||e.pointerId!==d.id)return;
    if(d.moved&&d.part==="anchor"&&e.type==="pointerup")snapAnchor(d,markMouse(e),e.altKey);
    dragName=null;
    if(d.moved){
      if(e.type==="pointercancel"){if(d.coastal&&!d.old.dock)delete d.m.o.dock;Object.assign(d.m.o,d.old);book(towns).past.pop();}
      else if(d.coastal)portEditor.drop(d);
      else protect(d.m.o);
      changed(true,towns&&d.part==="anchor");
      if(d.target&&e.type==="pointerup")hint(townSnap.caption(d.target));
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
    const file=$("pnFile").files[0],project=state(),wasTowns=towns;$("pnFile").value="";
    if(!file||worker||!model)return;
    if(file.size>5*1024*1024)return hint("地名表不能超过 5 MB。");
    try{
      const body=await file.text();
      if(worker||!model||project!==state()||wasTowns!==towns||!editing())return;
      const batch=placeFiles.parse(body,/\.json$/i.test(file.name),towns?"city":"landmark");
      if(items().length+batch.length>1500)return hint("导入后将超过 1500 个地名，未导入。");
      if(batch.some(locked))return hint("表格中有锁定图层的地名，请先在「图层」解锁。");
      const cities=batch.filter(placeRoom.city).length;
      if(cities)remember(true);
      if(cities<batch.length)remember(false);
      items().push(...batch);checked.clear();lastSaved=null;
      $("pnQuery").value=$("pnFilter").value="";
      select(-1);changeView("index");changed(false,cities>0);
      hint("城市名录新增 "+cities+" 条，地名名录新增 "+(batch.length-cities)+" 条。");
    }catch(e){hint(e instanceof SyntaxError?"JSON 格式错误，未导入。":e.message);}
  }
  // One entry shared with the transport stack. Do not assign city IDs
  // while computing previews, even when planning against a legacy file.
  function addPorts(rows,token){
    if(!rows.length||S.layer("facility").locked||S.layer("settlement").locked||
       items().length+rows.length>1500||rows.some(r=>!harbors.valid(r.port)||!items().includes(r.city)))return false;
    const batch=[],bindings=[];
    for(const {port,city} of rows){
      const ref=townRef(city),key=city.townKey||ref.id||crypto.randomUUID();
      if(!city.townKey)bindings.push({ref,key,city});
      batch.push({...port,portOf:key});
    }
    const action=remember(false);
    action.portMove=token;action.bindings=bindings.map(({ref,key})=>({ref,key}));
    for(const {ref,key,city} of bindings){ref.id=key;city.townKey=key;}
    state().items=items().concat(batch);lastSaved=null;
    return true;
  }
  function undoPort(forward,token){
    const b=book(false);
    if((forward?b.future:b.past).at(-1)?.portMove!==token)return hint("请先在地名面板撤回后续设施编辑。");
    undo(forward,false);
  }
  function init(){
    portEditor.bind();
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
      protect(o);Object.assign(o,placeFiles.style(preset));
      if(A.facility(o.kind)&&o.kind!=="landmark")o.symbol=o.kind;
      if(selected>=0)changed();else ui();
      hint("已应用「"+preset.title+"」。");
    };
    $("pnImportFile").onclick=()=>$("pnFile").click();
    $("pnFile").onchange=importTable;
    $("pnGoTowns").onclick=()=>{switchPane("population");settlements.manage("edit");};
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
        protect(o);o[key]=el.type==="checkbox"?el.checked:el.type==="range"||key==="min"?+el.value:el.value;
        if(key==="family")o.family=A.family(el.value);
        if(key==="autoHalo")$("pnHalo").disabled=o.autoHalo;
        if((key==="angle"||key==="bend")&&snapLabels[o.kind])o.snap=$("pnSnap").checked=false;
        if(pens[key])el.nextElementSibling.value=o[key]+pens[key][4];
        if(selected>=0){
          if(key==="name"&&!o.name.trim())o.name=book(towns).past.at(-1)?.rows.find(r=>r.i===selected)?.o.name||"未命名";
          $("pnUndo").disabled=false;$("pnRedo").disabled=true;
          changed(false);instruction();
        }
      };
      el.onchange=el.onblur=()=>{lastInput=null;if(id==="pnFamily")el.value=current().family;if(id==="pnName"&&!el.value.trim())el.value=current().name;};
    }
    for(const b of root.querySelectorAll("[data-place-view]"))b.onclick=()=>changeView(b.dataset.placeView);
    $("pnPin").onchange=()=>pinSite(current(),$("pnPin").checked);
    $("pnPlace").onclick=$("pnMove").onclick=arm;
    $("pnSave").onclick=finishName;
    $("pnAdd").onclick=()=>fresh({kind:current().kind});
    root.addEventListener("keydown",e=>{
      if(e.key==="Escape"&&armed){armed=false;targetAt(null,true);instruction();}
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
    $("pnRouteSnap").onchange=()=>{state().routeSnap=$("pnRouteSnap").checked;targetAt(null,true);changed();};
    stage.addEventListener("pointerleave",()=>{if(hoverPoint)targetAt(null,true);});
    for(const event of ["keydown","keyup"])document.addEventListener(event,e=>{
      if(e.key!=="Alt"||!editing()||e.repeat)return;
      const d=dragName;
      if(d?.pointer&&d.part==="anchor"){snapAnchor(d,d.pointer,event==="keydown");S.refresh();}
      else if(armed&&hoverPoint)targetAt(hoverPoint,event==="keydown");
    },true);
    $("pnSmart").onchange=()=>{state().smart=$("pnSmart").checked;changed();};
    $("pnVisible").onchange=()=>{state().visible=$("pnVisible").checked;changed();};
    $("pnQuery").oninput=$("pnFilter").onchange=()=>{lastSaved=null;checked.clear();directory();};
    $("pnImport").onclick=importRivers;
    $("pnNone").onclick=()=>{checked.clear();directory();};
    $("pnRemove").onclick=()=>ask(towns?"删除选中的 "+checked.size+" 座城市？锁定的城市图层会保留。":"删除选中的 "+checked.size+" 个地名？锁定图层中的地名会保留。",()=>remove(checked));
    for(const id of ["pnShow","pnHide","pnApplyTint"])$(id).onclick=()=>{
      remember();for(const i of checked)if(belongs(items()[i])&&!locked(items()[i])){
        if(id==="pnApplyTint")protect(items()[i]);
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
      if(!editing()||!model||document.querySelector("dialog[open]")||e.isComposing)return;
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="s"&&!e.altKey&&!e.shiftKey&&!$("pnSave").hidden){
        e.preventDefault();if(!e.repeat)finishName();return;
      }
      if(e.target.matches("input,select,textarea"))return;
      if(e.key==="Escape"){
        if(dragName){
          const id=dragName.id;stop({pointerId:id,type:"pointercancel"});
          if(stage.hasPointerCapture(id))stage.releasePointerCapture(id);
        }
        armed=false;targetAt(null,true);instruction();
      }
      if((e.ctrlKey||e.metaKey)&&["z","y"].includes(e.key)){
        e.preventDefault();e.stopImmediatePropagation();undo(e.shiftKey||e.key==="y");
      }
      if(e.key==="Delete"&&selected>=0&&view==="edit"&&!locked(current()))remove(new Set([selected]));
    },true);
  }
  function demo(){
    if(items().some(belongs)||!isSampleMap(label)||w!==1514||h!==744)return;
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
      if(belongs(o)&&!locked(o)&&items().length<1500)items().push(o);
    }
    changed(true,towns);changeView("index");
  }
  function capitalAt(name,x,y){
    if(S.layer("settlement").locked)return hint("请先在地名面板解锁城市与首都图层。");
    if(items().length>=1500)return hint("地名数量已达上限。");
    remember(true);items().push(A.make({name,x,y,kind:"capital"}));changed(false);
    districts.refresh();S.refresh();hint("已添加首都「"+name+"」，可在「人口 → 聚落 → 城市名录」编辑。");
  }
  function addDemoCities(batch){
    if(S.layer("settlement").locked)return hint("请先在地名面板解锁城市与首都图层。");
    if(items().length+batch.length>1500)return hint("地名数量已达上限。");
    remember(true);items().push(...batch.map(A.make));changed(false);
    return true;
  }
  function protect(o){
    if(!o.siteRole)return;
    o.siteLocked=true;
    if(o===current())$("pnPin").checked=true;
  }
  function pinSite(o,on){
    if(!o.siteRole||locked(o)||o.popTarget!=null||o.manual||!items().includes(o))return false;
    remember(true);o.siteLocked=on;changed();return true;
  }
  function commitSites(kept,batch,moves){
    if(S.layer("settlement").locked||!batch.length||kept.length+batch.length>1500)return false;
    const keep=items()[selected];
    remember(true).sites=true;
    state().items=moves?items().map(o=>moves.get(o)||o):kept.concat(batch.map(A.make));
    selected=items().indexOf(keep);checked.clear();armed=false;changed();return true;
  }
  const canUndoSites=()=>{
    const last=book(true).past.at(-1);
    return !!last?.sites&&last.targets===cityTargets()&&!S.layer("settlement").locked;
  };
  function undoSites(){if(canUndoSites())undo(false,true);}
  return {openPort:portEditor.open,addPorts,undoPort,openTowns,closeTowns:()=>context(false),editingTowns:()=>towns,focused:()=>editing()&&view==="edit"?selected:-1,init,enter,reset,handles,instruction,saveBar,capitalAt,addDemoCities,pinSite,commitSites,canUndoSites,undoSites,has:()=>!!studio?.places?.items.length};
})();
