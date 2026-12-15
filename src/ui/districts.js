const districts=(()=>{
  const D=districtData,A=districtArt;
  const ops=districtOps,desk=districtDesk;
  let batch=false;
  const tools={
    select:["选择","M5 3l14 10-7 1-3 7Z"],
    poly:["多边形","M5 6l12-3 4 13-11 5-7-7ZM4 5h3v3H4ZM16 2h3v3h-3ZM9 19h3v3H9Z"],
    brush:["画笔","M9 13L19 3l2 2L11 16M9 13c-6-1-3 6-7 7 9 2 12-4 7-7Z"],
    fill:["整片","M4 3l10 10M11 4l9 9-8 8-9-9ZM3 12h16M21 16q-4 5 0 5t0-5"],
    erase:["擦除","M3 15L15 3l6 6-12 12H8l-5-5ZM8 10l6 6m-6 5h13"],
    lasso:["套索","M20 10c0 4-4 7-9 7S2 14 2 10s4-7 9-7 9 3 9 7ZM7 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm0 1c6 6 13 3 14-2"],
    pick:["吸管","m13 6 5-4 4 4-5 5m-6-6 8 8M5 21l-2-2L14 8l3 3L6 22Z"],
    pull:["推界","M11 2c-6 8 8 13 2 20M2 12h7m-4-3-3 3 3 3m10-3h7m-3-3 3 3-3 3"],
    smooth:["平滑","M2 17C9 17 8 6 14 6h8M2 10l4-5 3 1m6 10 3-4h4"],
    pan:["平移","M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4m12-8 4 4-4 4"]
  };
  const instructions={lasso:"按住鼠标圈选，松开填色。右键吸取其他政区。",pick:"点击地图吸取政区。用画笔时也可右键吸取。",pull:"拖动高亮边界，松开提交。按住 Shift 滚轮调整影响范围。",smooth:"轻点或拖过国界，局部平滑两侧领土。",split:"按住鼠标圈选要从本国拆出的领土，松开后预览。",select:"单击选择，双击改名，右键打开菜单。按住空格拖动地图。",poly:"逐点勾画，拖动圆点可调整。点首点或按回车闭合，Esc 取消。",brush:"拖动涂色，右键吸取，Shift 滚轮调笔径。越过国界可转移领土。",fill:"点选一块连续的空白陆地，一次填满。",erase:"拖动擦除当前政区。省州退回上级，国家退回未分配。",pan:"拖动平移，滚轮缩放。选择其他工具继续绘制。"};
  let items=[],grid=null,style,active=0,mode="select",view="edit",drawingNew=false;
  let undo=[],redo=[],poly=[],pen=null,pending=null,serial=0;
  let shape,art,analysis,stored,needsPaint=false,edited=false;
  const selected=()=>items.find(o=>o.id===active);
  const live=()=>!!model&&tab==="political"&&pane==="districts";
  const area=n=>Math.round(n*kmStep()**2);
  const pretty=n=>n.toLocaleString("zh-CN");
  const nextId=()=>{let id=1;while(items.some(o=>o.id===id))id++;return id;};
  const sum=()=>analysis??=D.analyze(items,grid);
  // Editing scope and multi-selection are transient. Only the individual
  // lock flags are part of the project and the undo history.
  let scope="auto",multi=false;
  const chosen=new Set(),scopes={auto:"混合",country:"国界",province:"省界"};
  const rules=()=>districtPolicy.rules(items,scope);
  const lockedTip=()=>hint("领土已锁定，请先解锁对应的国家或省州。");
  function forgetSet(){
    multi=false;chosen.clear();$("daSelection").replaceChildren();$("daSelection").hidden=$("daCart").hidden=true;
    for(const id of ["daMulti","daListMulti"])$(id).setAttribute("aria-pressed","false");
  }
  function stopSet(){
    forgetSet();if(view==="list")directory();updateScope();
  }
  function beginSet(on,seed=0){
    if(pen||worker||!live())return;
    if(!on)return stopSet();
    if(!items.length)return hint("请先建立或导入政区。");
    if(poly.length)return hint("请先完成或取消当前多边形。");
    flushEntry();if(batch)batchView(false);
    if(drawingNew){drawingNew=false;panel();}
    if(view==="style")switchView("edit");
    if(!multi){multi=true;setMode("select");}
    if(seed&&!chosen.has(seed))toggleInSet(seed);
    else updateScope();
  }
  function toggleInSet(id){
    const r=rules(),item=r.byId.get(id);
    if(!item)return;
    const first=r.byId.get(chosen.values().next().value);
    if(chosen.has(id))chosen.delete(id);
    else{
      if(first&&!!first.parent!==!!item.parent)return hint("国家与省州请分开选择。按 Esc 退出多选。");
      if(item.parent&&!style.subs){style.subs=true;syncStyle();shape=null;render();placeSheet.refresh();queueSave();}
      chosen.add(id);
    }
    updateScope();
  }
  function markSelected(){
    const layer=$("daSelection");
    if(!live()||!multi||!chosen.size||!shape){layer.hidden=true;layer.replaceChildren();return;}
    const paths=[];
    for(const o of items){
      if(!chosen.has(o.id)&&!chosen.has(o.parent))continue;
      const d=shape.zones.get(o.id);
      if(d)paths.push(d);
    }
    layer.hidden=false;
    const body=paths.join(" ");
    layer.innerHTML=A.svg('<g transform="scale(.5)" fill-rule="evenodd" stroke-linejoin="round"><path d="'+body+'" fill="#ffe496" fill-opacity=".27" stroke="#263e41" stroke-width="3.6" vector-effect="non-scaling-stroke"/><path d="'+body+'" fill="none" stroke="#ffdc80" stroke-width="1.9" vector-effect="non-scaling-stroke"/></g>');
  }
  function updateScope(){
    if(!live())return;
    const r=rules(),o=selected(),has=!!o&&!drawingNew;
    const inherited=has&&r.blocked(o.parent);
    $("daLevel").textContent=scopes[scope];$("daLevel").disabled=$("daMulti").disabled=!items.length;
    $("daLevel").dataset.scope=scope;
    $("daScopeBox").hidden=!items.length||view==="style";
    for(const b of $("daScopes").children)b.setAttribute("aria-pressed",b.dataset.scope===scope);
    $("daScopeTip").textContent=multi?"地图或名录点选同级政区，重复点击取消。":scope==="province"?"仅调整同一国家内部的省界，国界保持不变。":scope==="country"?"点击省州选中上级国家，推界只作用于国界。":"可编辑两级边界。按 M 多选，右键锁定领土。";
    $("daSecurity").hidden=!has;
    if(has){
      $("daLock").disabled=!!inherited;
      $("daLock").setAttribute("aria-pressed",r.blocked(o.id));
      $("daLock").querySelector("span").textContent=inherited?"上级已锁定":o.locked?"解锁领土":"锁定领土";
      $("daShackle").setAttribute("d",r.blocked(o.id)?"M8 10V7a4 4 0 0 1 8 0v3":"M8 10V7a4 4 0 0 1 8 0");
      $("daPickSet").textContent=multi?"退出多选":"多选与转移";
      $("daCurrent").classList.toggle("daFrozen",r.blocked(o.id));
    }else $("daCurrent").classList.remove("daFrozen");
    for(const id of ["daMulti","daListMulti"])$(id).setAttribute("aria-pressed",multi);
    $("daCart").hidden=!multi;
    $("daCart").inert=!!worker;
    if(view==="list"&&!batch)for(const row of $("daRows").querySelectorAll("button[data-district]")){
      row.setAttribute("aria-pressed",multi?chosen.has(+row.dataset.district):+row.dataset.district===active);
      row.classList.toggle("daCheck",multi);
    }
    if(multi){
      const sel=items.filter(t=>chosen.has(t.id)),sub=!!sel[0]?.parent;
      $("daCount").textContent=sel.length?"已选 "+sel.length+(sub?" 个省州":" 个国家"):"点选政区";
      $("daCount").title=sel.map(t=>t.name).join("、");
      $("daLockSet").disabled=!sel.some(t=>!r.blocked(t.id));
      $("daFreeSet").disabled=!sel.some(t=>t.locked||r.blocked(t.parent));
      $("daTransfer").disabled=!sel.length;
      $("daTransfer").textContent=sel.length&&!sub?"合并至…":"转移至…";
    }
    markSelected();
  }
  function setScope(key){
    if(pen||worker||!live()||!Object.hasOwn(scopes,key))return;
    if(poly.length)return hint("请先完成或取消当前多边形。");
    flushEntry();forgetSet();scope=key;
    if(key==="country"&&selected()?.parent)active=selected().parent;
    if(key==="province"&&!style.subs){style.subs=true;syncStyle();shape=null;render();placeSheet.refresh();queueSave();}
    if(!edgeMode())mode="select";
    panel();
  }
  function lockSet(ids,on){
    if(pen||worker||!live())return;
    if(poly.length)return hint("请先完成或取消当前多边形。");
    flushEntry();
    const r=rules(),list=items.filter(o=>ids.has(o.id));
    if(list.some(o=>r.blocked(o.parent)))return hint("所选省州受上级国家保护，请先解锁该国。");
    const changed=list.filter(o=>o.locked!==on);if(!changed.length)return;
    remember(snapshot());
    for(const o of changed)o.locked=on;
    mode="select";complete();
    hint((on?"已锁定 ":"已解锁 ")+changed.length+" 个政区，可撤销。");
  }
  function moveSet(){
    if(!live()||pen||worker||!multi||!chosen.size)return;
    flushEntry();
    const r=rules(),list=items.filter(o=>chosen.has(o.id)),subs=!!list[0]?.parent;
    if(list.some(o=>r.whole(o.id)))return lockedTip();
    const excluded=new Set(list.map(o=>o.parent||o.id));
    const targets=items.filter(o=>!o.parent&&!excluded.has(o.id)&&!o.locked);
    if(!targets.length)return hint("没有可用的目标国家。请选择其他来源，或解锁目标国家。");
    const dialog=$("daMove"),sel=$("daDestination");
    $("daMoveTitle").textContent=subs?"转移 "+list.length+" 个省州":"合并 "+list.length+" 个国家";
    $("daSources").textContent=list.map(o=>o.name).join("、");
    $("daEffect").textContent=subs?"整省改隶目标国家，保留省名、颜色和原有范围。":"所选国家将从名录移除。直属领土并入目标国家，下属省州整体改隶，保留省名与范围。";
    const query=$("daFindDestination");
    query.hidden=targets.length<9;query.value="";
    const filter=()=>{
      const q=query.value.trim().toLowerCase(),old=sel.value;
      const matches=targets.filter(o=>!q||String(o.id)===q||(o.name+" "+o.alias).toLowerCase().includes(q));
      sel.replaceChildren(...matches.map(o=>new Option(o.name+" · "+o.id,o.id)));
      if(!matches.length)sel.add(new Option("没有匹配的国家",""));
      else if(matches.some(o=>String(o.id)===old))sel.value=old;
      $("daMoveNext").disabled=sel.disabled=!matches.length;
    };
    query.oninput=filter;filter();
    $("daMoveQuit").onclick=()=>dialog.close();
    dialog.onclose=()=>{query.oninput=$("daMoveNext").onclick=null;};
    $("daMoveNext").onclick=()=>{
      const dest=+sel.value;
      let plan;
      try{plan=districtPolicy.plan(items,grid,chosen,dest);}
      catch(error){return hint(error.message);}
      dialog.close();
      const title=(subs?"转移至":"合并至")+"「"+r.byId.get(dest).name+"」";
      const message="涉及 "+list.length+(subs?" 个省州":" 个国家")+"，约 "+pretty(area(plan.count))+" km²。按国家着色，应用后可一次撤销。";
      desk.preview(title,message,plan.entries,plan.after,plan.before,[],()=>{
        remember(snapshot());items=plan.entries;grid=plan.work;active=dest;
        forgetSet();mode="select";view="edit";scope="country";complete();
        $("panelScroll").scrollTop=0;hint("已"+title+"，按 Ctrl+Z 撤销。");
      });
    };
    dialog.showModal();(query.hidden?sel:query).focus();
  }
  function installScope(){
    for(const b of $("daScopes").children)b.onclick=()=>setScope(b.dataset.scope);
    $("daLevel").onclick=()=>setScope({auto:"country",country:"province",province:"auto"}[scope]);
    $("daMulti").onclick=$("daListMulti").onclick=()=>beginSet(!multi);
    $("daPickSet").onclick=()=>beginSet(!multi,active);
    $("daLock").onclick=()=>lockSet(new Set([active]),!selected()?.locked);
    $("daLockSet").onclick=()=>lockSet(chosen,true);
    $("daFreeSet").onclick=()=>lockSet(chosen,false);
    $("daClearSet").onclick=stopSet;
    $("daTransfer").onclick=moveSet;
  }


  function reset(data){
    scope="auto";forgetSet();
    clear();pending=null;sourceFile=null;batch=false;$("daBatch").textContent="批量命名";$("daBatch").setAttribute("aria-pressed",false);$("daBatchTip").hidden=true;edited=false;serial++;undo=[];redo=[];poly=[];pen=null;drawingNew=false;
    try{({items,grid}=D.read(data));}catch{items=[];grid=null;hint("政区数据无效，已跳过该图层。");}
    style=D.style(data?.style);view="edit";mode="select";
    active=items.some(o=>o.id===data?.active)?data.active:items[0]?.id||0;
    $("daQuery").value="";$("daReview").hidden=true;
    $("daProtect").checked=false;$("daMeta").open=false;
    invalidate();syncStyle();
  }
  function settings(){
    if(!items.length)return {items:[],style};
    stored??=D.serialize(grid);
    return {...stored,items,style,active};
  }
  function invalidate(){
    shape=null;analysis=null;stored=null;art=null;
  }
  function clear(){
    forgetSet();desk.close();cursorRing.hidden=true;
    paper.classList.remove("da-vector","da-shade");
    for(const id of ["daSurface","daWater"]){$(id).hidden=true;$(id).replaceChildren();}
    $("daArt").replaceChildren();$("daDraft").replaceChildren();
    $("daArt").hidden=$("daDraft").hidden=true;
  }
  function snapshot(){
    return {items:items.map(o=>({...o})),active,block:grid&&D.pack(grid)};
  }
  function remember(prev){
    undo.push(prev);redo=[];
    let size=0;
    for(let i=undo.length-1;i>=0;i--){
      size+=undo[i].block?.values.byteLength||0;
      if(i<undo.length-28||size>48*1024*1024){undo.splice(0,i+1);break;}
    }
  }
  function history(forward){
    if(!pen)flushEntry();
    const from=forward?redo:undo,to=forward?undo:redo;
    if(!from.length||pen)return;
    forgetSet();to.push(snapshot());const old=from.pop();
    items=old.items;active=old.active;grid=old.block?D.unpack(old.block):null;
    mode="select";complete();
  }
  function complete(){
    drawingNew=!items.length;poly=[];invalidate();render();
    if(live())panel();
    placeSheet.refresh();queueSave();
  }
  function probe(i){
    const o=sum().byId.get(grid?.[i]);
    return o?(o.parent?sum().byId.get(o.parent).name+" · ":"")+o.name:"未分配";
  }
  function buildArtwork(){
    shape??=A.shapes(items,grid,style);
    art=A.draw(items,style,shape);
    if(!shape.warning)try{
      art.base=districtView.base(style,shape,art,sum().total!==sum().land);
    }catch(err){if(err.message!=="density")throw err;shape.warning=true;}
  }
  function render(){
    if(!model||tab!=="political"){clear();return;}
    const rebuild=!shape;
    buildArtwork();
    const panel=$("daSurface");
    if(!shape.warning)panel.innerHTML=A.svg(art.base);
    const vector=!shape.warning,relief=style.skin==="relief";
    panel.hidden=!vector;
    paper.classList.toggle("da-vector",vector);
    paper.classList.toggle("da-shade",vector&&relief);
    if(!vector||relief)A.surface(items,grid,style,ctx(canvas));
    if(!vector){panel.replaceChildren();$("daWater").hidden=true;if(rebuild)drawLines();}
    else if(rebuild||$("daWater").hidden===$("streams").checked)water();
    const layer=$("daArt");layer.hidden=false;
    layer.innerHTML=A.svg(art.ink);
    delete layer.dataset.penUnit;
    rescale(canvas.getBoundingClientRect().width/w);
    const {total,land}=sum(),unclaimed=land-total;
    $("legend").innerHTML='<span><u style="background:'+style.sea+'"></u>水域</span><span><u style="background:'+D.styles[style.skin][3]+'"></u>未分配 '+(unclaimed*100/(land||1)).toFixed(1)+'%</span><span>'+items.filter(o=>!o.parent).length+' 国 · '+items.filter(o=>o.parent).length+' 省州</span>';
    $("legend").insertAdjacentHTML("beforeend","<span>"+(vector?(relief?"SVG · 晕渲":"SVG"):"栅格回退")+"</span>");
    if(shape.warning)hint("政区节点过密，已切换至栅格预览。请清理杂色或重新导入纯色分区。");
    draftShape();markSelected();
  }
  function water(){
    if(!shape||shape.warning)return false;
    districtView.water(shape);return true;
  }
  // A 1:1 PNG must keep even one-pixel islands in their original
  // colours. SVG antialiasing there would invent new import categories.
  function paintNative(dest){A.surface(items,grid,style,dest);}
  function baseSVG(){return art?.base&&style.skin!=="relief"&&!shape?.warning?A.svg(art.base):"";}
  function refresh(){
    if(tab!=="political"){clear();return;}
    analysis=null;shape=null;render();
  }
  function flushEntry(){
    if(!edited||drawingNew||!selected()||!live())return;
    if(!$("daName").value.trim())$("daName").value=selected().name;
    saveEntry();
  }
  function switchView(key){
    if(key==="list"&&$("propertyPanel").inert)$("drawerToggle").click();
    flushEntry();view=key;
    if(key==="style")forgetSet();
    if(key!=="edit"){mode="select";poly=[];draftShape();}
    panel();$("panelScroll").scrollTop=0;
  }
  function enter(){
    if(pane!=="districts"||!model)return;
    if(tab!=="political"||$("daArt").hidden)show("political");
    if(!items.length)drawingNew=true;
    analysis=null;panel();
  }
  function exit(){
    flushEntry();
    forgetSet();desk.close();
    if(pen)stop({pointerId:pen.id,type:"pointercancel"});
    mode="select";poly=[];drawingNew=false;cursorRing.hidden=true;
    $("daDraft").replaceChildren();
  }
  function revealProvince(){
    if(selected()?.parent&&!style.subs){style.subs=true;syncStyle();shape=null;render();placeSheet.refresh();queueSave();}
  }
  function choose(id){
    if(!items.some(o=>o.id===id))return;
    flushEntry();
    forgetSet();
    if(scope==="country"&&items.find(o=>o.id===id)?.parent)scope="province";
    active=id;mode="select";poly=[];drawingNew=false;revealProvince();switchView("edit");
  }
  function create(parent=0){
    if(parent&&rules().blocked(parent))return lockedTip();
    forgetSet();flushEntry();
    if(items.length>=512)return hint("最多支持 512 个政区。");
    drawingNew=true;mode="select";poly=[];switchView("edit");
    $("daParent").value=String(parent);
    $("daName").focus({preventScroll:true});
  }
  function saveEntry(){
    const name=$("daName").value.trim(),old=selected();
    if(!name){$("daName").focus();return hint("请先输入政区名称。");}
    const id=drawingNew||!old?nextId():active,parent=+$("daParent").value;
    const next=D.entry({locked:!drawingNew&&old?.locked,name,alias:$("daAlias").value,color:$("daColor").value,stroke:$("daStroke").value,note:$("daNote").value,parent},id);
    const created=drawingNew||!old,changedParent=created||old.parent!==parent;
    const guard=rules();
    if(changedParent&&(guard.blocked(parent)||!created&&guard.whole(old.id))){
      $("daParent").value=String(created?0:old.parent);return lockedTip();
    }
    if(created&&items.length>=512)return hint("最多支持 512 个政区。");
    if(created||JSON.stringify(old)!==JSON.stringify(next)){
      remember(snapshot());grid??=new Uint16Array(w*h);
      if(created)items.push(next);else Object.assign(old,next);
    }
    active=id;
    if(changedParent)forgetSet();
    if(next.parent&&scope==="country")scope="province";
    if(!next.parent&&scope==="province"&&changedParent)scope="country";
    if(next.parent&&!style.subs){style.subs=true;syncStyle();}
    if(created){
      $("daName").blur();mode="poly";complete();
    }else{
      // Saving a caption must not discard an unfinished polygon.
      invalidate();render();panel();placeSheet.refresh();queueSave();
    }
    hint(created?"已创建「"+name+"」。在图上逐点勾画，或切换到画笔。":"已保存「"+name+"」的属性。",2800);
  }
  function eraseEntry(){
    const o=selected();if(!o)return;
    if(rules().whole(o.id))return lockedTip();
    const drop=new Set([o.id,...items.filter(t=>t.parent===o.id).map(t=>t.id)]);
    ask("删除「"+o.name+"」"+(drop.size>1?"及下属 "+(drop.size-1)+" 个省州":"")+"？"+(o.parent?"领土将保留在上级国家。":"领土将退回未分配。"),()=>{
      forgetSet();remember(snapshot());
      for(let i=0;i<grid.length;i++)if(drop.has(grid[i]))grid[i]=o.parent;
      items=items.filter(t=>!drop.has(t.id));active=o.parent||items[0]?.id||0;
      if(!items.length)grid=null;
      mode="select";complete();
    });
  }
  function loadSet(data){
    if(items.some(t=>t.locked))return hint("替换会移除锁定政区，请先在名录解锁。");
    forgetSet();scope="auto";
    if(batch)batchView(false);
    remember(snapshot());items=data.items;grid=data.grid;active=items[0].id;
    pending=null;sourceFile=null;$("daReview").hidden=true;mode="select";view="edit";$("daQuery").value="";
    style.subs=true;syncStyle();complete();$("panelScroll").scrollTop=0;
  }
  function ordered(){
    const all=[];
    for(const o of items)if(!o.parent)all.push(o,...items.filter(p=>p.parent===o.id));
    return all;
  }
  function panel(){
    edited=false;
    for(const el of document.querySelectorAll("[data-dview]"))el.setAttribute("aria-pressed",el.dataset.dview===view);
    for(const key of ["Edit","List","Style"])$("da"+key).hidden=key.toLowerCase()!==view;
    $("daOutput").hidden=view==="style";$("daStart").hidden=!!items.length;
    $("daExample").hidden=label!=="海岬群岛 · 示例.png"||w!==1514||h!==744;
    const current=selected(),draft=drawingNew||!current;
    if(!current)drawingNew=true;
    const o=draft?D.entry({},nextId()):current;
    if(draft)o.color=available(o.id);
    const guard=rules();
    const picker=$("daTarget");picker.replaceChildren();
    if(draft)picker.add(new Option("新建政区…","0"));
    for(const a of ordered())picker.add(new Option((a.parent?"　└ ":"")+(guard.blocked(a.id)?"[锁] ":"")+a.name,a.id));
    picker.value=String(draft?0:active);picker.parentElement.hidden=!items.length;
    $("daChip").style.background=o.color;$("daNew").hidden=draft;
    $("daName").value=draft?"":o.name;$("daAlias").value=o.alias;$("daNote").value=o.note;
    $("daColor").value=o.color;$("daStroke").value=o.stroke;
    const par=$("daParent");par.replaceChildren(new Option("无 · 国家",0));
    for(const t of items)if(!t.parent&&t.id!==o.id)par.add(new Option(t.name,t.id));
    for(const opt of par.options)opt.disabled=guard.blocked(+opt.value)&&+opt.value!==o.parent;
    par.disabled=(!draft&&guard.blocked(o.id))||items.some(p=>p.parent===o.id);par.value=String(o.parent);
    $("daSave").textContent=draft?"创建并绘制":"保存属性";$("daCancel").hidden=!items.length;
    $("daCancel").textContent=draft?"取消":"还原属性";
    $("daTools").hidden=draft&&!undo.length&&!redo.length;
    $("daGrid").hidden=$("daTip").hidden=$("daProtect").parentElement.hidden=draft;
    $("daInfo").hidden=$("daManage").hidden=draft;
    $("daDivide").disabled=!!o.parent||guard.blocked(o.id);
    $("daChild").disabled=guard.blocked(o.id);
    $("daDelete").disabled=guard.whole(o.id);
    $("daBatch").disabled=!items.length;
    $("daUndo").disabled=!undo.length;$("daRedo").disabled=!redo.length;
    if(!draft)stats(o);
    if(view==="list")directory();
    if(view==="style")syncStyle();
    setMode(draft?"select":mode);
  }
  function metrics(o){
    const {stats,byId}=sum(),s=stats.get(o.id);
    return [area(s.n),s.n?Math.round(s.sum/s.n):null,s.n?Math.round(s.max):null,s.n?+(s.temp/s.n).toFixed(1):null,
      s.n?+(100*s.forest/s.n).toFixed(1):null,s.cities,[...s.near].map(id=>byId.get(id).name)];
  }
  function stats(o){
    const values=metrics(o);
    $("daStats").innerHTML=["面积","平均海拔","最高海拔","平均气温","森林覆盖","城市与首都"].map((title,i)=>'<div>'+title+'<b>'+(values[i]===null?"—":pretty(values[i])+[" km²"," m"," m"," °C","%"," 处"][i])+'</b></div>').join("");
    $("daNeighbors").textContent=(o.parent?"相邻政区":"陆上邻国")+" · "+(values[6].join("、")||"无");
    $("daChild").hidden=!!o.parent;$("daLocate").disabled=!sum().stats.get(o.id).n;
  }
  function directory(){
    const q=$("daQuery").value.trim().toLowerCase(),el=$("daRows");el.replaceChildren();
    const guard=rules(),{stats,total,land}=sum();
    $("daSummary").textContent=items.filter(o=>!o.parent).length+" 个国家 · 已划分 "+(total*100/(land||1)).toFixed(1)+"% 陆地";
    for(const o of ordered()){
      if(q&&!(o.name+" "+o.alias).toLowerCase().includes(q))continue;
      if(batch){renameField(o,el);continue;}
      const b=document.createElement("button");
      b.innerHTML='<i style="background:'+o.color+'"></i><span>'+A.esc(o.name)+'</span><small>'+pretty(area(stats.get(o.id).n))+' km²</small>';
      b.className=o.parent?"daSub":"";b.dataset.district=o.id;b.setAttribute("aria-pressed",o.id===active);
      if(guard.blocked(o.id)){b.querySelector("span").prepend("[锁] ");b.title="领土已锁定";}
      b.onclick=e=>{if(multi||e.shiftKey){if(!multi)beginSet(true);toggleInSet(o.id);}else choose(o.id);};el.append(b);
    }
    if(multi)updateScope();
  }
  function locate(id=active){
    if(!id)return;
    let x0=w,y0=h,x1=0,y1=0;
    for(let i=0;i<grid.length;i++)if(mask[i]&&(grid[i]===id||sum().root[grid[i]]===id)){
      const x=i%w,y=(i/w)|0;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
    }
    if(x0>x1)return;
    const k=Math.min((stage.clientWidth-26)/w,(stage.clientHeight-26)/h);
    zoom=clamp(.8*Math.min(stage.clientWidth/(x1-x0+1),stage.clientHeight/(y1-y0+1))/k,1,10);
    left=(w-x1-x0)*k*zoom/2;topY=(h-y1-y0)*k*zoom/2;applyZoom();
  }
  function setMode(key){
    if(key!=="poly")poly=[];
    mode=key;cursorRing.hidden=true;
    if(live())stage.style.cursor=mode==="pan"?"grab":mode==="select"?"":"crosshair";
    for(const b of $("daGrid").children)b.setAttribute("aria-pressed",String(mode===b.dataset.dtool));
    deskState();
    $("daBrushRow").hidden=!["brush","erase","pull","smooth"].includes(mode);
    $("daSnapRow").hidden=!["poly","pull"].includes(mode);
    $("daPolyRow").hidden=mode!=="poly";
    $("daProtect").parentElement.hidden=drawingNew||!active||!["brush","poly","lasso"].includes(mode);
    $("daTip").textContent=instructions[mode]+(selected()?.parent&&mode!=="pan"?" 省州只能在上级国家内绘制。":"");
    draftShape();
  }
  function draftShape(p){
    if(!live()||pen?.work)return;
    const layer=$("daDraft");layer.hidden=false;
    $("daClose").disabled=poly.length<3;$("daBack").disabled=$("daDrop").disabled=!poly.length;
    if(!poly.length){layer.replaceChildren();return;}
    const k=w/canvas.getBoundingClientRect().width,sw=1.6*k;
    const coords=ops.follow(poly,true).map(v=>v.x+","+v.y).join(" ");
    layer.innerHTML=A.svg('<polygon points="'+coords+'" fill="'+selected().color+'" fill-opacity=".42" stroke="#104646" stroke-width="'+sw+'"/>'+
      (p?'<polyline fill="none" stroke="#104646" stroke-width="'+sw+'" stroke-dasharray="'+4*k+' '+3*k+'" points="'+coords+' '+p.x+','+p.y+'"/>':"")+
      poly.map(({x,y},i)=>'<circle cx="'+x+'" cy="'+y+'" r="'+k*(i?4:6)+'" fill="'+(i?"#fff":"#f6c35a")+'" stroke="#154542" stroke-width="'+sw+'"/>').join(""));
  }
  // Committed owners remain unchanged until pointer-up. Autosave and export
  // can safely run between pointer events without storing a partial stroke.
  function edit(tool){
    const o=selected(),{root}=sum(),work=grid.slice(),protect=$("daProtect").checked;
    const guard=rules(),vacant=o.parent,allowed=guard.canPaint(o);
    let changed=0;
    function apply(i){
      if(!mask[i]||guard.blocked(work[i])||!allowed)return;
      const old=work[i];
      if(tool==="erase"){
        if(old!==o.id&&root[old]!==o.id)return;
        work[i]=vacant;
      }else{
        if(old===o.id||root[old]===o.id)return;
        if(o.parent&&root[old]!==o.parent)return;
        if(protect&&old!==vacant)return;
        work[i]=o.id;
      }
      changed++;
    }
    function commit(){
      if(!changed)return hint(o.parent?"没有可修改的格点。请在上级国家内绘制，并检查空白限制。":"没有改动。请在陆地绘制，并检查空白限制。");
      remember(snapshot());grid=work;complete();
    }
    return {work,apply,commit,vacant};
  }
  function fill(x,y){
    if(!rules().canPaint(selected()))return lockedTip();
    const i=y*w+x,v=selected().parent;
    if(!mask[i]||grid[i]!==v)return hint(v?"请选择上级国家内尚未划省的陆地。":"请选择未分配的陆地。");
    const dr=edit("fill"),q=new Uint32Array(grid.length);let n=0;
    const add=j=>{if(mask[j]&&dr.work[j]===v){dr.apply(j);if(dr.work[j]!==v)q[n++]=j;}};
    add(i);
    for(let k=0;k<n;k++){
      const t=q[k];if(t%w)add(t-1);if(t%w<w-1)add(t+1);
      if(t>=w)add(t-w);if(t+w<grid.length)add(t+w);
    }
    dr.commit();
  }
  function deskState(){
    desk.sync(live(),mode,drawingNew?null:selected(),undo.length||poly.length,redo.length,drawingNew);updateScope();
  }
  function available(id,used=new Set(items.map(t=>t.color))){
    const free=D.colors.find(c=>!used.has(c));
    if(free)return free;
    for(let j=0;j<1024;j++){
      const k=((id+j)*2654435761)>>>0;
      const c="#"+[0,8,16].map(s=>(112+((k>>>s)&127)).toString(16)).join("");
      if(!used.has(c))return c;
    }
  }
  function makeEntry(parent=0,append=[]){
    const all=items.concat(append);
    let id=1;while(all.some(t=>t.id===id))id++;
    const title=parent?"省州 ":"新国家 ";
    let k=id;while(all.some(t=>t.name===title+k))k++;
    return D.entry({name:title+k,parent,color:available(id,new Set(all.map(t=>t.color)))},id);
  }
  function quick(parent=0){
    if(parent&&rules().blocked(parent))return lockedTip();
    forgetSet();
    if(scope!=="auto")scope=parent?"province":"country";
    if(items.length>=512)return hint("最多支持 512 个政区。");
    flushEntry();
    const entry=makeEntry(parent);
    if(drawingNew&&$("daName").value.trim()&&!parent){
      entry.name=$("daName").value.trim().slice(0,40);entry.color=$("daColor").value;
    }
    remember(snapshot());grid??=new Uint16Array(w*h);
    items.push(entry);active=entry.id;view="edit";mode="poly";if(parent)style.subs=true;
    complete();$("panelScroll").scrollTop=0;
    hint("已建「"+entry.name+"」 · 逐点勾画，按 B 涂色或 L 圈选。",2400);
  }
  const atPoint=p=>{
    const i=(p.y|0)*w+(p.x|0);
    return mask[i]&&grid?.[i]?(scope!=="country"&&style.subs?grid[i]:sum().root[grid[i]]):0;
  };
  function pick(p,keep=false){
    const id=atPoint(p);
    if(!id)return hint("请点击已划分的陆地。");
    const prev=mode;choose(id);
    if(keep&&["brush","erase","lasso","fill","poly"].includes(prev))setMode(prev);
    hint("当前政区 · "+selected().name,1300);
  }
  function renameField(o,parent){
    const line=document.createElement("div");line.className="daBatchRow";line.dataset.district=o.id;
    const b=document.createElement("button");
    b.title="定位 "+o.name;b.setAttribute("aria-label",b.title);b.tabIndex=-1;
    b.style.background=o.color;b.onclick=()=>locate(o.id);line.append(b);
    for(const [prop,label,len] of [["name","名称",40],["alias","副名",60]]){
      const input=document.createElement("input");
      input.type="text";input.value=o[prop];input.maxLength=len;input.placeholder=label;
      input.dataset.rename=prop;input.setAttribute("aria-label",o.name+" · "+label);
      input.onchange=()=>{
        const v=input.value.trim();
        if(prop==="name"&&!v){input.value=o.name;return;}
        input.value=v;if(o[prop]===v)return;
        remember(snapshot());o[prop]=v;render();placeSheet.refresh();queueSave();deskState();
        $("daBatchTip").textContent="已更新「"+o.name+"」 · Tab 继续，点击色块定位。";
      };
      input.onkeydown=e=>{
        if(e.isComposing)return;
        if(e.key==="Enter"){
          e.preventDefault();const next=line.nextElementSibling?.querySelector("input");
          if(next){next.focus();next.select();}else input.blur();
        }
        if(e.key==="Escape"){input.value=o[prop];input.blur();}
      };
      line.append(input);
    }
    parent.append(line);
  }
  function batchView(on,focusId=0){
    forgetSet();if(on&&focusId)$("daQuery").value="";
    batch=on;$("daBatch").setAttribute("aria-pressed",on);
    $("daBatch").textContent=on?"完成命名":"批量命名";$("daBatchTip").hidden=!on;
    switchView("list");
    if(on){
      const target=focusId?$("daRows").querySelector('[data-district="'+focusId+'"] input'):$("daRows").querySelector("input");
      target?.focus();if(focusId)target?.select();
    }
  }
  function merge(o,id){
    const t=items.find(a=>a.id===id);
    if(!t||o===t||o.parent!==t.parent)return;
    const guard=rules();if(guard.whole(o.id)||guard.blocked(t.id))return lockedTip();
    remember(snapshot());
    for(let i=0;i<grid.length;i++)if(grid[i]===o.id)grid[i]=t.id;
    for(const child of items)if(child.parent===o.id)child.parent=t.id;
    items=items.filter(a=>a!==o);active=t.id;mode="select";complete();
    hint("已并入「"+t.name+"」，可撤销。");
  }
  function menu(x,y,p=null){
    if(!selected()||drawingNew)return;
    const o=selected(),guard=rules(),targets=items.filter(a=>a!==o&&o.parent===a.parent&&!guard.blocked(a.id));
    desk.context(o,x,y,p,!!targets.length,cmd=>{
      if(cmd==="lock")return lockSet(new Set([o.id]),!o.locked);
      if(cmd==="selectMany")return beginSet(true,o.id);
      if(cmd==="rename")rename(o);
      if(cmd==="child")quick(o.id);
      if(cmd==="stats"){
        if($("propertyPanel").inert)$("drawerToggle").click();
        $("daInfo").scrollIntoView({block:"nearest"});
      }
      if(cmd==="delete")eraseEntry();
      if(cmd==="batch")batchView(true);
      if(cmd==="merge")desk.properties(cmd,o,targets,(_,c,id)=>merge(o,id));
      if(cmd==="capital")desk.properties(cmd,o,[],name=>places.capitalAt(name,p.x,p.y));
      if(cmd==="brush")setMode(cmd);
      if(cmd==="split"){
        if(items.length>=512)return hint("最多支持 512 个政区。");
        setMode("split");hint("沿「"+o.name+"」内部拖动圈选，松开后预览新国家。");
      }
    });
    const button=k=>$("daContext").querySelector('[data-dcmd="'+k+'"]');
    button("lock").disabled=guard.blocked(o.parent);
    button("lock").textContent=guard.blocked(o.parent)?"上级已锁定":o.locked?"解锁领土":"锁定领土";
    for(const key of ["child","split","brush"])button(key).disabled||=guard.blocked(o.id);
    for(const key of ["merge","delete"])button(key).disabled||=guard.whole(o.id);
    if(scope==="province"&&!o.parent)button("split").disabled=true;
  }
  function rename(o){
    desk.properties("rename",o,[],(name,color)=>{
      if(name===o.name&&o.color===color)return;
      remember(snapshot());o.name=name;o.color=color;complete();
    });
  }
  function command(key){
    if(!live()||worker||pen)return;
    if(key==="new")return quick();
    if(multi&&key!=="list")stopSet();
    if(key==="list")return switchView("list");
    if(key==="undo"&&poly.length)return $("daBack").click();
    if(key==="redo"||key==="undo")return history(key==="redo");
    if(key==="more"){
      if(!selected())return;
      choose(active);const r=$("daMore").getBoundingClientRect();
      return menu(r.right-170,r.bottom+5);
    }
    if((drawingNew||!selected())&&!["select","pan","pick"].includes(key))return hint("先点「＋ 建国」或选择已有政区。");
    flushEntry();if(view!=="edit")switchView("edit");setMode(key);
  }
  function inspect(){
    flushEntry();if(!grid)return;
    try{
      const check=ops.inspect(grid,sum().root,+$("daLimit").value);
      const count=rules().filter(grid,check.grid);
      for(const spot of check.spots)spot.changed=grid[spot.at]!==check.grid[spot.at];
      desk.preview("飞地与空隙检查","分离地块 "+check.loose+" 处（含海岛），小空隙 "+check.holes+" 处。建议改动 "+pretty(count)+" 像素。请确认没有误选真实飞地。",items,check.grid,grid,check.spots,count?()=>{
        remember(snapshot());grid=check.grid;mode="select";complete();
      }:null);
    }catch(err){hint(err.message);}
  }
  function divide(){
    flushEntry();const o=selected(),n=+$("daParts").value;
    if(!o||o.parent)return hint("请先选中一个国家。");
    if(rules().blocked(o.id))return lockedTip();
    if(n+items.length>512)return hint("最多支持 512 个政区。");
    const extra=[];
    for(let i=0;i<n;i++)extra.push(makeEntry(o.id,extra));
    try{
      const result=ops.provinces(grid,o.id,extra.map(o=>o.id));
      desk.preview("自动划分省州","将「"+o.name+"」未分省的领土划为 "+n+" 个省州，既有省州不变。",items.concat(extra),result,null,[],()=>{
        remember(snapshot());items.push(...extra);grid=result;mode="select";style.subs=true;complete();batchView(true,extra[0].id);
      });
    }catch(err){hint(err.message);}
  }
  function sizeBrush(step){
    const el=$("daBrush");el.value=clamp(+el.value+step,2,240);
    el.dispatchEvent(new Event("input",{bubbles:true}));
    if(!cursorRing.hidden)cursorRing.style.width=cursorRing.style.height=+el.value*canvas.getBoundingClientRect().width/w+"px";
  }
  function edgeMode(){return mode==="pull"||mode==="smooth";}
  function snapped(p){
    const kind=$("daSnap").value;
    return ops.snap(p,kind,clamp(13*p.k,3,28));
  }
  function previewWork(a,b,r){
    const box=pen.dirty??={x0:w,y0:h,x1:0,y1:0};
    box.x0=Math.max(0,Math.min(box.x0,Math.floor(Math.min(a.x,b.x)-r)));
    box.y0=Math.max(0,Math.min(box.y0,Math.floor(Math.min(a.y,b.y)-r)));
    box.x1=Math.min(w,Math.max(box.x1,Math.ceil(Math.max(a.x,b.x)+r)));
    box.y1=Math.min(h,Math.max(box.y1,Math.ceil(Math.max(a.y,b.y)+r)));
    if(needsPaint)return;
    needsPaint=true;requestAnimationFrame(()=>{
      needsPaint=false;
      if(pen?.work&&pen.dirty&&live()){
        if(!shape?.warning)districtView.paint(items,grid,pen.work,style,pen.dirty);
        else A.surface(items,pen.work,style,ctx(canvas),false,pen.dirty);
        pen.dirty=null;
      }
    });
  }
  function bend(p){
    const dr=pen;
    if(!dr?.edge)return;
    const r=Math.max(5,+$("daBrush").value/2),d=dr.radius=Math.max(dr.radius||0,3*r+2);
    const {x,y}=dr.edge;
    for(let v=Math.max(0,Math.floor(y-d));v<Math.min(h,y+d);v++){
      const i=v*w+Math.max(0,Math.floor(x-d));
      dr.work.set(grid.subarray(i,v*w+Math.min(w,Math.ceil(x+d))),i);
    }
    ops.pull(grid,dr.work,dr.edge,mode==="smooth"?p:snapped(p),r,mode);
    previewWork(dr.edge,dr.edge,d);
  }
  function drawLasso(){
    $("daDraft").innerHTML=A.svg('<polygon points="'+poly.map(p=>p.x+","+p.y).join(" ")+'" fill="'+selected().color+'" fill-opacity=".35" stroke="#fff" stroke-width="'+(1.7*w/canvas.getBoundingClientRect().width)+'" stroke-linejoin="round"/>');
  }
  function edgeHint(p){
    const e=ops.edge(grid,p,sum().root,style.subs,rules().pair);
    let arc="";
    if(e){
      const r=Math.max(5,Math.min(72,+$("daBrush").value/2));
      const pair=(a,b)=>mask[a]&&mask[b]&&(grid[a]===e.a&&grid[b]===e.b||grid[a]===e.b&&grid[b]===e.a);
      for(let y=Math.max(0,Math.floor(e.y-r));y<Math.min(h,e.y+r);y++)
        for(let x=Math.max(0,Math.floor(e.x-r));x<Math.min(w,e.x+r);x++){
          if((x-e.x)**2+(y-e.y)**2>r*r)continue;
          const i=y*w+x;
          if(x&&pair(i,i-1))arc+="M"+x+" "+y+"v1";
          if(y&&pair(i,i-w))arc+="M"+x+" "+y+"h1";
        }
    }
    $("daDraft").innerHTML=e?A.svg('<path stroke="#0aa498" stroke-width="'+(3*p.k)+'" stroke-linecap="round" d="'+arc+'"/><circle cx="'+e.x+'" cy="'+e.y+'" r="'+(4*p.k)+'" fill="#2bb3a3" stroke="white" stroke-width="'+(1.5*p.k)+'"/>'):"";
    stage.style.cursor=e?"move":"crosshair";
  }
  function installDesk(){
    desk.init(tools,command);installScope();
    $("daBatch").onclick=()=>batchView(!batch);
    $("daNatural").onclick=()=>{
      flushEntry();if(!grid||!selected())return;
      const out=ops.natural(grid,active,sum().root);
      const changed=rules().filter(grid,out);
      if(!changed)return hint("当前政区没有可微调的陆上边界。");
      desk.preview("边界自然化","将沿地形微调「"+selected().name+"」附近的 "+pretty(changed)+" 个陆地像素。",items,out,grid,[],()=>{
        remember(snapshot());grid=out;mode="select";complete();
      });
    };
    $("daInspect").onclick=inspect;$("daDivide").onclick=divide;
    stage.addEventListener("contextmenu",e=>{
      if(!live()||worker||picking||e.target.closest("button,#legend,#busy"))return;
      e.preventDefault();if(pen)return;
      const p=markMouse(e);if(!p.inMap||!atPoint(p))return;
      if(e.shiftKey||["brush","erase","fill","lasso"].includes(mode)&&!e.altKey)return pick(p,true);
      choose(atPoint(p));menu(e.clientX,e.clientY,p);
    });
    stage.addEventListener("wheel",e=>{
      if(!live()||!e.shiftKey||!(edgeMode()||mode==="brush"||mode==="erase"))return;
      e.preventDefault();e.stopImmediatePropagation();sizeBrush(e.deltaY<0?4:-4);
    },{capture:true,passive:false});
    stage.addEventListener("pointerleave",()=>{if(live()&&!pen){cursorRing.hidden=true;if(edgeMode())$("daDraft").replaceChildren();}});
  }

  function closePoly(){
    if(!live()||poly.length<3||pen||drawingNew)return;
    flushEntry();
    const split=mode==="split",o=selected(),next=split?makeEntry():null;
    const root=sum().root,guard=rules();
    const dr=split?{work:grid.slice(),apply(i){if(mask[i]&&!guard.blocked(grid[i])&&root[grid[i]]===active)this.work[i]=next.id;}}:edit("poly");
    const path=split||mode==="lasso"?poly:ops.follow(poly,true);
    const ys=path.map(p=>p.y);
    for(let y=Math.max(0,Math.floor(Math.min(...ys)));y<=Math.min(h-1,Math.ceil(Math.max(...ys)));y++){
      const xs=[],mid=y+.5;
      for(let i=0,j=path.length-1;i<path.length;j=i++){
        const a=path[i],b=path[j];
        if((a.y>mid)!==(b.y>mid))xs.push(a.x+(b.x-a.x)*(mid-a.y)/(b.y-a.y));
      }
      xs.sort((a,b)=>a-b);
      for(let j=1;j<xs.length;j+=2)for(let x=Math.max(0,Math.ceil(xs[j-1]-.5));x<Math.min(w,xs[j]-.5);x++)dr.apply(x+y*w);
    }
    poly=[];setMode(mode==="lasso"?"lasso":"select");
    if(split){
      const moved=dr.work.reduce((s,v)=>s+(v===next.id),0);
      if(!moved||moved>=sum().stats.get(o.id).n)return hint("请圈选本国的部分领土。");
      return desk.preview("拆分新国家","将从「"+o.name+"」划出 "+pretty(area(moved))+" km²。其他国家保持原状。",items.concat(next),dr.work,grid,[],()=>{
        remember(snapshot());items.push(next);active=next.id;grid=dr.work;complete();rename(next);
      });
    }
    dr.commit();
  }
  function stamp(a,b){
    const r=+$("daBrush").value/2,count=Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/Math.max(.5,r*.32))||1;
    for(let k=1;k<=count;k++){
      const x=a.x+(b.x-a.x)*k/count,y=a.y+(b.y-a.y)*k/count;
      for(let j=Math.max(0,Math.ceil(y-r-.5));j<=Math.min(h-1,y+r-.5);j++){
        const dx=Math.sqrt(Math.max(0,r*r-(j+.5-y)**2));
        for(let u=Math.max(0,Math.ceil(x-dx-.5));u<=Math.min(w-1,x+dx-.5);u++)pen.apply(j*w+u);
      }
    }
    pen.last=b;
    previewWork(a,b,r+1);
  }
  function start(e){
    if(!live()||worker||picking||pen||e.target.closest("button,#legend,#busy"))return;
    if(e.button===2){e.stopImmediatePropagation();return;}
    if(spaceHeld||e.button||mode==="pan")return;
    const p=markMouse(e);if(!p.inMap)return;
    if(document.activeElement?.closest("#districts"))document.activeElement.blur();
    flushEntry();
    const x=p.x|0,y=p.y|0;
    if(mode==="pick"||e.altKey){
      e.preventDefault();e.stopImmediatePropagation();pick(p,e.altKey);return;
    }
    if(mode==="select"){
      const id=atPoint(p);
      if(!id)return;
      e.preventDefault();e.stopImmediatePropagation();
      if(multi||e.shiftKey){if(!multi)beginSet(true);toggleInSet(id);return;}
      choose(id);return;
    }
    if(!selected()||drawingNew)return;
    e.preventDefault();e.stopImmediatePropagation();
    const guard=rules();
    if(!edgeMode()&&!guard.canPaint(selected())){
      if(guard.blocked(active))return lockedTip();
      return hint(scope==="province"?"请先选择或新建一个省州。":"请先选择一个国家。");
    }
    if(mode==="fill")return fill(x,y);
    if(mode==="poly"){
      const v=poly.findIndex(a=>Math.hypot(a.x-p.x,a.y-p.y)<=8*p.k);
      if(v<0){
        if(poly.length>=2048)return hint("请先闭合当前多边形。");
        poly.push(snapped(p));draftShape();deskState();return;
      }
      pen={id:e.pointerId,v,old:poly[v],moved:false};
    }else if(mode==="lasso"||mode==="split"){
      poly=[p];pen={id:e.pointerId,lasso:true};drawLasso();
    }else if(edgeMode()){
      const edge=ops.edge(grid,p,sum().root,style.subs,guard.pair);
      if(!edge)return hint("请从当前编辑范围内未锁定的界线开始拖动。");
      pen={id:e.pointerId,edge,work:grid.slice()};
      $("daArt").hidden=true;$("daDraft").replaceChildren();
      if(mode==="smooth")bend(p);
    }else{
      pen={...edit(mode),id:e.pointerId};stamp(p,p);
    }
    stage.setPointerCapture(e.pointerId);
  }
  function move(e){
    if(!live()||worker)return;
    const p=markMouse(e);
    if(!pen){
      if(!drag&&!spaceHeld&&p.inMap&&["brush","erase","pull","smooth"].includes(mode)){
        const size=+$("daBrush").value/p.k;
        cursorRing.hidden=false;
        cursorRing.style.cssText="width:"+size+"px;height:"+size+"px;left:"+e.clientX+"px;top:"+e.clientY+"px;border-color:#fff";
        if(edgeMode())edgeHint(p);
      }else{
        cursorRing.hidden=true;
        if(edgeMode())$("daDraft").replaceChildren();
      }
      if(mode==="poly"&&poly.length)draftShape(p.inMap?p:null);
      return;
    }
    if(e.pointerId!==pen.id)return;
    e.stopImmediatePropagation();
    if(!p.inMap){pen.last=null;return;}
    if(pen.lasso){
      const last=poly.at(-1);
      if(poly.length<8192&&Math.hypot(p.x-last.x,p.y-last.y)>=1.6*p.k){poly.push(p);drawLasso();}
    }else if(pen.edge)bend(p);
    else if(pen.work)stamp(pen.last||p,p);
    else if(pen.moved||Math.hypot(p.x-pen.old.x,p.y-pen.old.y)>3*p.k){
      pen.moved=true;poly[pen.v]=snapped(p);draftShape();
    }
  }
  function stop(e){
    if(!pen||pen.id!==e.pointerId)return;
    const was=pen;pen=null;
    if(was.work)$("daSurface").querySelectorAll('[id^="da-tile-"]').forEach(t=>t.remove());
    if(e.type==="pointercancel"||e.type==="lostpointercapture"){
      if(was.work)render();
      else{if(was.lasso)poly=[];else poly[was.v]=was.old;draftShape();}
    }else if(was.lasso){
      if(poly.length>=3)closePoly();else{poly=[];draftShape();hint("按住鼠标拖出一个闭合区域。");}
    }else if(was.edge){
      if(was.work.some((v,i)=>v!==grid[i])){remember(snapshot());grid=was.work;complete();}
      else render();
    }else if(was.work)was.commit();
    else if(!was.moved&&was.v===0&&poly.length>=3)closePoly();
  }

  function rescale(k){
    if(tab==="political")districtBorders.rescale($("daArt"),style,k);
  }
  function syncStyle(){
    for(const b of $("daBorder").children)b.setAttribute("aria-pressed",b.dataset.dline===style.border);
    for(const b of $("daSkins").children)b.setAttribute("aria-pressed",b.dataset.skin===style.skin);
    for(const key of ["width","opacity","sea","ink","labels","subs","bilingual","subBorder","subWeight"]){
      const el=$("da"+key[0].toUpperCase()+key.slice(1));
      if(el.type==="checkbox")el.checked=style[key];else el.value=style[key];
      if(el.type==="range")el.previousElementSibling.value=el.value+(key==="opacity"||key==="subWeight"?"%":"");
    }
  }
  function restyle(){
    syncStyle();render();placeSheet.refresh();queueSave();
  }
  function csv(){
    const body=[["编号","名称","上级","副名","面积 km²","平均海拔 m","最高海拔 m","平均气温 °C","森林覆盖 %","城市与首都","陆上相邻","备注"]];
    for(const o of ordered()){
      const a=metrics(o);
      body.push([o.id,o.name,sum().byId.get(o.parent)?.name||"",o.alias,...a.slice(0,6),a[6].join("、"),o.note]);
    }
    download(new Blob([placeFiles.csv(body)],{type:"text/csv;charset=utf-8"}),"district-statistics.csv");
  }
  let sourceFile=null,exclude=[];
  async function importFile(event){
    const file=$("daFile").files[0];$("daFile").value="";
    if(!file||!live())return;
    sourceFile=file;exclude=[];$("daRetain").checked=true;await review();
  }
  async function review(){
    if(!sourceFile||!live())return;
    const token=++serial,land=mask;
    pending=null;$("daReview").hidden=true;
    try{
      const src=await D.importImage(sourceFile,w,h,land,$("daPolicy").value,exclude);
      if(token!==serial||mask!==land||!live())return;
      const vector=districtView.preview($("daPreview"),src.items,src.grid);
      const report=src.items.length+" 个国家 · "+pretty(area(src.count))+" km²"+(src.scaled?" · 已对齐底图尺寸":"")+
        (src.repair?" · 已修复 "+pretty(src.repair)+" 像素，过滤 "+pretty(src.merged)+" 种边缘色":" · 保留分区原色")+
        (src.vacant?" · "+pretty(src.vacant)+" 像素未分配":"")+
        (!src.clean&&(src.suspicious||src.noisy)?"。检测到疑似旧界线，建议检查预览":"")+"。替换后可撤销。"+(vector?"":" 边缘过密，已改用栅格预览。");
      $("daReport").textContent=report;
      const controls=$("daExclude");controls.replaceChildren();
      const label=document.createElement("p");label.textContent="识别到的国色 · 点击排除，再点恢复";controls.append(label);
      const suspects=[...new Set([...exclude,...src.items.map(a=>a.color)])];
      for(const c of suspects){
        const b=document.createElement("button");b.style.background=c;b.title=c+(exclude.includes(c)?" · 恢复":" · 排除");
        b.setAttribute("aria-label",b.title);b.setAttribute("aria-pressed",exclude.includes(c));b.textContent=exclude.includes(c)?"×":"";
        b.onclick=()=>{exclude=exclude.includes(c)?exclude.filter(t=>t!==c):exclude.concat(c);review();};controls.append(b);
      }
      const shared=src.items.some(t=>items.some(o=>!o.parent&&o.color===t.color));
      $("daRetainRow").hidden=!shared;
      if(items.length)$("daReport").textContent+=" 替换将重建分区和省州层级。";
      pending={src,land};$("daReview").hidden=false;
      $("daReview").scrollIntoView({block:"nearest"});
    }catch(err){
      if(token!==serial)return;
      exclude=[];hint(err.message||"分区图读取失败。",5200);
    }
  }

  function exportMask(){
    if(!grid||!sum().total)return hint("请先绘制政区。");
    let countries;
    try{countries=districtPolicy.countryGrid(items,grid);}catch(error){return hint(error.message);}
    const temp=document.createElement("canvas");temp.width=w;temp.height=h;
    A.surface(items,countries,style,temp.getContext("2d"),true);
    temp.toBlob(blob=>{if(blob)download(blob,"district-colors.png");});
  }
  function exportSVG(sheet=false){
    if(!shape||!art)buildArtwork();
    if((!sheet&&(!grid||!sum().total))||shape.warning)return hint("尚无可导出的矢量政区，或边界过密。");
    const xml=A.svg(art.base+(sheet?districtView.waterMarkup(shape):"")+routes.markup()+art.ink+
      (sheet?placeSheet.markup():""));
    download(new Blob([xml],{type:"image/svg+xml;charset=utf-8"}),sheet?"transport-map.svg":"districts.svg");
  }
  function init(){
    installDesk();
    $("daPolicy").onchange=()=>{exclude=[];review();};
    $("daEnlarge").onclick=()=>{if(pending)desk.preview("导入预览",$("daReport").textContent,pending.src.items,pending.src.grid,null,[],null);};
    for(const el of document.querySelectorAll("[data-dview]"))el.onclick=()=>switchView(el.dataset.dview);
    for(const [key,[name,path]] of Object.entries(tools)){
      const b=document.createElement("button");b.dataset.dtool=key;
      b.innerHTML='<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>'+name;
      b.title=name+" · "+Object.keys(desk.keys).find(k=>desk.keys[k]===key).toUpperCase();b.onclick=()=>command(key);$("daGrid").append(b);
    }
    for(const [key,[name,dash]] of Object.entries(districtBorders.patterns)){
      const b=document.createElement("button");b.dataset.dline=key;
      b.innerHTML='<svg aria-hidden="true" width="42" height="10" viewBox="0 0 42 10"><path d="M1 5H41" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"'+
        (dash.length?' stroke-dasharray="'+dash.join(" ")+'"':"")+'/></svg>'+name;
      b.onclick=()=>{style.border=key;restyle();};
      $("daBorder").append(b);
    }
    for(const [skin,[name,sea,ink,land]] of Object.entries(D.styles)){
      const b=document.createElement("button");b.dataset.skin=skin;
      const fill=skin==="paper"?["#fff",ink,land]:skin==="vintage"?["#d8b691","#c1ad84","#9eb6a3"]:skin==="relief"?["#b0bc83","#927960","#c3a683"]:D.colors;
      b.innerHTML='<span style="background:linear-gradient(113deg,'+sea+' 25%,'+fill[0]+' 25% 51%,'+fill[1]+' 51% 75%,'+fill[2]+' 75%)"></span>'+name;
      b.onclick=()=>{style={...style,skin,sea,ink};restyle();};$("daSkins").append(b);
    }
    for(const key of ["width","opacity","sea","ink","labels","subs","bilingual","subBorder","subWeight"]){
      const el=$("da"+key[0].toUpperCase()+key.slice(1));
      el.oninput=()=>{
        style[key]=el.type==="checkbox"?el.checked:el.type==="range"?+el.value:el.value;
        if(key==="subs"){
          shape=null;forgetSet();
          if(!style.subs){
            if(scope==="province")scope="country";
            if(selected()?.parent)active=selected().parent;
          }
        }
        restyle();
      };
    }
    $("daTarget").onchange=e=>choose(+e.target.value);
    $("daNew").onclick=$("daAdd").onclick=()=>create();
    $("daChild").onclick=()=>create(active);
    $("daSave").onclick=saveEntry;
    $("daColor").oninput=()=>$("daChip").style.background=$("daColor").value;
    $("daName").onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing&&!e.repeat){e.preventDefault();saveEntry();}};
    for(const k of ["daName","daColor","daParent","daAlias","daNote","daStroke"])$(k).addEventListener("input",()=>{
      if(!drawingNew){edited=true;$("daSave").textContent="保存属性 *";}
    });
    $("daCancel").onclick=()=>{
      edited=false;
      if(drawingNew)choose(active);else panel();
    };
    $("daDelete").onclick=()=>{flushEntry();eraseEntry();};
    $("daExample").onclick=()=>loadSet(D.demo());
    $("daBrush").oninput=e=>e.target.previousElementSibling.value=e.target.value+" px";
    $("daUndo").onclick=()=>history(false);$("daRedo").onclick=()=>history(true);
    $("daBack").onclick=()=>{poly.pop();draftShape();deskState();};
    $("daDrop").onclick=()=>setMode("select");$("daClose").onclick=closePoly;
    $("daLocate").onclick=()=>locate();$("daQuery").oninput=directory;
    $("daOutput").onclick=()=>switchView("style");
    $("daImport").onclick=()=>{flushEntry();$("daFile").click();};
    $("daFile").onchange=importFile;
    $("daReject").onclick=()=>{pending=null;sourceFile=null;serial++;$("daReview").hidden=true;};
    $("daAccept").onclick=()=>{
      if(items.some(t=>t.locked))return hint("替换会移除锁定政区，请先在名录解锁。");
      if(!pending||pending.land!==mask)return hint("底图已变化，请重新导入。");
      flushEntry();
      if($("daRetain").checked&&!$("daRetainRow").hidden){
        for(const t of pending.src.items){
          const match=items.filter(o=>!o.parent&&o.color===t.color);
          if(match.length!==1)continue;
          const o=match[0];
          if(!/^政区 [0-9]+$/.test(o.name))t.name=o.name;
          t.alias=o.alias;t.note=o.note;t.stroke=o.stroke;
        }
      }
      loadSet(pending.src);hint("已按颜色划分国家。可在名录中逐一命名。");
    };
    stage.addEventListener("pointerdown",start,true);
    stage.addEventListener("pointermove",move,true);
    for(const key of ["pointerup","pointercancel","lostpointercapture"])stage.addEventListener(key,stop,true);
    stage.addEventListener("dblclick",e=>{
      if(!live()||worker||pen||multi||e.shiftKey)return;
      const p=markMouse(e);
      if(mode==="poly"&&poly.length>=3){e.preventDefault();closePoly();}
      else if(mode==="select"&&p.inMap&&atPoint(p)&&!drawingNew){choose(atPoint(p));rename(selected());}
    });
    document.addEventListener("keydown",e=>{
    if(e.target.closest("#downloads")&&(!$("menu").hidden||e.code==="Space"))return;
      if(!live()||worker||e.isComposing||document.querySelector("dialog[open]"))return;
      if(multi&&e.key==="Escape"){e.preventDefault();e.stopImmediatePropagation();stopSet();return;}
      if(e.target.matches("input,select,textarea,[contenteditable=true]"))return;
      const k=e.key.toLowerCase();
      if(!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.repeat){
        if(k==="m"){e.preventDefault();e.stopImmediatePropagation();beginSet(!multi);return;}
        if(k==="n"||Object.hasOwn(desk.keys,k)){
          e.preventDefault();e.stopImmediatePropagation();command(k==="n"?"new":desk.keys[k]);return;
        }
        if(["[","]"].includes(k)){e.preventDefault();sizeBrush(k==="]"?4:-4);return;}
      }
      if(e.key==="Escape"){
        $("daContext").hidden=true;
        if(pen)stop({pointerId:pen.id,type:"pointercancel"});
        setMode("select");
      }else if(e.key==="Enter"&&mode==="poly"&&poly.length>=3){
        e.preventDefault();e.stopImmediatePropagation();closePoly();
      }else if((e.ctrlKey||e.metaKey)&&["z","y"].includes(e.key.toLowerCase())){
        e.preventDefault();e.stopImmediatePropagation();
        if(poly.length&&!e.shiftKey&&e.key==="z")$("daBack").click();else history(e.shiftKey||e.key==="y");
      }
    },true);
  }
  return {init,reset,enter,exit,clear,water,paintNative,baseSVG,flushEntry,rescale,settings,refresh,probe,has:()=>items.length>0,metrics,
    boxes:()=>tab==="political"?art?.boxes||[]:[],ink:()=>tab==="political"&&art?A.svg(art.ink):"",
    exportSVG,exportMask,csv,dense:()=>!!shape?.warning,
    unfinished:()=>!!pen||poly.length>0};
})();