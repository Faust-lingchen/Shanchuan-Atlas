const districts=(()=>{
  const D=districtData,A=districtArt;
  const ops=districtOps,desk=districtDesk,box=districtBox();
  let batch=false,letter;
  const typesetting=()=>view==="letter"&&live();
  const tools={
    select:["选择","M5 3l14 10-7 1-3 7Z"],
    poly:["多边形","M5 6l12-3 4 13-11 5-7-7ZM4 5h3v3H4ZM16 2h3v3h-3ZM9 19h3v3H9Z"],
    brush:["画笔","M9 13L19 3l2 2L11 16M9 13c-6-1-3 6-7 7 9 2 12-4 7-7Z"],
    fill:["油漆桶","M4 3l10 10M11 4l9 9-8 8-9-9ZM3 12h16M21 16q-4 5 0 5t0-5"],
    erase:["擦除","M3 15L15 3l6 6-12 12H8l-5-5ZM8 10l6 6m-6 5h13"],
    lasso:["套索","M20 10c0 4-4 7-9 7S2 14 2 10s4-7 9-7 9 3 9 7ZM7 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm0 1c6 6 13 3 14-2"],
    pick:["吸管","m13 6 5-4 4 4-5 5m-6-6 8 8M5 21l-2-2L14 8l3 3L6 22Z"],
    pull:["推界","M11 2c-6 8 8 13 2 20M2 12h7m-4-3-3 3 3 3m10-3h7m-3-3 3 3-3 3"],
    smooth:["平滑","M2 17C9 17 8 6 14 6h8M2 10l4-5 3 1m6 10 3-4h4"],
    pan:["平移","M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4m12-8 4 4-4 4"]
  };
  const instructions={lasso:"按住鼠标圈选，松开填色。右键吸取其他政区。",pick:"点击地图吸取政区。用画笔时也可右键吸取。",pull:"拖动高亮边界，松开提交。按住 Shift 滚轮调整影响范围。",smooth:"轻点或拖过国界，局部平滑两侧领土。",split:"按住鼠标圈选要从本国拆出的领土，松开后预览。",select:"单击选择，双击改名，右键打开菜单。按住空格拖动地图。",poly:"逐点勾画，拖动圆点可调整。点首点或按回车闭合，Esc 取消。",brush:"拖动涂色，右键吸取，Shift 滚轮调笔径。越过国界可转移领土。",fill:"左键填满空白或替换相连的同一政区。右键吸取，Shift 加左键预览范围。",erase:"拖动擦除当前政区。省州退回上级，国家退回未分配。",pan:"拖动平移，滚轮缩放。选择其他工具继续绘制。"};
  let items=[],grid=null,style,active=0,mode="select",view="edit",drawingNew=false;
  let undo=[],redo=[],poly=[],pen=null,pending=null,serial=0;
  let shape,art,analysis,stored,needsPaint=false,edited=false;
  let focusId=0,overview=null,paintLevel=-1;
  const L=districtLayers,layouts=districtLayouts;
  const display=()=>L.resolve(style,zoom,focusId);
  const shownSubs=()=>style.subs&&L.tier(style,zoom,focusId)>0;
  const filterRoutes=list=>{
    if(!style)return list;
    const s=display();
    return list.filter(o=>L.route(o,s));
  };
  const showPlace=o=>!style||L.place(o,{layers:style.layers,level:L.tier(style,zoom,focusId)});
  function bounds(id){
    let x0=w,y0=h,x1=-1,y1=-1;
    const root=sum().root;
    if(!grid)return;
    for(let i=0;i<grid.length;i++)if(mask[i]&&(grid[i]===id||root[grid[i]]===id)){
      const x=i%w,y=(i/w)|0;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
    }
    return x1<0?null:{x0,x1,y0,y1};
  }
  function restoreView(camera=true){
    if(!overview)return;
    style=overview.style;
    if(camera){zoom=overview.zoom;left=overview.left;topY=overview.topY;}
    overview=null;focusId=0;shape=art=null;
  }
  function focusCountry(id){
    if(!live()||pen||worker||poly.length||letter?.busy()){syncStyle();return hint("请先结束当前绘制。");}
    flushEntry();
    if(id===undefined)id=sum().root[active];
    if(id&&(!sum().byId.has(id)||!bounds(id))){
      syncStyle();return hint("这个国家还没有领土。");
    }
    if(typesetting())letter.exit();
    forgetSet();
    if(!id){
      restoreView();selectLayers();applyZoom();
    }else{
      overview??={style,zoom,left,topY};
      style=structuredClone(overview.style);
      L.preset(style,"local");
      if(sum().byId.get(id).captionLayouts?.focus?.length)style.layers.countryText=true;
      focusId=id;shape=art=null;
      active=id;drawingNew=false;scope="auto";mode="select";
      locate(id);
    }
    syncStyle();render();panel();placeSheet.refresh();routes.refresh();
  }
  function enableProvince(){
    style.subs=true;
    if(style.layers.mode==="world")style.layers.mode="atlas";
    if(!shownSubs())style.layers.auto=false;
    if(!style.layers.provinceLine&&!style.layers.provinceFill&&!style.layers.provinceText)style.layers.provinceLine=true;
  }
  function selectLayers(){
    forgetSet();
    if(!shownSubs()){
      if(scope==="province")scope="country";
      if(selected()?.parent)active=selected().parent;
    }
  }
  function layerChange(key,v){
    const [group,property]=key.split("."),l=style.layers;
    if(property)l[group][property]=v;
    else l[group]=v;
    if(key==="paint"||key==="provinceOpacity"&&v||key.startsWith("province")&&v===true){
      style.subs=true;
      if(l.mode==="world")l.mode="atlas";
    }
    if(key==="paint"||key==="provinceOpacity"&&v)l.provinceFill=true;
    if(key.endsWith("Text")&&v)style.labels=true;
    if((key.endsWith("Fill")&&v||key==="paint")&&style.skin==="paper"){
      style.skin="school";l.mode="atlas";
    }
    if(key==="auto"&&!shownSubs())selectLayers();
    if(key==="provinceFill"&&v&&!l.provinceOpacity)l.provinceOpacity=100;
    if(key==="countryFill"&&v&&!style.opacity)style.opacity=100;
    if(key==="provinceLine"&&v&&!style.subWeight)style.subWeight=100;
    if(key.endsWith("Line")&&v&&!style.width)style.width=1.4;
    restyle();
  }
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
      if(item.parent&&!shownSubs()){enableProvince();restyle();}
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
    $("daScopeBox").hidden=!items.length||view==="style"||view==="letter";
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
    if(key==="province"&&!shownSubs()){enableProvince();restyle();}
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
    letter?.exit();letter?.restore(0,0);
    scope="auto";forgetSet();focusId=0;overview=null;paintLevel=-1;
    clear();dropImport();batch=false;$("daBatch").textContent="批量命名";$("daBatch").setAttribute("aria-pressed",false);$("daBatchTip").hidden=true;edited=false;serial++;undo=[];redo=[];poly=[];pen=null;drawingNew=false;
    try{({items,grid}=D.read(data));}catch{items=[];grid=null;hint("政区数据无效，已跳过该图层。");}
    style=D.style(data?.style);view="edit";mode="select";
    active=items.some(o=>o.id===data?.active)?data.active:items[0]?.id||0;
    $("daQuery").value="";$("daReview").hidden=true;
    $("daHoverFill").checked=true;$("daRiverFill").checked=false;
    $("daProtect").checked=$("daFillReview").checked=false;$("daMeta").open=false;
    invalidate();syncStyle();
  }
  function settings(){
    if(!items.length)return {items:[],style:overview?.style||style};
    stored??=D.serialize(grid);
    return {...stored,items,style:overview?.style||style,active};
  }
  function invalidate(){
    clearBucket(true);
    shape=null;analysis=null;stored=null;art=null;
    if(pending?.src&&pending.land===mask){pending.overlap=null;refreshInheritance();}
    if(focusId&&(!items.some(o=>o.id===focusId&&!o.parent)||!bounds(focusId))){
      restoreView();if(model&&tab==="political")applyZoom();
    }
    districtPanel.sync(style,items,focusId);
  }
  function clear(){
    box.clear();clearBucket(true);
    letter?.exit();forgetSet();desk.close();cursorRing.hidden=true;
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
      size+=undo[i].fill?.runs.byteLength||undo[i].block?.values.byteLength||0;
      if(i<undo.length-28||size>48*1024*1024){undo.splice(0,i+1);break;}
    }
  }
  // Caption lists are replaced atomically. An undo step for type never
  // copies or repacks the ownership grid, even on a large imported map.
  function typeStep(o,index,slot){
    return {captionId:o.id,index,slot,points:o.captionLayouts?.[slot]};
  }
  function reflowCaptions(){
    if(!art||!shape||tab!=="political")return false;
    const type=districtType.layout(items,display(),shape);
    Object.assign(art,type,{ink:art.boundaries+type.labels});
    const old=$("daArt").querySelector("#district-labels");
    if(old)old.outerHTML=type.labels;else render();
    if(routes.has())routes.paint();
    return true;
  }
  function applyCaptions(o,slot,points){
    layouts.write(o,slot,points);
    if(!reflowCaptions())art=null;
    placeSheet.refresh();queueSave();
  }
  function saveCaptions(next,index){
    const o=selected(),slot=layouts.key(display());
    if(!o||!typesetting())return;
    // Automatic layout needs an explicit override only over a legacy name.
    if(next&&!next.length&&!o.captions)next=undefined;
    if(JSON.stringify(o.captionLayouts?.[slot])===JSON.stringify(next))return;
    remember(typeStep(o,index,slot));applyCaptions(o,slot,next);
  }
  function history(forward){
    if(!pen)flushEntry();
    const from=forward?redo:undo,to=forward?undo:redo;
    if(!from.length||pen)return;
    letter.cancel();forgetSet();const old=from.pop();
    if(old.captionId){
      const o=items.find(t=>t.id===old.captionId);
      if(!o)return;
      to.push(typeStep(o,old.index,old.slot));
      const here=old.slot===layouts.key(display())&&(!focusId||(o.parent||o.id)===focusId);
      if(here){
        active=o.id;drawingNew=false;letter.restore(o.id,old.index);
      }else{
        hint((forward?"已重做":"已撤销")+" · "+layouts.names[old.slot]+" · "+o.name);
      }
      applyCaptions(o,old.slot,old.points);
      if(live())panel();
      return;
    }
    if(old.fill){
      const {runs,owner}=old.fill;
      to.push({active,fill:{runs,owner:grid[runs[0]]}});
      active=old.active;
      bucket.apply(grid,old.fill,owner);
    }else{
      to.push(snapshot());
      items=old.items;active=old.active;grid=old.block?D.unpack(old.block):null;
    }
    if(mode!=="fill"||!rules().canPaint(selected()))mode="select";
    complete();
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
    const shown=display();
    paintLevel=shown.level;
    shape??=A.shapes(items,grid,shown);
    art=A.draw(items,shown,shape);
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
    const vector=!shape.warning,relief=style.shading??style.skin==="relief";
    panel.hidden=!vector;
    paper.classList.toggle("da-vector",vector);
    paper.classList.toggle("da-shade",vector&&relief);
    if(!vector||relief)A.surface(items,grid,display(),ctx(canvas));
    if(!vector){panel.replaceChildren();$("daWater").hidden=true;if(rebuild)drawLines();}
    else if(rebuild||$("daWater").hidden===$("streams").checked)water();
    const layer=$("daArt");layer.hidden=false;
    layer.innerHTML=A.svg(art.ink);
    delete layer.dataset.penUnit;
    districtBorders.rescale(layer,style,canvas.getBoundingClientRect().width/w);
    districtPanel.status(style,focusId);
    const {total,land}=sum(),unclaimed=land-total;
    $("legend").innerHTML='<span><u style="background:'+style.sea+'"></u>水域</span><span><u style="background:'+D.styles[style.skin][3]+'"></u>未分配 '+(unclaimed*100/(land||1)).toFixed(1)+'%</span><span>'+items.filter(o=>!o.parent).length+' 国 · '+items.filter(o=>o.parent).length+' 省州</span>';
    $("legend").insertAdjacentHTML("beforeend","<span>"+(vector?(relief?"SVG · 晕渲":"SVG"):"栅格回退")+"</span>");
    if(focusId){const tag=document.createElement("span");tag.textContent="聚焦 · "+sum().byId.get(focusId)?.name;$("legend").append(tag);}
    if(shape.warning)hint("政区节点过密，已切换至栅格预览。请清理杂色或重新导入纯色分区。");
    draftShape();markSelected();if(typesetting())letter.sync();
  }
  function water(){
    // A display-only width change does not move an inspected centerline.
    const keep=gaps.guiding||gaps.active&&(!$("daRiverFill").checked||$("streams").checked&&wallSource===model?.rivers);
    clearBucket(!keep);
    if(!shape||shape.warning)return false;
    districtView.water(shape);return true;
  }
  // A 1:1 PNG must keep even one-pixel islands in their original
  // colours. SVG antialiasing there would invent new import categories.
  function paintNative(dest){A.surface(items,grid,display(),dest);}
  function baseSVG(){return art?.base&&!(style.shading??style.skin==="relief")&&!shape?.warning?A.svg(art.base):"";}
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
    if(key==="letter"&&(poly.length||pen))return hint("请先完成或取消政区草图。");
    if((key==="list"||key==="letter")&&$("propertyPanel").inert)$("drawerToggle").click();
    if(view==="letter")letter.exit();
    flushEntry();view=key;
    if(key==="style"||key==="letter")forgetSet();
    if(key==="letter"){
      if(tab!=="political")show("political");
      if(focusId&&sum().root[active]!==focusId)active=focusId;
      if(!selected()&&items.length)active=items[0].id;
      drawingNew=!items.length;
    }
    if(key!=="edit"){box.clear();mode="select";poly=[];draftShape();}
    panel();$("panelScroll").scrollTop=0;
  }
  function enter(){
    if(pane!=="districts"||!model)return;
    if(tab!=="political"||$("daArt").hidden)show("political");
    if(!items.length)drawingNew=true;
    analysis=null;panel();
  }
  function exit(){
    box.clear();clearBucket(true);
    letter.exit();flushEntry();
    forgetSet();desk.close();
    if(pen)stop({pointerId:pen.id,type:"pointercancel"});
    mode="select";poly=[];drawingNew=false;cursorRing.hidden=true;
    $("daDraft").replaceChildren();
  }
  function revealProvince(){
    if(selected()?.parent&&!shownSubs()){enableProvince();restyle();}
  }
  function choose(id){
    if(!items.some(o=>o.id===id))return;
    flushEntry();
    forgetSet();
    if(scope==="country"&&items.find(o=>o.id===id)?.parent)scope="province";
    if(focusId&&sum().root[id]!==focusId){restoreView();applyZoom();restyle();}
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
    const next=D.entry({popTarget:drawingNew?undefined:old?.popTarget,urbanRate:drawingNew?undefined:old?.urbanRate,
      captions:drawingNew?undefined:old?.captions,captionLayouts:drawingNew?undefined:old?.captionLayouts,locked:!drawingNew&&old?.locked,name,alias:$("daAlias").value,color:$("daColor").value,stroke:$("daStroke").value,note:$("daNote").value,parent},id);
    const created=drawingNew||!old,changedParent=created||old.parent!==parent;
    const guard=rules();
    if(changedParent&&(guard.blocked(parent)||!created&&guard.whole(old.id))){
      $("daParent").value=String(created?0:old.parent);return lockedTip();
    }
    if(created&&items.length>=512)return hint("最多支持 512 个政区。");
    if(created||JSON.stringify(old)!==JSON.stringify(next)){
      remember(snapshot());grid??=new Uint16Array(w*h);
      if(created)items.push(next);
      else{
        Object.assign(old,next);
        if(next.parent){delete old.popTarget;delete old.urbanRate;}
      }
    }
    active=id;
    if(changedParent)forgetSet();
    if(next.parent&&scope==="country")scope="province";
    if(!next.parent&&scope==="province"&&changedParent)scope="country";
    if(next.parent&&!shownSubs()){enableProvince();syncStyle();}
    if(created){
      $("daName").blur();mode="poly";complete();$("panelScroll").scrollTop=0;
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
    box.clear();restoreView(false);forgetSet();scope="auto";
    if(batch)batchView(false);
    remember(snapshot());items=data.items;grid=data.grid;active=items[0].id;
    dropImport();$("daReview").hidden=true;mode="select";view="edit";$("daQuery").value="";
    syncStyle();complete();$("panelScroll").scrollTop=0;
  }
  function ordered(){
    const all=[];
    for(const o of items)if(!o.parent)all.push(o,...items.filter(p=>p.parent===o.id));
    return all;
  }
  function panel(){
    edited=false;
    for(const el of document.querySelectorAll("[data-dview]"))el.setAttribute("aria-pressed",el.dataset.dview===view);
    for(const key of ["Edit","List","Style","Letter"])$("da"+key).hidden=key.toLowerCase()!==view;
    $("daImportCard").hidden=view==="letter";$("daOutput").hidden=view==="style";$("daStart").hidden=!!items.length;
    $("daLayerExample").hidden=$("daExample").hidden=!isSampleMap(label)||w!==1514||h!==744;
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
    $("daOwner").hidden=!items.length;
    $("daToProps").hidden=$("daToTools").hidden=$("daBoxRow").hidden=draft;
    const props=$("daProps"),toolsCard=$("daTools");
    if(draft&&props.nextElementSibling!==toolsCard)toolsCard.before(props);
    if(!draft&&props.previousElementSibling!==toolsCard)toolsCard.after(props);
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
    if(typesetting())letter.sync();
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
    const b=bounds(id);if(!b)return;
    const {x0,x1,y0,y1}=b;
    const k=Math.min((stage.clientWidth-26)/w,(stage.clientHeight-26)/h);
    zoom=clamp(.8*Math.min(stage.clientWidth/(x1-x0+1),stage.clientHeight/(y1-y0+1))/k,1,10);
    left=(w-x1-x0)*k*zoom/2;topY=(h-y1-y0)*k*zoom/2;applyZoom();
  }
  function setMode(key){
    box.arm(false);gaps.stop();clearBucket(key!=="fill");
    if(key!=="poly")poly=[];
    mode=key;cursorRing.hidden=true;
    if(live())stage.style.cursor=mode==="pan"?"grab":mode==="select"?"":"crosshair";
    for(const b of $("daGrid").children)b.setAttribute("aria-pressed",String(mode===b.dataset.dtool));
    deskState();
    $("daQuickRiver").hidden=drawingNew||!active||key==="fill";
    $("daBrushRow").hidden=!["brush","erase","pull","smooth"].includes(mode);
    $("daSnapRow").hidden=!["poly","pull"].includes(mode);
    $("daPolyRow").hidden=mode!=="poly";
    $("daProtect").parentElement.hidden=drawingNew||!active||!["brush","poly","lasso","fill"].includes(mode);
    $("daGapCheck").hidden=$("daFillOptions").hidden=$("daFillReview").parentElement.hidden=drawingNew||!active||mode!=="fill";
    updateToolTip();
    draftShape();
  }
  function toggleBox(remove=false){
    if(!live()||worker||pen)return;
    if(poly.length)return hint("请先完成或取消政区草图。");
    if(view!=="edit")switchView("edit");
    if(multi)stopSet();
    if(gaps.guiding)setMode("fill");
    gaps.stop();clearBucket();cursorRing.hidden=true;
    if(remove)box.clear();else box.arm(!box.armed);
    stage.style.cursor=box.armed?"crosshair":mode==="pan"?"grab":mode==="select"?"":"crosshair";
    updateToolTip();
  }
  function updateToolTip(){
    if(box.armed){
      $("daTip").textContent="拖出矩形限制绘制范围。按 Esc 取消框选。";
      return;
    }
    if(gaps.guiding){
      $("daTip").textContent="沿虚线补画一笔，松开后返回油漆桶。按 Esc 取消。";
      return;
    }
    if(gaps.sealing){
      $("daTip").textContent="点另一侧切换预览。只会划入条纹覆盖的地块。Esc 返回检查。";
      return;
    }
    if(gaps.active){
      $("daTip").textContent="检查中，点击地块只查找缺口。按 Esc 返回填色。";
      return;
    }
    const tip=mode==="fill"&&$("daRiverFill").checked?"点击河流和边界围成的地块，国界沿河道中线划分。按住 Shift 点击可确认范围。":instructions[mode];
    $("daTip").textContent=tip+(selected()?.parent&&mode!=="pan"?" 省州只能在上级国家内绘制。":"");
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
      if(!mask[i]||!box.contains(i)||guard.blocked(work[i])||!allowed)return;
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
  let walls=null,wallSource=null,previewPart=null,hoverTimer=0,hoverFrame=0;
  const bucket=districtBucket,gaps=districtGapView(updateToolTip,sealPlan);
  const openRiver="河道未隔开这片领土。单击检查缺口。";
  function clearBucket(release=false){
    clearTimeout(hoverTimer);cancelAnimationFrame(hoverFrame);
    hoverTimer=hoverFrame=0;
    $("daFillStatus").hidden=true;
    const layer=$("daFillGlow");layer.hidden=true;
    previewPart=null;
    if(release){
      gaps.stop();walls=wallSource=null;
      if(layer.width)layer.width=layer.height=0;
    }
  }
  function bucketProblem(i,o,guard,river){
    if(!box.contains(i))return "请在选框内操作，或先清除选框。";
    if(!grid||!mask[i])return "油漆桶只能填充陆地。";
    const source=grid[i];
    if(source===o.id)return "这一块已经属于当前政区。";
    if(guard.blocked(source)||guard.blocked(o.id))return "领土已锁定，请先解锁对应的国家或省州。";
    if(!guard.canPaint(o))return scope==="province"?"请先选择或新建一个省州。":"请先选择一个国家。";
    if((o.parent||scope==="province")&&!shownSubs())return "请先显示省级图层，核对范围后继续绘制。";
    if(o.parent&&guard.root[source]!==o.parent)return "省州只能填充本国境内的地块。";
    if(!guard.pair(source,o.id))return "国界模式保留本国省州。切换到混合模式可将省州退回上级国家。";
    if($("daProtect").checked&&source!==o.parent)
      return "已启用「仅填空白领土」。取消勾选后可替换已填色地块。";
    if(river&&!$("streams").checked)return "请先在地图上方勾选「河流」。";
    if(river&&!model.rivers.length)return "地图上没有河道，请关闭「沿河填充」。";
    return "";
  }
  function bucketSearch(i,river){
    if(river&&(!walls||wallSource!==model.rivers)){
      wallSource=model.rivers;
      walls=bucket.barriers(wallSource,w,h,riverCenterline);
    }
    return bucket.region(grid,box.land(),w,i,river?walls:null);
  }
  function inspectGaps(i,part=null){
    clearBucket();
    const river=$("daRiverFill").checked;
    if(!box.contains(i))return hint("请在选框内操作，或先清除选框。");
    if(gaps.sealing)return gaps.seed(i);
    gaps.check(i,river,()=>bucketSearch(i,river),part,()=>walls,box.land());
  }
  function bucketLabel(i,o,guard,part,river){
    const from=guard.byId.get(grid[i])?.name||"未分配";
    return (river?"沿河填充 · ":"")+from+" → "+o.name+" · "+pretty(area(part.count))+" km²";
  }
  function positionBucket(x,y){
    const el=$("daFillStatus"),r=stage.getBoundingClientRect();
    x-=r.left;y-=r.top;
    const dx=el.offsetWidth,dy=el.offsetHeight;
    el.style.left=Math.max(6,Math.min(x+16,r.width-dx-6))+"px";
    el.style.top=Math.max(6,y+dy+30<r.height?y+20:y-dy-14)+"px";
  }
  function hoverBucket(e,p){
    if(gaps.active)return;
    if(!$("daHoverFill").checked||!p.inMap||!grid||!active||drawingNew||drag||spaceHeld||picking||
      e.buttons||e.altKey||e.pointerType==="touch"||e.target.closest("button,#legend,#busy")||document.querySelector("dialog[open]"))
      return clearBucket();
    const i=(p.y|0)*w+(p.x|0),river=$("daRiverFill").checked;
    const {clientX:x,clientY:y}=e;
    if(previewPart?.river===river&&previewPart.seen[i])return positionBucket(x,y);
    clearBucket();
    if(!mask[i])return;
    const status=(text,blocked)=>{
      const el=$("daFillStatus");el.textContent=text;
      el.toggleAttribute("data-blocked",blocked);el.hidden=false;positionBucket(x,y);
    };
    hoverTimer=setTimeout(()=>{
      const o=selected();
      if(!live()||mode!=="fill"||!o||worker)return;
      const guard=rules(),problem=bucketProblem(i,o,guard,river);
      if(problem)return status(problem,true);
      function* prepare(){
        const part=yield* bucketSearch(i,river);
        previewPart=part;part.river=river;
        if(river&&!part.cut)return status(openRiver,true);
        yield* bucket.paint($("daFillGlow"),part,o.color,w,h);
        status(bucketLabel(i,o,guard,part,river),false);
      }
      const search=prepare();
      function advance(){
        const until=performance.now()+6;
        do{
          if(search.next().done)return;
        }while(performance.now()<until);
        hoverFrame=requestAnimationFrame(advance);
      }
      advance();
    },135);
  }
  function fill(x,y,review,guard){
    const o=selected(),i=y*w+x,river=$("daRiverFill").checked;
    const cached=previewPart?.river===river&&previewPart.seen[i]?previewPart:null;
    clearBucket();
    const problem=bucketProblem(i,o,guard,river);
    if(problem)return hint(problem);
    const part=cached||bucket.finish(bucketSearch(i,river));
    if(river&&!part.cut)return inspectGaps(i,part);
    finishFill(i,part,river,review,o,guard);
  }
  function* sealPlan(i,source,river,selectedPins){
    const guard=rules(),o=selected(),before=grid;
    const problem=bucketProblem(i,o,guard,river);
    if(problem)return {problem};
    const trial=river?walls.slice():new Uint8Array(grid.length);
    for(const {a,b} of selectedPins)bucket.segment(trial,w,h,a,b);
    const part=yield* bucket.region(grid,source.seen,w,i,trial);
    if(!part||part.count>=source.count)
      return {problem:"两侧仍然相通，请检查其他缺口。"};
    return {part,color:o.color,label:bucketLabel(i,o,guard,part,river),commit(){
      if(!live()||mode!=="fill"||grid!==before||worker||active!==o.id||!gaps.sealing)return;
      const fresh=rules(),error=bucketProblem(i,o,fresh,river);
      if(error)return hint(error);
      finishFill(i,part,river,false,o,fresh);
    }};
  }
  function finishFill(i,part,river,review,o,guard){
    const result=bucketLabel(i,o,guard,part,river);
    // Each connected fill has exactly one old owner. Preserve only its
    // spans when smaller than a raw map. Keep a full snapshot for noisy runs.
    const commit=()=>{
      const delta=part.runs.length*4<grid.byteLength;
      remember(delta?{active,fill:{runs:Uint32Array.from(part.runs),owner:grid[i]}}:snapshot());
      bucket.apply(grid,part,o.id);complete();
      hint(result+" · Ctrl+Z 撤销",2100);
    };
    if(review||$("daFillReview").checked){
      const work=grid.slice(),count=bucket.apply(work,part,o.id);
      desk.preview("油漆桶填色范围",result+" · "+pretty(count)+" 像素",items,work,grid,[],commit);
    }else commit();
  }
  function deskState(){
    desk.sync(live()&&view!=="letter",mode,drawingNew?null:selected(),undo.length||poly.length,redo.length,drawingNew);updateScope();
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
    items.push(entry);active=entry.id;view="edit";mode="poly";if(parent)enableProvince();
    complete();$("panelScroll").scrollTop=0;
    hint("已建「"+entry.name+"」 · 逐点勾画，按 B 涂色或 L 圈选。",2400);
  }
  const atPoint=p=>{
    const i=(p.y|0)*w+(p.x|0);
    return mask[i]&&grid?.[i]?(scope!=="country"&&shownSubs()&&(!focusId||sum().root[grid[i]]===focusId)?grid[i]:sum().root[grid[i]]):0;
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
      if(cmd==="focus")return focusCountry(o.parent||o.id);
      if(cmd==="letter")return switchView("letter");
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
      if(cmd==="box")toggleBox();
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
    if(key==="fill"&&!$("propertyPanel").inert)$("daTools").scrollIntoView({block:"nearest"});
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
        remember(snapshot());items.push(...extra);grid=result;mode="select";enableProvince();complete();batchView(true,extra[0].id);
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
        if(!shape?.warning)districtView.paint(items,grid,pen.work,display(),pen.dirty);
        else A.surface(items,pen.work,display(),ctx(canvas),false,pen.dirty);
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
    ops.pull(grid,dr.work,dr.edge,mode==="smooth"?p:snapped(p),r,mode,box.land());
    previewWork(dr.edge,dr.edge,d);
  }
  function drawLasso(){
    $("daDraft").innerHTML=A.svg('<polygon points="'+poly.map(p=>p.x+","+p.y).join(" ")+'" fill="'+selected().color+'" fill-opacity=".35" stroke="#fff" stroke-width="'+(1.7*w/canvas.getBoundingClientRect().width)+'" stroke-linejoin="round"/>');
  }
  function edgeHint(p){
    const e=ops.edge(grid,p,sum().root,shownSubs(),rules().pair,box.land());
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
      const out=ops.natural(grid,active,sum().root,box.land());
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
    stage.addEventListener("pointerleave",()=>{clearBucket();if(live()&&!pen){cursorRing.hidden=true;if(edgeMode())$("daDraft").replaceChildren();}});
  }

  function closePoly(){
    if(!live()||poly.length<3||pen||drawingNew)return;
    flushEntry();
    const split=mode==="split",o=selected(),next=split?makeEntry():null;
    const root=sum().root,guard=rules();
    const dr=split?{work:grid.slice(),apply(i){if(mask[i]&&box.contains(i)&&!guard.blocked(grid[i])&&root[grid[i]]===active)this.work[i]=next.id;}}:edit("poly");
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
    if(mode==="fill"&&(e.button||e.altKey||spaceHeld))clearBucket();
    if(typesetting())return;
    if(!live()||worker||picking||pen||e.target.closest("button,#legend,#busy,#daGapDock"))return;
    if(e.button===2){e.stopImmediatePropagation();return;}
    if(spaceHeld||e.button||mode==="pan"&&!box.armed)return;
    const p=markMouse(e);if(!p.inMap)return;
    if(document.activeElement?.closest("#districts,#streams,#weight"))document.activeElement.blur();
    flushEntry();
    const x=p.x|0,y=p.y|0;
    if(box.armed){
      e.preventDefault();e.stopImmediatePropagation();
      pen={id:e.pointerId,box:box.begin({x,y})};
      stage.setPointerCapture(e.pointerId);return;
    }
    if(mode==="fill"&&gaps.active&&!e.altKey){
      e.preventDefault();e.stopImmediatePropagation();
      return inspectGaps(y*w+x);
    }
    if(mode==="pick"||e.altKey){
      e.preventDefault();e.stopImmediatePropagation();pick(p,e.altKey);return;
    }
    if(mode==="select"){
      if(view==="style"&&!e.shiftKey)return;
      const id=atPoint(p);
      if(!id)return;
      e.preventDefault();e.stopImmediatePropagation();
      if(multi||e.shiftKey){if(!multi)beginSet(true);toggleInSet(id);return;}
      choose(id);return;
    }
    if(!selected()||drawingNew)return;
    e.preventDefault();e.stopImmediatePropagation();
    if(!box.contains(y*w+x)&&!["poly","lasso","split"].includes(mode))
      return hint("请在选框内操作，或先清除选框。");
    if((selected().parent||scope==="province")&&!shownSubs()){
      enableProvince();restyle();
      return hint("已恢复省级图层，请核对范围后继续绘制。");
    }
    const guard=rules();
    if(!edgeMode()&&!guard.canPaint(selected())){
      if(guard.blocked(active))return lockedTip();
      return hint(scope==="province"?"请先选择或新建一个省州。":"请先选择一个国家。");
    }
    if(mode==="fill")return fill(x,y,e.shiftKey,guard);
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
      const edge=ops.edge(grid,p,sum().root,shownSubs(),guard.pair,box.land());
      if(!edge)return hint("请从当前编辑范围内未锁定的界线开始拖动。");
      pen={id:e.pointerId,edge,work:grid.slice()};
      $("daArt").hidden=true;$("daDraft").replaceChildren();
      if(mode==="smooth")bend(p);
    }else{
      pen={...edit(mode),id:e.pointerId,guide:gaps.guiding};stamp(p,p);
    }
    stage.setPointerCapture(e.pointerId);
  }
  function move(e){
    if(typesetting())return;
    if(!live()||worker)return;
    const p=markMouse(e);
    if(box.armed){
      if(pen?.box&&e.pointerId===pen.id){
        e.stopImmediatePropagation();box.move(pen.box,p);
      }
      return;
    }
    if(mode==="fill"&&!pen)return hoverBucket(e,p);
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
    if(was.box){
      if(e.type==="pointerup")box.move(was.box,markMouse(e));
      box.finish(was.box,e.type==="pointerup");
      setMode(mode);return;
    }
    if(was.guide)hint("");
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
    if(was.guide&&live())setMode("fill");
  }

  function rescale(k){
    if(mode==="fill")clearBucket();
    if(tab!=="political"||!style)return;
    if(shape&&!pen&&paintLevel!==L.tier(style,zoom,focusId)){
      render();placeSheet.refresh();
    }
    districtBorders.rescale($("daArt"),style,k);
    if(box.limited||box.armed)box.rescale(k);
    if(gaps.active||gaps.guiding)gaps.draw();
    if(typesetting()&&!letter.busy())letter.draw();
  }
  function syncStyle(){
    districtPanel.sync(style,items,focusId);
    for(const b of $("daBorder").children)b.setAttribute("aria-pressed",b.dataset.dline===style.border);
    for(const b of $("daSkins").children)b.setAttribute("aria-pressed",b.dataset.skin===style.skin);
    for(const key of ["width","opacity","sea","ink","labels","subs","bilingual","subBorder","subWeight"]){
      const el=$("da"+key[0].toUpperCase()+key.slice(1));
      if(el.type==="checkbox")el.checked=style[key];else el.value=style[key];
      if(el.type==="range")el.previousElementSibling.value=el.value+(key==="opacity"||key==="subWeight"?"%":"");
    }
  }
  function preset(key){
    L.preset(style,key);
    if(key==="local"&&!focusId&&items.some(o=>!o.parent&&o.captionLayouts?.local?.length))
      style.layers.countryText=true;
    selectLayers();restyle();
  }
  function switchLayout(key){
    if(!typesetting()||worker||letter.busy())return;
    const o=selected();
    if(key==="focus"){
      if(!o)return;
      const id=o.parent||o.id;
      if(!bounds(id))return hint("这个国家还没有领土。");
      focusCountry(id);
      if(o.parent){active=o.id;panel();}
    }else if(key==="back"){
      focusCountry(0);
    }else if(Object.hasOwn(L.modes,key)){
      letter.exit();
      if(focusId){restoreView();applyZoom();}
      preset(key);panel();
    }
    $("panelScroll").scrollTop=0;
  }
  function restyle(){
    syncStyle();render();placeSheet.refresh();routes.refresh();queueSave();
  }
  function csv(){
    const body=[["编号","名称","上级","副名","面积 km²","平均海拔 m","最高海拔 m","平均气温 °C","森林覆盖 %","城市与首都","陆上相邻","备注"]];
    for(const o of ordered()){
      const a=metrics(o);
      body.push([o.id,o.name,sum().byId.get(o.parent)?.name||"",o.alias,...a.slice(0,6),a[6].join("、"),o.note]);
    }
    download(new Blob([placeFiles.csv(body)],{type:"text/csv;charset=utf-8"}),"district-statistics.csv");
  }
  let sourceFile=null,exclude=[],alignment=null;
  const wizard=districtWizard();
  function dropImport(){
    wizard.reset();
    districtSplitPanel.close();districtMatchPanel.close();districtInheritPanel.close();districtDeltaPanel.close();districtAlign.close();$("daAlign").disabled=false;pending=null;sourceFile=null;alignment=null;exclude=[];
    $("daAlign").hidden=$("daAligned").hidden=true;
  }
  async function alignImport(){
    if(!sourceFile||!live())return;
    const token=serial,land=mask,file=sourceFile;
    let pic;
    try{
      pic=await createImageBitmap(file);
      if(token!==serial||land!==mask||sourceFile!==file||!live())return;
      districtAlign.open({pic,W:w,H:h,land,meters:model?.meters,
        blank:$("daBlank").value,initial:alignment,apply:next=>review(next,true)});
    }catch(err){hint(err.message||"分区图读取失败。",5200);}
    finally{pic?.close();}
  }
  async function importFile(event){
    const file=$("daFile").files[0];$("daFile").value="";
    if(!file||!live())return;
    dropImport();sourceFile=file;
    $("daAlign").hidden=file.size>50*1024*1024||!/\.(png|webp)$/i.test(file.name);
    $("daGrow").checked=false;$("daAccept").disabled=false;
    $("daInherit").checked=$("daRetain").checked=$("daExtend").checked=$("daShowPatch").checked=true;
    $("daReach").value="0";$("daBlank").value="";
    await review();
  }
  function markExtensions(){
    if(!pending)return;
    const el=$("daPreview"),layer=el.querySelector("[data-changes]"),on=$("daShowPatch").checked;
    if(layer)layer.style.display=on?"":"none";
    else el.firstElementChild?.showChanges?.(on);
  }
  function applyExtension(){
    if(!pending||pending.land!==mask)return;
    const {base,land}=pending,on=$("daExtend").checked;
    $("daReach").disabled=!on;
    const range=on?(+$("daReach").value||Infinity):0;
    const {grid:out}=districtImport.extend(base.grid,land,w,range);
    pending.candidate=out;
    showImport(out,new Map());
  }
  function refreshCountryLinks(){
    const p=pending;
    p.links=districtCountryMatch(items,p.base.items,p.choices);
    const l=p.links,show=!!grid&&items.some(o=>!o.parent);
    $("daMatch").hidden=$("daMatchInfo").hidden=!show;
    $("daRetainRow").hidden=!l.linked;
    if(!show)return;
    p.overlap??=districtCountryOverlap(items,grid,p.base.items,p.base.grid,mask);
    const suspect=p.base.items.filter(t=>l.mode.get(t.id)==="auto"&&p.overlap.score(t.id,l.byNew[t.id])<.5).length;
    const check=l.unmatched+suspect+l.conflicts.size;
    $("daMatchInfo").dataset.alert=String(!!check);
    $("daMatchInfo").textContent="已对应 "+l.linked+" / "+p.base.items.length+
      (l.manual?" · "+"手动 "+l.manual:"")+(l.created?" · "+"新国家 "+l.created:"")+
      (check?" · "+"需要核对 "+check:"");
  }
  function splitImport(){
    if(!pending?.src||pending.land!==mask)return;
    flushEntry();
    const p=pending,raw=p.raw;
    const scan=districtSplitScan(w,raw.grid,grid,items);
    if(scan.fragmented)return hint("地块过多。请先清除旧界线或减少图片杂色。",5000);
    if(!scan.rows.length)return hint("没有可拆分的地块。");
    const links=districtCountryMatch(items,raw.items,p.choices);
    districtSplitPanel.open({raw,scan,oldItems:items,links,changes:p.splits,edited:p.edits.size,
      apply:(base,changes)=>{
        if(p!==pending||p.land!==mask)return;
        const keys=new Set(base.items.map(o=>o.color.toLowerCase()));
        p.choices=new Map([...p.choices].filter(([c])=>keys.has(c)));
        p.base=base;p.splits=changes;p.overlap=null;
        applyExtension();
      }
    });
  }
  function matchImport(){
    if(!pending?.src||pending.land!==mask||!grid)return;
    flushEntry();refreshCountryLinks();
    const p=pending;
    districtMatchPanel.open({oldItems:items,previous:grid,items:p.base.items,next:p.base.grid,
      choices:p.choices,overlap:p.overlap,edited:p.edits.size,apply:(choices,links)=>{
        if(p!==pending||p.land!==mask)return;
        const changed=p.base.items.some(t=>links.byNew[t.id]!==p.links.byNew[t.id]);
        p.choices=choices;
        if(changed&&p.edits.size)showImport(p.candidate,new Map());
        else refreshInheritance();
      }});
  }
  function checkImport(){
    if(!pending||pending.land!==mask)return;
    flushEntry();
    const p=pending;
    districtDeltaPanel.open({W:w,H:h,land:mask,oldItems:items,previous:grid||new Uint16Array(mask.length),
      items:p.base.items,next:p.candidate,base:p.base.grid,links:p.links,saved:p.edits,prior:p.src.grid,
      apply:(out,edits)=>{
        if(p!==pending||p.land!==mask)return;
        showImport(out,edits);
      }
    });
  }
  function calculateInheritance(extend){
    return districtInheritance({W:w,land:mask,previous:grid,oldItems:items,next:pending.src.grid,
      items:pending.src.items,links:pending.links,retain:$("daRetain").checked,extend});
  }
  function refreshInheritance(plan=null){
    if(!pending?.src||pending.land!==mask)return;
    refreshCountryLinks();
    const available=!!grid&&items.some(o=>o.parent);
    const on=available&&$("daInherit").checked;
    const p=on?(plan||calculateInheritance($("daGrow").checked)):null;
    pending.inheritance=p;
    $("daProvincePanel").hidden=!available;
    $("daProvinceOpen").hidden=!on;
    $("daGrow").parentElement.hidden=!p?.acquired;
    $("daAccept").disabled=!!p?.overflow||!!pending.links.conflicts.size;
    wizard.update(pending,items,grid,p);
    if(!available)return;
    $("daProvinceSummary").textContent=p?
      "保留省州 "+pretty(p.kept)+" / "+pretty(p.rows.length)+" · "+"边界调整 "+pretty(p.adjusted)+
      (p.empty?" · "+"暂无辖地 "+pretty(p.empty):"")+
      (p.acquired?" · "+"新增直辖 "+pretty(p.direct)+" 格":""):
      "仅导入国家，原省州将全部移除。";
    const warning=p?.overflow?"超过 512 个政区上限。请减少导入国色或关闭省州继承。":
      p?.missing?pretty(p.missing)+" 个省州的国家未对应，替换时将移除。可在国家对应表中调整。":"";
    $("daProvinceWarn").hidden=!warning;$("daProvinceWarn").textContent=warning;
  }
  function previewInheritance(){
    if(!pending||pending.land!==mask)return;
    flushEntry();refreshInheritance();
    const p=pending;if(!p.inheritance)return;
    districtInheritPanel.open({oldItems:items,previous:grid,initial:p.inheritance,
      grow:$("daGrow").checked,calculate:calculateInheritance,apply:(grow,plan)=>{
        if(p!==pending||p.land!==mask)return;
        $("daGrow").checked=grow;refreshInheritance(plan);
      }});
  }
  function showImport(out,edits){
    const {base,land}=pending,on=$("daExtend").checked,range=+$("daReach").value||Infinity;
    let filled=0,left=0,count=0,diff=base.grid;
    if(edits.size)diff=out.slice();
    for(let i=0;i<land.length;i++)if(land[i]){
      if(!out[i])left++;
      else{
        count++;
        if(!base.grid[i]&&out[i]===pending.candidate[i]){
          filled++;if(edits.size)diff[i]=0;
        }
      }
    }
    const src={...base,grid:out,count};
    pending.filled=filled;pending.left=left;
    $("daSplitInfo").textContent=pending.splits.size?
      "已拆出 "+(base.items.length-pending.raw.items.length)+" 个国家。重新识别会重置拆分。":
      "同色的国家被合并时，可点选分开的陆地重新分组。";
    pending.src=src;pending.diff=filled?diff:null;pending.edits=edits;
    $("daDecisions").hidden=!edits.size;
    $("daDecisions").textContent=edits.size?"已修正 "+pretty(edits.size)+" 处。重新配准或更改导入和补齐选项将清除修正。":"";
    $("daCheckImport").hidden=!grid||!items.length;
    const vector=districtView.preview($("daPreview"),src.items,out,pending.diff);
    $("daShowPatch").parentElement.hidden=!filled;
    markExtensions();
    $("daPatchInfo").textContent="补齐 "+pretty(filled)+" 格 · 仍空白 "+pretty(left)+" 格"+
      (on&&left&&range===Infinity?"。未接触任何政区的岛屿保持空白。":"");
    $("daReport").textContent=src.items.length+" 个国家 · "+pretty(area(src.count))+" km²"+(src.scaled?" · 已对齐底图尺寸":"")+
      (src.repair?" · 已修复 "+pretty(src.repair)+" 像素，过滤 "+pretty(src.merged)+" 种边缘色":" · 保留分区原色")+
      (!src.clean&&(src.suspicious||src.noisy)?"。检测到疑似旧界线，建议检查预览":"")+"。替换后可撤销。"+(vector?"":" 边缘过密，已改用栅格预览。")+
      (items.length?" 替换会更新国家和辖区。":"");
    refreshInheritance();
  }
  async function review(fit=alignment,fromAlign=false){
    if(!sourceFile||!live())return;
    const token=++serial,land=mask,background=fromAlign?fit.blank:$("daBlank").value,policy=$("daPolicy").value;
    const previous=pending;
    if(previous?.splits.size&&!confirm("重新配准或识别会清除本次同色拆分及国界修正，是否继续？")){
      exclude=previous.exclude.slice();
      $("daBlank").value=previous.background;$("daPolicy").value=previous.policy;
      if(fromAlign)throw Error("已取消配准，保留原拆分。");
      return;
    }
    pending=null;$("daReview").hidden=true;$("daAlign").disabled=true;
    try{
      const src=await D.importImage(sourceFile,w,h,land,policy,exclude,background,fit);
      if(token!==serial||mask!==land||!live())return;
      const blank=$("daBlank"),chip=$("daBlankChip"),guess=$("daSeaGuess");
      const colors=src.items.map(o=>o.color);
      if(background)colors.unshift(background);
      blank.replaceChildren(new Option("仅透明区域",""));
      if(colors.length>1)for(const c of colors)blank.add(new Option(c,c));
      blank.disabled=colors.length<2;blank.value=background;
      chip.hidden=!background;chip.style.background=background;
      guess.hidden=!!background||!src.sea||!colors.includes(src.sea)||colors.length<2;
      guess.textContent="将疑似海色 "+src.sea+" 设为空白";
      guess.onclick=()=>{blank.value=src.sea;review();};
      const controls=$("daExclude");controls.replaceChildren();
      const label=document.createElement("p");label.textContent="识别到的国色 · 点击排除，再点恢复";controls.append(label);
      const suspects=[...new Set([...exclude,...src.items.map(a=>a.color)])];
      for(const c of suspects){
        const b=document.createElement("button");b.style.background=c;b.title=c+(exclude.includes(c)?" · 恢复":" · 排除");
        b.setAttribute("aria-label",b.title);b.setAttribute("aria-pressed",exclude.includes(c)?"true":"false");b.textContent=exclude.includes(c)?"×":"";
        b.onclick=()=>{exclude=exclude.includes(c)?exclude.filter(t=>t!==c):exclude.concat(c);review();};controls.append(b);
      }
      // Preserve choices by RGB when alignment or cleanup reorders import ids.
      // Never carry choices into a different source file.
      const keys=new Set(src.items.map(t=>t.color.toLowerCase()));
      const choices=new Map([...(previous?.choices||[])].filter(([c])=>keys.has(c)));
      pending={raw:src,base:src,land,background,policy,exclude:exclude.slice(),choices,splits:new Map(),
        step:previous?0:null,aligned:!!fit};
      applyExtension();$("daReview").hidden=false;
      alignment=fit;
      $("daAligned").hidden=!fit;
      if(fit){
        const {dx,dy,sx,sy,angle}=fit.t;
        $("daAligned").textContent="已配准 · "+[dx,dy].map(a=>+a.toFixed(2)).join(", ")+" · "+
          +(sx*100).toFixed(2)+"% × "+ +(sy*100).toFixed(2)+"% · "+ +angle.toFixed(2)+"°";
      }
      $("daReview").scrollIntoView({block:"start"});
    }catch(err){
      if(token!==serial)return;
      exclude=[];pending=null;
      if(previous&&previous.land===mask){
        pending=previous;exclude=previous.exclude;
        $("daBlank").value=previous.background;$("daPolicy").value=previous.policy;
        $("daReview").hidden=false;
      }
      if(fromAlign)throw err;
      hint(err.message||"分区图读取失败。",5200);
      if(!previous&&!$("daAlign").hidden)$("daAlign").scrollIntoView({block:"center"});
    }finally{if(token===serial)$("daAlign").disabled=false;}
  }

  function exportMask(){
    if(!grid||!sum().total)return hint("请先绘制政区。");
    let countries;
    try{countries=districtPolicy.countryGrid(items,grid);}catch(error){return hint(error.message);}
    const temp=document.createElement("canvas");temp.width=w;temp.height=h;
    A.surface(items,countries,style,temp.getContext("2d"),true);
    temp.toBlob(blob=>{if(blob)download(blob,"district-colors.png");});
  }
  function exportCountry(){
    const b=focusId&&bounds(focusId),o=sum().byId.get(focusId);
    if(!o||!b)return hint("请先在政区图中聚焦国家。");
    if(!shape||!art||paintLevel!==L.tier(style,zoom,focusId))buildArtwork();
    const d=shape.nations.get(focusId);
    if(!d||shape.warning)return hint("请先简化政区边界。");
    const pad=Math.max(4,Math.round(Math.max(b.x1-b.x0,b.y1-b.y0)*.045));
    const rendered=A.draw(items,display(),shape,true);
    for(const r of rendered.boxes){
      b.x0=Math.min(b.x0,Math.floor(r.cx-r.rx));b.x1=Math.max(b.x1,Math.ceil(r.cx+r.rx));
      b.y0=Math.min(b.y0,Math.floor(r.cy-r.ry));b.y1=Math.max(b.y1,Math.ceil(r.cy+r.ry));
    }
    const owner=p=>p.x>=0&&p.x<w&&p.y>=0&&p.y<h&&sum().root[grid[(p.y|0)*w+(p.x|0)]]===focusId;
    // Clip tracks, not shields. A leader may legitimately place a shield
    // offshore. Decide ownership at the track station and fit the whole label.
    const shields=[],lines=routes.markup(true,shields,rendered.boxes);
    const local=shields.filter(({anchor:[x,y]})=>owner({x,y}));
    for(const r of local){
      b.x0=Math.min(b.x0,Math.floor(r.x-r.w));b.x1=Math.max(b.x1,Math.ceil(r.x+r.w));
      b.y0=Math.min(b.y0,Math.floor(r.y-r.h));b.y1=Math.max(b.y1,Math.ceil(r.y+r.h));
    }
    const frame=[b.x0-pad,b.y0-pad,b.x1-b.x0+1+pad*2,b.y1-b.y0+1+pad*2];
    const xml='<svg xmlns="http://www.w3.org/2000/svg" width="'+frame[2]+'" height="'+frame[3]+'" viewBox="'+frame.join(" ")+'">'+
      '<title>'+A.esc(o.name)+'</title><defs><clipPath id="nation-crop"><path transform="scale(.5)" clip-rule="evenodd" d="'+d+'"/></clipPath></defs>'+
      rendered.faces+'<g clip-path="url(#nation-crop)">'+districtView.waterMarkup(shape)+lines+rendered.boundaries+'</g>'+
      (local.length?'<g id="country-route-shields" fill="none" stroke-linecap="round" stroke-linejoin="round">'+local.map(r=>r.label).join("")+'</g>':"")+rendered.labels+
      placeSheet.political(owner)+'</svg>';
    const name=o.name.replace(/[<>:"/\\|?*]/g,"_").slice(0,40);
    download(new Blob([xml],{type:"image/svg+xml;charset=utf-8"}),"district-"+name+".svg");
  }
  function exportSVG(sheet=false){
    if(!shape||!art||paintLevel!==L.tier(style,zoom,focusId))buildArtwork();
    if((!sheet&&(!grid||!sum().total))||shape.warning)return hint("尚无可导出的矢量政区，或边界过密。");
    const xml=A.svg(art.base+(sheet?districtView.waterMarkup(shape):"")+routes.markup(true)+art.ink+
      (sheet?placeSheet.political():""));
    download(new Blob([xml],{type:"image/svg+xml;charset=utf-8"}),sheet?"transport-map.svg":"districts.svg");
  }
  function init(){
    letter=districtLettering({
      live:typesetting,history,save:saveCaptions,open:()=>switchView("letter"),
      switchLayout,
      ordered:()=>{
        const s=display();return ordered().map(o=>layouts.effective(o,s));
      },
      state:()=>{
        const s=display(),raw=selected();
        return {o:layouts.effective(raw,s),raw,s,art,shape};
      },
      owns:(o,x,y)=>{
        if(!grid||x<0||y<0||x>=w||y>=h)return false;
        const id=grid[Math.floor(y)*w+Math.floor(x)];
        return o.parent?id===o.id:sum().root[id]===o.id;
      },
      pick:p=>{
        const i=(p.y|0)*w+(p.x|0),id=mask[i]&&grid?.[i];
        if(!id||focusId&&sum().root[id]!==focusId)return 0;
        return shownSubs()?id:sum().root[id];
      },
      select:id=>{active=id;drawingNew=false;},
      reveal:()=>{
        const o=selected();if(!o)return;
        style.labels=true;
        if(o.parent){
          enableProvince();style.layers.provinceText=true;
          if(display().level<2)style.layers.auto=false;
        }else style.layers.countryText=true;
        restyle();
      },
      canUndo:()=>!!undo.length,canRedo:()=>!!redo.length
    });
    districtPanel.init({focus:focusCountry,change:layerChange,mode:preset});
    installDesk();
    wizard.init();
    $("daPolicy").onchange=()=>{exclude=[];review();};
    $("daBlank").onchange=()=>review();
    $("daSplit").onclick=splitImport;
    $("daMatch").onclick=matchImport;
    $("daCheckImport").onclick=checkImport;
    $("daProvinceOpen").onclick=previewInheritance;
    for(const key of ["daInherit","daGrow","daRetain"])$(key).onchange=()=>refreshInheritance();
    $("daShowPatch").onchange=markExtensions;
    $("daExtend").onchange=$("daReach").onchange=applyExtension;
    $("daEnlarge").onclick=()=>{if(pending)desk.preview("导入预览",$("daPatchInfo").textContent+" · "+$("daReport").textContent,pending.src.items,pending.src.grid,pending.diff,[],null);};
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
      b.onclick=()=>{
        if(skin==="paper")L.preset(style,"outline");
        else if(style.skin==="paper")L.preset(style,"atlas");
        style={...style,skin,sea,ink};delete style.shading;restyle();
      };$("daSkins").append(b);
    }
    for(const key of ["width","opacity","sea","ink","labels","subs","bilingual","subBorder","subWeight"]){
      const el=$("da"+key[0].toUpperCase()+key.slice(1));
      el.oninput=()=>{
        style[key]=el.type==="checkbox"?el.checked:el.type==="range"?+el.value:el.value;
        if(key==="subs"){
          if(style.subs)enableProvince();
          selectLayers();
        }
        restyle();
      };
    }
    $("daTarget").onchange=e=>choose(+e.target.value);
    $("daNew").onclick=$("daAdd").onclick=()=>create();
    $("daToProps").onclick=()=>{
      $("daProps").scrollIntoView({block:"center"});
      $("daName").focus({preventScroll:true});$("daName").select();
    };
    $("daToTools").onclick=()=>{
      flushEntry();$("panelScroll").scrollTop=0;
      $("daTarget").focus({preventScroll:true});
    };
    $("daQuickRiver").onclick=()=>{
      if(!selected()||worker||pen||drawingNew)return;
      $("daRiverFill").checked=true;
      command("fill");
      if(!$("streams").checked)hint("请先在地图上方勾选「河流」。");
    };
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
    $("daLayerExample").onclick=()=>{
      if(items.length||worker||!live())return;
      const sample=D.demo();
      for(const [parent,names] of [[1,["西山","长岬","双港","栖林","潮山","安平"]],[2,["云都","青湖","高岭","石桥","花洲","长谷","枫林","平川"]],[4,["白桦","岚山","天池","新港"]]]){
        const extra=names.map((name,i)=>D.entry({parent,name:name+"州"},sample.items.length+i+1));
        sample.grid=ops.provinces(sample.grid,parent,extra.map(o=>o.id));
        sample.items.push(...extra);
      }
      L.preset(style,"atlas");loadSet(sample);switchView("style");
      hint("6 国、20 省州。切换图式比较效果，双击地图聚焦一个国家。",5500);
    };
    $("daBrush").oninput=e=>e.target.previousElementSibling.value=e.target.value+" px";
    $("daUndo").onclick=()=>history(false);$("daRedo").onclick=()=>history(true);
    $("daBack").onclick=()=>{poly.pop();draftShape();deskState();};
    $("daDrop").onclick=()=>setMode("select");$("daClose").onclick=closePoly;
    $("daLocate").onclick=()=>locate();$("daQuery").oninput=directory;
    $("daOutput").onclick=()=>switchView("style");
    $("daImport").onclick=()=>{flushEntry();$("daFile").click();};
    $("daFile").onchange=importFile;
    $("daAlign").onclick=alignImport;
    $("daReject").onclick=()=>{dropImport();serial++;$("daReview").hidden=true;};
    $("daAccept").onclick=()=>{
      if(items.some(t=>t.locked))return hint("替换会移除锁定政区，请先在名录解锁。");
      if(!pending||pending.land!==mask)return hint("底图已变化，请重新导入。");
      flushEntry();
      refreshCountryLinks();
      if(pending.links.conflicts.size)return hint("请先处理对应冲突。");
      if(pending.inheritance){
        const plan=calculateInheritance($("daGrow").checked);
        if(plan.overflow){refreshInheritance(plan);return;}
        loadSet(plan);hint("已替换国家并保留省州 "+pretty(plan.kept)+" / "+pretty(plan.rows.length));
        return;
      }
      const keep=$("daRetain").checked;
      const old=new Map(items.filter(o=>!o.parent).map(o=>[o.id,o]));
      const imported=pending.src.items.map(t=>{
        const o=old.get(pending.links.byNew[t.id]);
        return keep&&o?{...o,id:t.id,color:t.color}:{...t};
      });
      loadSet({items:imported,grid:pending.src.grid});hint("已按颜色划分国家。可在名录中逐一命名。");
    };
    $("daBoxStart").onclick=()=>toggleBox();
    $("daBoxClear").onclick=()=>toggleBox(true);
    gaps.init();
    $("daGapBrush").onclick=()=>{
      if(!gaps.active||!live()||worker||pen)return;
      if(!rules().canPaint(selected()))return hint("请先选择可绘制的政区。");
      const g=gaps.current();if(!g)return;
      setMode("brush");gaps.guide(g);
      hint("沿虚线补画一笔，松开后返回油漆桶。按 Esc 取消。",3000);
    };
    $("daGapCheck").onclick=()=>{
      if(box.armed)toggleBox();
      clearBucket();
      if(gaps.active)gaps.stop();else gaps.begin();
    };
    $("daRiverFill").onchange=()=>setMode("fill");
    for(const id of ["daHoverFill","daProtect","streams"])$(id).addEventListener("change",()=>{
      clearBucket();
      if(id==="daProtect"&&gaps.sealing)gaps.refresh();
    });
    window.addEventListener("blur",()=>clearBucket());
    window.addEventListener("keydown",e=>{
      if(mode==="fill"&&(e.key==="Alt"||e.code==="Space"||e.key==="Escape"))clearBucket();
    },true);
    stage.addEventListener("pointerdown",start,true);
    stage.addEventListener("pointermove",move,true);
    for(const key of ["pointerup","pointercancel","lostpointercapture"])stage.addEventListener(key,stop,true);
    stage.addEventListener("dblclick",e=>{
      if(!live()||typesetting()||worker||pen||multi||e.shiftKey)return;
      const p=markMouse(e);
      if(view==="style"&&p.inMap&&atPoint(p)){e.preventDefault();return focusCountry(sum().root[atPoint(p)]);}
      if(mode==="poly"&&poly.length>=3){e.preventDefault();closePoly();}
      else if(mode==="select"&&p.inMap&&atPoint(p)&&!drawingNew){choose(atPoint(p));rename(selected());}
    });
    document.addEventListener("keydown",e=>{
    if(e.target.closest("#downloads")&&(!$("menu").hidden||e.code==="Space"))return;
      if(!live()||typesetting()||worker||e.isComposing||document.querySelector("dialog[open]"))return;
      if(box.armed&&e.key==="Escape"){
        e.preventDefault();e.stopImmediatePropagation();
        if(pen?.box)stop({pointerId:pen.id,type:"pointercancel"});else toggleBox();
        return;
      }
      if(gaps.sealing&&e.key==="Escape"){
        e.preventDefault();e.stopImmediatePropagation();gaps.back();return;
      }
      if((gaps.active||gaps.guiding)&&e.key==="Escape"){
        e.preventDefault();e.stopImmediatePropagation();
        if(pen)stop({pointerId:pen.id,type:"pointercancel"});
        setMode("fill");hint("");return;
      }
      if(multi&&e.key==="Escape"){e.preventDefault();e.stopImmediatePropagation();stopSet();return;}
      if(e.target.matches("input,select,textarea,[contenteditable=true]")&&
        !(mode==="fill"&&e.key==="Escape"&&e.target.closest("#daTools")))return;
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
    populationData:()=>({items,grid}),
    reflowCaptions,boxes:()=>art?.boxes||[],ink:()=>tab==="political"&&art?A.svg(art.ink):"",
    displayStyle:()=>style,applyStyle:s=>{style=s;restyle();},layerChange,
    exportSVG,exportMask,csv,showPlace,filterRoutes,focused:()=>focusId,exportCountry,dense:()=>!!shape?.warning,
    lettering:()=>!!letter?.busy(),unfinished:()=>!!pen||poly.length>0||!!letter?.busy()};
})();