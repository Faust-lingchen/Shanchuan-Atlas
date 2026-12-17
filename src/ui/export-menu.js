// One catalogue for the workbench. Renderers still own their file contents.
// Entries are [key, title, format, action, help, optional availability check].
const exportMenu=(()=>{
  const host=$("menu"),toggle=$("save"),query=$("exportQuery"),format=$("exportFormat");
  const groups=[],items=new Map();
  const aliases={view:"整图 全图 合成 当前图",project:"下载工程 备份 存档",saveLayer:"导出本层 掩膜",
    flowPng:"洋流 风向",flowSvg:"洋流 风向",rsCSV:"公路 铁路 坡度 里程",rqSVG:"交通 公路 铁路 寻路 里程",rqCSV:"交通 公路 铁路 寻路 里程",comparison:"降水 气温 生态",
    rtSVG:"公路 铁路 航线 桥梁 隧道 号牌 编号",atlasHD:"分层设色",float:"海拔 DEM 高度图"};
  const png=type=>()=>pngExport.run(type);
  const svg=(body,name)=>download(new Blob([body],{type:"image/svg+xml;charset=utf-8"}),name+".svg");
  const network=()=>routes.settings();
  const roads=()=>network().items.filter(o=>o.kind!=="sea"&&o.points.length>=2);
  const noDistrict=()=>!districts.has()?"请先绘制政区":"";
  const dense=()=>districts.dense()?"请简化政区边界":"";
  const noNames=()=>!studio?.places?.items.length?"请先添加地名":"";
  const noFlow=()=>circulation.pngLayer()?"":circulation.visible()?"等待环流计算完成":"请先开启环流";
  const noProfile=()=>profile.length<2?"请在测绘中标出两点":"";
  const noBasin=()=>!basin?"请在测绘中计算流域":"";
  const noLines=()=>!network().visible||!network().items.some(t=>t.on)?"请先显示一条线路":"";
  const route=()=>roads().find(o=>o.id===+$("exportRoute").value);
  const layer=()=>$("exportLayer").value;
  function group(label,entries){
    const section=document.createElement("div");
    if(label){
      section.className="exportGroup";
      const title=document.createElement("h3");title.textContent=label;
      section.append(title);$("exportGroups").append(section);
    }else $("exportQuick").append(section);
    const rows=[];
    for(const [key,name,fmt,run,tip,check] of entries){
      const row=document.createElement("div"),b=document.createElement("button");
      row.className="exportRow";b.dataset.file=key;b.type="button";
      const title=document.createElement("span");title.textContent=name;
      if(key==="atlasHD"){
        const scale=document.createElement("small");scale.id="pngAtlasScale";title.append(scale);
      }
      const badge=document.createElement("span");
      badge.className="badge "+(key==="float"?"F32":fmt);badge.textContent=fmt;
      const why=document.createElement("small");why.className="exportReason";why.hidden=true;
      b.append(title,badge);row.append(b,why);
      if(key==="rsCSV"||key==="saveLayer"){
        const pick=document.createElement("select");
        pick.id=key==="rsCSV"?"exportRoute":"exportLayer";
        pick.setAttribute("aria-label",key==="rsCSV"?"选择导出线路":"选择导出约束层");
        row.append(pick);
      }
      section.append(row);rows.push(row);
      const item={key,row,b,why,fmt,tip,check,run,match:[label,name,fmt,aliases[key]].join(" ").toLowerCase()};
      b.onclick=()=>save(key);
      for(const event of ["pointerenter","focusin"])row.addEventListener(event,()=>describe(item));
      items.set(key,item);
    }
    groups.push({section,rows});
  }
  group("",[
    ["view","当前视图","PNG",png("view"),"导出完整图幅，包含当前可见的地名、交通线路和叠加图层。"],
    ["project","保存工程","JSON",exportProject,"保存底图、参数、图层与可编辑数据，供下次打开。",()=>
      districts.unfinished()?"请先完成政区草图":branch.length?"请先完成河道":""]
  ]);
  group("地形与水系",[
    ["atlasHD","高清矢量渲染","PNG",png("atlasHD"),"按矢量色带绘制分层设色图，默认倍率和图例可在上方设置。"],
    ["atlasSVG","分层设色全图","SVG",()=>exportVector("atlasSVG"),"矢量色带、等高线和可见标注，可分层编辑。"],
    ["plate","晕渲地形图","PNG",png("plate"),"地形晕渲和分层设色，始终附带图例。"],
    ["isoPng","透明等高线","PNG",png("isoPng"),"透明背景的等高线与高程注记。"],
    ["iso","矢量等高线","SVG",()=>topoSave("iso"),"保留计曲线筛选与注记设置。"],
    ["water","透明河流图层","PNG",png("water"),"单独导出透明背景的河流。"],
    ["vector","矢量河网","SVG",()=>svg(riverSVG(),"rivers"),"导出河流及分支的矢量路径。"]
  ]);
  group("政区与交通",[
    ["daSVG","政区图","SVG",()=>districts.exportSVG(),"政区填色、界线、政区名和可见交通线路。",()=>noDistrict()||dense()],
    ["daCountry","聚焦国家","SVG",districts.exportCountry,"单国透明底图，按国土裁切河流、交通与政区，保留境内地名。",()=>!districts.focused()?"请先聚焦一个国家":dense()],
    ["daMask","纯色分区","PNG",districts.exportMask,"按原尺寸、按国家合并省州，不含边界线和标注。",noDistrict],
    ["popCitiesCsv","城市人口表","CSV",population.cityCsv,"列出首都、城市和其他城镇的人口与所属政区。"],
    ["popCsv","人口统计表","CSV",population.csv,"分列省州、国家直辖地和未分配陆地。各行人口可直接相加。"],
    ["daCsv","政区统计表","CSV",districts.csv,"国家及省州的面积、海拔、相邻政区等统计。",noDistrict],
    ["rtSheet","政区交通图","SVG",()=>districts.exportSVG(true),"合成政区、可见河流、地名和交通线路，省略晕渲。",()=>dense()||(!districts.has()&&noLines()?"请先绘制政区或线路":"")],
    ["rtSVG","交通线路","SVG",()=>svg(routes.svg(),"transport"),"含可见线路、图式、桥隧、线路名称与已开启的号牌。",noLines],
    ["rqSVG","寻路路线","SVG",()=>svg(routes.tripSVG(),"itinerary"),"透明底图，保留查询到的曲线路段、方向和起终点。",()=>routes.hasTrip()?"":"请先在交通中完成路网寻路"],
    ["rqCSV","寻路行程","CSV",()=>routes.tripCSV(),"按行进顺序列出分段与累计里程、坐标、线路和两端偏移。",()=>routes.hasTrip()?"":"请先在交通中完成路网寻路"],
    ["rsCSV","沿线地形","CSV",()=>routeReview.exportCSV(route()),"选择下方的公路或铁路，导出里程、海拔、水域和地表坡度。",()=>route()?"":"请先绘制公路或铁路"]
  ]);
  group("气候与生态",[
    ["eco","生态分布图","PNG",png("eco"),"按生态显示方式、河流和比例尺设置绘制。"],
    ["ecoSVG","生态分布图","SVG",exportEcoSVG,"可在图例与倍率中设置生态图例。",()=>ecoExportJob?"生态图导出中":""],
    ["isoMapPng","等温线图","PNG",png("temp"),"使用等温线面板的底图、间距和显示设置。"],
    ["isothermSvg","透明等温线","SVG",()=>mapGuides.exportSVG(false),"单独导出陆地等温线与温度注记。"],
    ["flowPng","环流合成图","PNG",circulation.exportPNG,"当前视图叠加洋流和风向，动画转为静态箭头。",()=>noFlow()||(!placeSheet.allowed("flowOverlay")?"请在图层中显示环流":"")],
    ["flowSvg","透明环流","SVG",()=>svg(circulation.pngLayer(),"circulation"),"洋流与风向的矢量箭头，不含底图。",noFlow],
    ["comparison","气候联动对比","PNG",png("comparison"),"对照联动前后与变化，内容跟随气候面板选择。",()=>model.link?"":"请先在气候中开启联动"]
  ]);
  group("地名与测绘",[
    ["pnSvg","透明地名图层","SVG",placeSheet.svg,"只导出当前缩放层级可见的地名。",()=>placeSheet.boxes().length?"":"请先显示地名"],
    ["pnCsv","地名表","CSV",()=>placeFiles.send(studio.places.items,false),"导出全部地名，可用表格软件编辑。",noNames],
    ["pnJson","地名表","JSON",()=>placeFiles.send(studio.places.items,true),"保留地名属性、样式及坐标，供追加导入。",noNames],
    ["gridSvg","经纬网","SVG",()=>mapGuides.exportSVG(true),"按当前经纬范围和间隔输出经纬网。"],
    ["chartExport","测绘剖面","SVG",()=>svg(profileChart(samples()),"profile"),"导出测绘折线的海拔剖面图。",noProfile],
    ["profileCSV","剖面采样","CSV",exportProfileCSV,"测绘剖面的距离、像素坐标和海拔。",noProfile]
  ]);
  group("原始数据与约束",[
    ["height","灰度高度图","PNG",png("height"),"再次导入灰度高度图时将阈值设为 0。"],
    ["mask","黑白海陆图","PNG",png("mask"),"高对比度黑海白陆掩膜。"],
    ["float","浮点高程包 · F32","JSON",floatPackage,"以 JSON 封装浮点高程网格和地理参数，保留精度。"],
    ["saveLayer","手绘约束层","PNG",()=>exportLayer(layer()),"从下方选择已绘制的约束层，按原始网格导出。",()=>layer()?"":"请先绘制约束"]
  ]);
  group("流域",[
    ["catchPNG","流域分区","PNG",png("basin"),"保留当前面积阈值、分水岭和流域选区。",noBasin],
    ["catchCSV","流域统计表","CSV",exportBasinCSV,"导出出口编号、像素数量与面积。",noBasin]
  ]);
  function reason(item){
    if(!w)return "请先载入底图";
    if(worker||drawing||stroke)return "请等待当前操作完成";
    if(districts.lettering()&&["project","view","daSVG","daCountry","rtSheet"].includes(item.key))return "请先结束文字调整";
    if(routes.pending()&&["project","view","daSVG","daCountry","rtSVG","rtSheet","rsCSV","flowPng"].includes(item.key))
      return "请先应用或取消线路修改";
    if(item.key!=="project"&&item.key!=="saveLayer"){
      if(!model)return "请先生成地图";
      if(dirtyMap)return "请先应用修改";
    }
    return item.check?.()||"";
  }
  function describe(item){
    $("exportTip").textContent=item.why.textContent||item.tip;
  }
  function refresh(){
    if(host.hidden)return;
    for(const item of items.values()){
      const message=reason(item);
      item.why.hidden=!message;item.why.textContent=message;
      item.b.title=message||item.tip;item.b.disabled=!!message;
      const select=item.row.querySelector("select");
      if(select)select.hidden=!!message;
    }
  }
  function filter(){
    const terms=query.value.toLowerCase().trim().split(/\s+/);
    let count=0,settings=false,sizes=false;
    for(const {key,fmt,match,row} of items.values()){
      row.hidden=!!(format.value&&fmt!==format.value)||!terms.every(s=>match.includes(s));
      if(row.hidden)continue;
      count++;
      sizes||=fmt==="PNG"&&key!=="daMask"&&key!=="saveLayer";
      settings||=["atlasSVG","atlasHD","ecoSVG"].includes(key);
    }
    for(const {section,rows} of groups)section.hidden=rows.every(row=>row.hidden);
    $("exportQuick").hidden=groups[0].section.hidden;
    $("pngOptions").hidden=!sizes&&!settings;
    $("exportScale").hidden=$("exportSizes").hidden=!sizes;
    $("exportExtra").hidden=!settings;
    $("exportEmpty").hidden=count>0;
    $("exportScroll").scrollTop=0;
    $("exportTip").textContent=query.value||format.value?"匹配 "+count+" 个导出项":"选择导出项，或按名称和文件格式查找。";
    pngExport.preview();
  }
  function populate(id,options,preferred){
    const select=$(id);
    select.replaceChildren(...options.map(([key,name])=>new Option(name,key)));
    if(options.some(row=>row[0]===preferred))select.value=preferred;
  }
  function open(){
    if(!host.hidden||toggle.disabled)return;
    query.value=format.value="";
    const layers=Object.keys(fields).filter(k=>kinds[k]&&fields[k]?.some(Boolean));
    populate("exportLayer",layers.map(k=>[k,kinds[k][0]]),selected);
    populate("exportRoute",roads().map(o=>[o.id,o.name]),routes.selectedId());
    host.hidden=false;toggle.setAttribute("aria-expanded","true");
    refresh();filter();
  }
  function close(){
    host.hidden=true;toggle.setAttribute("aria-expanded","false");
  }
  function save(key){
    const item=items.get(key);
    if(!item)return;
    const blocked=reason(item);
    if(blocked){refresh();return hint(blocked+"。");}
    if(item.fmt==="PNG"&&!["daMask","saveLayer"].includes(key)&&!pngExport.plan(key)){
      open();pngExport.preview(key);$("pngLong").focus();return;
    }
    close();
    try{return item.run();}
    catch(e){
      if(e.message==="density")return hint("政区边界过密，请清理杂色或简化边界。");
      console.error(e);hint("无法导出「"+item.b.firstChild.textContent+"」，请检查图层。");
    }
  }
  toggle.onclick=()=>host.hidden?open():close();
  query.oninput=filter;format.onchange=filter;
  $("topoRatio").addEventListener("change",()=>pngExport.preview("atlasHD"));
  $("topoKeyExport").addEventListener("change",()=>pngExport.preview("atlasHD"));
  for(const event of ["pointerdown","focusin"])document.addEventListener(event,e=>{
    if(!host.hidden&&!e.target.closest("#downloads"))close();
  },true);
  $("downloads").addEventListener("keydown",e=>{
    if(e.isComposing)return;
    if(e.key==="Escape"&&!host.hidden){
      e.preventDefault();e.stopPropagation();close();toggle.focus({preventScroll:true});return;
    }
    if(e.target.matches("input:not([type=search]),select"))return;
    const down=e.key==="ArrowDown";
    if(!down&&e.key!=="ArrowUp")return;
    e.preventDefault();open();
    const choices=[...host.querySelectorAll("[data-file]:enabled")].filter(b=>!b.parentElement.hidden);
    const i=choices.indexOf(document.activeElement);
    choices[i<0?(down?0:choices.length-1):(i+(down?1:-1)+choices.length)%choices.length]?.focus();
  });
  return {open,close,refresh,save};
})();

