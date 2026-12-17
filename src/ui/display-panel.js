// This inspector edits the existing layer settings. Its reversible snapshot contains
// display properties only, never ownership rasters, terrain fields or route geometry.
const displayPanel=(()=>{
  const enabled=["terrain","shade","road","rail","sea","refs","names"];
  const read=o=>Object.fromEntries([...enabled,"rainShade","elevShade"].map(k=>[k,enabled.includes(k)?o?.[k]!==false:o?.[k]===true]));
  const ids=["streams","gridOn","gridLabels","barOn","isoVisible","isoLabels","flowOcean","flowWind",
    "topoLines","topoLabels","topoMode","topoStyle","topoShade","isoBase","ecoShade","popBorders","pngScale","pngLong"];
  const routeKeys=["visible","stations","roadEnds","hierarchy","separate"];
  const get=id=>$(id).type==="checkbox"?$(id).checked:$(id).value;
  const set=(id,v)=>$(id)[$(id).type==="checkbox"?"checked":"value"]=v;
  const layerState=a=>a.map(({id,on,opacity})=>({id,on,opacity}));
  const button=$("displayOpen"),baseList=$("dpBase");
  let previous="setup",entry=null,source=null;
  function snapshot(){
    const r=routes.settings(),p=studio.places;
    return structuredClone({tab,control:Object.fromEntries(ids.map(id=>[id,get(id)])),
      display:studio.display,style:districts.displayStyle(),flat:ecologyFlat,
      routes:Object.fromEntries(routeKeys.map(k=>[k,r[k]])),layers:layerState(studio.layers),
      places:{visible:p.visible,smart:p.smart,stack:layerState(p.stack)}});
  }
  function restore(){
    if(!entry||source!==studio)return;
    const s=structuredClone(entry);
    for(const [id,v] of Object.entries(s.control))set(id,v);
    function reset(layers,stored){
      for(const l of layers){
        const old=stored.find(o=>o.id===l.id);
        if(old&&!l.locked){l.on=old.on;l.opacity=old.opacity;}
      }
    }
    reset(studio.layers,s.layers);reset(studio.places.stack,s.places.stack);
    studio.display=s.display;
    studio.places.visible=s.places.visible;studio.places.smart=s.places.smart;
    routes.setDisplay(s.routes);ecologyFlat=s.flat;ecoOutputs();ecoPanelState();
    if(population.settings().borders!==get("popBorders"))$("popBorders").onchange();
    pngExport.preview();districts.applyStyle(s.style);
    redraw(s.tab);
  }
  function transition(prev,next){
    if(next==="display"&&prev!=="display"){previous=prev;entry=source=null;}
    if(next!=="display")entry=source=null;
    button.setAttribute("aria-pressed",String(next==="display"));
  }
  function toggle(){
    if(!model||worker)return;
    if($("propertyPanel").inert){$("drawerToggle").click();if(pane==="display")return;}
    if(pane==="display")return $("drawerToggle").click();
    if(routes.pending()||districts.unfinished()||branch.length||drawing||stroke||districts.lettering())
      return hint("请先完成或取消当前编辑，再调整显示。");
    switchPane("display");
  }
  function enter(){
    picking=false;
    if(source!==studio){
      source=studio;entry=snapshot();
      // Hide live editing hints, including the temporary route and town filters.
      show(tab);
    }
    render();
  }
  // Do not retrace every coastline or rebuild a population raster for a
  // visibility switch. Native district setters already repaint their layers.
  function applyFlag(id,root){
    const panel=root.parentElement.dataset.category;
    if(panel==="routes"||panel==="places"){
      if(panel==="places"){
        placeSheet.applyStack();set("pnVisible",studio.places.visible);set("pnSmart",studio.places.smart);
      }
      if(tab==="political")districts.reflowCaptions();
      routes.refresh();placeSheet.refresh();
    }else if(panel==="areas"||id==="auto"||id==="popBorders"){
      // The originating panel has already refreshed its preview.
    }else if(id==="shading"){
      districts.applyStyle(districts.displayStyle());
    }else if(["gridOn","gridLabels","isoVisible","isoLabels"].includes(id)){
      placeSheet.applyStack();mapGuides.refresh();placeSheet.refresh();
    }else if(["flowOcean","flowWind"].includes(id)){
      placeSheet.applyStack();circulation.sync();
    }else if(id==="streams"){
      drawLines();layersPanel();placeSheet.refresh();
    }else return redraw();
    queueSave();render();
  }
  function redraw(next=tab){
    placeSheet.applyStack();
    set("pnVisible",studio.places.visible);set("pnSmart",studio.places.smart);
    updateTopoPanel();layersPanel();scaleIndicator();
    show(next);queueSave();render();
  }
  function base(next){
    if(!model||worker)return;
    if(next==="climate"&&!model.link)return;
    redraw(next);
  }
  function resolution(){
    if(pane!=="display"||!entry)return;
    const size=pngExport.plan("view");
    $("dpScale").value=get("pngScale");
    $("dpEdge").hidden=get("pngScale")!=="custom";
    if(document.activeElement!==$("dpLong"))$("dpLong").value=get("pngLong");
    $("dpSize").textContent=size?size.width+" × "+size.height+" px"+(size.limited?" · 已限制到该图幅支持的最大尺寸":""):"长边请输入 64 至 16,384 的整数";
    $("dpSize").classList.toggle("limit",!size||size.limited);
    $("dpPNG").disabled=!size;
    $("dpRestore").disabled=JSON.stringify(snapshot())===JSON.stringify(entry);
  }
  function render(){
    if(pane!=="display"||!model)return;
    const parent=$("dpLayers"),head=$("dpRender"),active=document.activeElement?.id,scroll=$("panelScroll").scrollTop;
    const display=studio.display,ps=studio.places,rt=routes.settings(),style=districts.displayStyle(),pol=tab==="political";
    const raw=["mask","source"].includes(tab);
    const vector=tab==="topo"&&get("topoMode")==="vector";
    parent.replaceChildren();head.replaceChildren();baseList.replaceChildren();
    for(const t of $("tabs").querySelectorAll("[data-tab]"))baseList.add(new Option(t.textContent,t.dataset.tab));
    if(model.link)baseList.add(new Option("气候对比","climate"));
    baseList.value=tab;
    function create(tag,root,label){
      const e=document.createElement(tag);if(label)e.textContent=label;
      root.append(e);return e;
    }
    function section(title,key=""){
      const body=create("section",parent);body.dataset.category=key;create("h2",body,title);
      const grid=create("div",body);grid.className="dpGrid";return grid;
    }
    function note(box,label){create("p",box,label);}
    function select(root,id,label,options,value,change){
      const row=create("div",root);row.className="row";
      const el=create("label",row,label),field=create("select",row);
      el.htmlFor=field.id="dp-"+id;
      for(const [k,name] of options)field.add(new Option(name,k));
      field.value=value;field.onchange=()=>{change(field.value);redraw();};
    }
    function choice(id,label){
      select(head,id,label,[...$(id).options].map(o=>[o.value,o.textContent]),get(id),v=>set(id,v));
    }
    function check(root,id,title,on,change,off=false){
      const line=create("label",root),box=create("input",line);
      box.id="dp-"+id;box.type="checkbox";box.checked=!!on;box.disabled=!!off;
      line.append(title);
      if(off)line.className="dpMuted";
      box.onchange=()=>{change(box.checked);applyFlag(id,root);};
    }
    function flag(root,id,title,off=false){check(root,id,title,display[id],v=>display[id]=v,off);}
    function control(root,id,title,off=false){check(root,id,title,get(id),v=>set(id,v),off);}
    function stack(root,id,title,l,off=false,enabled=true,extra){
      check(root,id,title,l.on&&l.opacity>0&&enabled,v=>{
        if(v){l.on=true;if(!l.opacity)l.opacity=100;}
        if(extra)extra(v);else l.on=v;
      },off||l.locked);
    }
    function district(root,key,name,off=false){
      check(root,key,name,style.layers[key],v=>districts.layerChange(key,v),off);
    }
    function route(root,key,name,off=false){
      check(root,"route-"+key,name,rt[key],v=>routes.setDisplay({[key]:v}),off);
    }
    const top=create("div",head);top.className="dpGrid";
    if(tab==="relief"||tab==="temp"&&get("isoBase")==="relief"){
      flag(top,"terrain","地形设色");flag(top,"shade","地形晕渲",!display.terrain);
      if(!display.terrain)note(top,"只保留海陆底色，叠加图层仍可单独调整。");
    }
    if(tab==="rain"||tab==="elev")flag(top,tab+"Shade","地形晕渲");
    if(pol){
      select(head,"skin","图式",Object.entries(districtData.styles).map(([k,v])=>[k,v[0]]),style.skin,
        v=>$("daSkins").querySelector('[data-skin="'+v+'"]').click());
      check(top,"shading","地形晕渲",style.shading??style.skin==="relief",v=>{style.shading=v;});
      district(top,"auto","随缩放分级",districts.focused());
    }
    if(tab==="topo"){
      choice("topoMode","渲染");choice("topoStyle","配色");
      if(!vector)check(top,"topoShade","地形晕渲",+get("topoShade")>0&&get("topoStyle")!=="paper",
        v=>set("topoShade",v?(+entry.control.topoShade||24):0),get("topoStyle")==="paper");
    }
    if(tab==="temp")choice("isoBase","设色");
    if(tab==="biome"){
      check(top,"ecoSoft","自然过渡",!ecologyFlat,v=>{ecologyFlat=!v;ecoPanelState();});
      check(top,"ecoShade","地形晕渲",!ecologyFlat&&+get("ecoShade")>0,v=>{set("ecoShade",v?(+entry.control.ecoShade||38):0);ecoOutputs();},ecologyFlat);
    }
    if(tab==="population")check(top,"popBorders","政区界线",get("popBorders"),v=>{set("popBorders",v);$("popBorders").onchange();},!districts.has());
    if(raw)note(top,"原图与海陆视图隐藏地名、政区和交通。");
    const surface=section("地理图层");
    if(tab!=="mask"){
      if(vector)stack(surface,"streams","河流",studio.layers.find(l=>l.id==="rivers"),false,get("streams"),v=>set("streams",v));
      else control(surface,"streams","河流");
    }
    control(surface,"barOn","比例尺");
    if(!raw){
      const grid=placeSheet.layer("gridOverlay");
      stack(surface,"gridOn","经纬网",grid,false,get("gridOn"),v=>set("gridOn",v));
      control(surface,"gridLabels","度数标注",!get("gridOn")||!placeSheet.allowed("gridOverlay")||grid.locked);
      if(["topo","biome","rain","relief","elev","climate","temp"].includes(tab)){
        for(const [id,name] of [["flowOcean","洋流"],["flowWind","风向"]])
          stack(surface,id,name,placeSheet.layer("flowOverlay"),false,get(id),v=>set(id,v));
      }
      if(tab==="temp"){
        const iso=placeSheet.layer("isothermOverlay");
        stack(surface,"isoVisible","等温线",iso,false,get("isoVisible"),v=>set("isoVisible",v));
        control(surface,"isoLabels","温度注记",!get("isoVisible")||!placeSheet.allowed("isothermOverlay")||iso.locked);
      }
      if(tab==="topo"){
        const on=k=>studio.layers.find(l=>l.id===k);
        if(vector){
          stack(surface,"bands","地形色带",on("hypsometry"));
          stack(surface,"coast","海岸线",on("coastline"));
          stack(surface,"topoLines","等高线",on("contour-lines"),false,get("topoLines"),v=>set("topoLines",v));
          stack(surface,"topoLabels","高程注记",on("elevation-labels"),!get("topoLines"),get("topoLabels"),v=>set("topoLabels",v));
        }else{
          control(surface,"topoLines","等高线");control(surface,"topoLabels","高程注记",!get("topoLines"));
        }
      }
      if(pol){
        const g=section("政区图层","areas");
        for(const [key,name] of [["subs","省级图层"],["labels","政区注记"],["bilingual","副名"]])
          check(g,key,name,style[key],v=>{const id="da"+key[0].toUpperCase()+key.slice(1);set(id,v);$(id).oninput();},key==="bilingual"&&!style.labels);
        create("span",g);
        for(const [key,a,b] of [["Fill","国家填色","省州填色"],["Line","国界","省界"],["Text","国家名称","省州名称"]]){
          district(g,"country"+key,a,key==="Text"&&!style.labels);
          district(g,"province"+key,b,!style.subs||key==="Text"&&!style.labels);
        }
        if(style.layers.auto)note(g,"缩放分级会按比例隐藏部分省州、城市和交通。");
        if(districts.focused())note(g,"聚焦国家时，政区样式只在本次聚焦中生效。");
      }
      const r=section("交通网络","routes");
      route(r,"visible","显示线路");
      for(const [k,name,layer] of [["road","公路","roads"],["rail","铁路","rails"],["sea","航线","ships"]]){
        if(pol)district(r,layer,name,!rt.visible);else flag(r,k,name,!rt.visible);
      }
      const has=k=>rt.visible&&(pol?style.layers[k==="rail"?"rails":"roads"]:display[k]);
      flag(r,"refs","线路号牌",!rt.visible);flag(r,"names","线路名称",!rt.visible);
      route(r,"stations","铁路车站",!has("rail"));route(r,"roadEnds","公路端点",!has("road"));
      route(r,"separate","公铁错开",!has("rail")||!has("road"));route(r,"hierarchy","缩放分级",!rt.visible);
      note(r,pol?"公路、铁路和航线沿用政区图的筛选。":"公路、铁路和航线的开关在非政区底图间共用。");
      const p=section("地名与符号","places");
      check(p,"places","显示地名",ps.visible,v=>ps.visible=v);
      check(p,"smart","自动避让",ps.smart,v=>ps.smart=v,!ps.visible);
      for(const l of ps.stack)if(!l.id.endsWith("Overlay"))
        stack(p,l.id,placeArt.groups[l.id],l,!ps.visible);
      if(pol){
        for(const [id,name] of [["capitals","首都"],["cities","城市"]])
          district(p,id,name,!ps.visible||!placeSheet.allowed("settlement"));
      }
      if(ps.stack.some(l=>l.locked)||vector&&studio.layers.some(l=>l.locked))note(p,"已锁定的图层请在图层列表中解锁。");
    }
    note(parent,"当前视图 PNG 输出完整图幅。文字和线条按输出比例重排，专用图层文件按各自规则导出。");
    resolution();
    if(active&&active.startsWith("dp-"))$(active)?.focus({preventScroll:true});
    $("panelScroll").scrollTop=scroll;
  }
  for(const o of $("pngScale").options)$("dpScale").add(new Option(o.textContent,o.value));
  $("dpScale").onchange=()=>{set("pngScale",get("dpScale"));pngExport.preview();resolution();};
  $("dpLong").oninput=()=>{set("pngLong",get("dpLong"));pngExport.preview();resolution();};
  $("pngScale").addEventListener("change",resolution);
  $("pngLong").addEventListener("input",resolution);
  button.onclick=toggle;$("dpClose").onclick=()=>switchPane(previous);
  baseList.onchange=()=>base(baseList.value);
  $("dpPNG").onclick=()=>exportMenu.save("view");
  $("dpExport").onclick=()=>{exportMenu.open();$("exportQuery").focus();};
  $("dpRestore").onclick=restore;
  // The floating toolbar and this pane share their controls.
  for(const id of ["streams","gridOn","flowOcean","flowWind"])$(id).addEventListener("change",render);
  $("gridToggle").addEventListener("click",()=>queueMicrotask(render));
  return {read,transition,enter,base};
})();
