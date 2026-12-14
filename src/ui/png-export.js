const pngExport=(()=>{
  const mode=$("pngScale"),longEdge=$("pngLong"),dialog=$("pngProgress");
  const maxSide=16384,maxArea=128*1024*1024;
  let task=null;
  function settings(){
    return {scale:mode.value,long:longEdge.validity.valid?longEdge.valueAsNumber:8192};
  }
  function load(data){
    mode.value=[...mode.options].some(o=>o.value===data?.scale)?data.scale:"1";
    longEdge.value=Number.isInteger(data?.long)&&data.long>=64&&data.long<=maxSide?data.long:8192;
    preview();
  }
  function plan(type,override){
    const defaultHD=type==="atlasHD"&&mode.value==="1";
    const choice=override??(defaultHD?$("topoRatio").value:mode.value);
    const legend=type==="atlasHD"&&$("topoKeyExport").checked;
    let W=w,H=h,bottom=0;
    if(legend)bottom=Math.round(w*122/1200);
    if(type==="plate"){
      W=Math.max(960,w);H=Math.round(h*W/w);bottom=Math.round(122*W/1200);
    }
    if(type==="comparison")({W,H}=climateUI.plateSize());
    const full=H+bottom,long=Math.max(W,full);
    if(choice==="custom"&&!longEdge.validity.valid)return null;
    const requested=choice==="custom"?longEdge.valueAsNumber:long*Number(choice);
    let target=Math.min(requested,maxSide,Math.floor(Math.sqrt(maxArea/(W*full))*long));
    const pixels=n=>Math.max(1,Math.round(target*n/long));
    // Rounding the short side up may exceed the area cap.
    while(pixels(W)*pixels(full)>maxArea)target--;
    const width=pixels(W),height=pixels(full);
    const mapHeight=bottom?Math.max(1,Math.round(height*H/full)):height;
    return {type,W,H,bottom,width,height,mapHeight,legend,limited:target<requested,
      hd:choice==="custom"||Number(choice)!==1};
  }
  const titles={view:"当前视图",atlasHD:"矢量渲染",plate:"含图例",isoPng:"等高线",water:"河流",mask:"海陆图",height:"高度图"};
  function preview(type="view"){
    if(!Object.hasOwn(titles,type))type="view";
    $("pngCustom").hidden=mode.value!=="custom";
    $("pngAtlasScale").textContent=mode.value==="1"?$("topoRatio").value+"×":"";
    if(!w||!h)return;
    const p=plan(type);
    $("pngOptions").classList.toggle("warn",!p||p.limited);
    if(!p){
      $("pngSize").textContent="长边请输入 64 至 16,384 的整数";
      $("pngPrint").textContent="按原图比例计算短边";
      return;
    }
    $("pngSize").textContent=titles[type]+"　"+p.width+" × "+p.height+" px";
    const cm=n=>(n*2.54/300).toFixed(1);
    $("pngPrint").textContent=p.limited?"已限制到该图幅支持的最大尺寸":
      p.hd?"300 ppi　"+cm(p.width)+" × "+cm(p.height)+" cm":"可选 2×、4×、8× 或指定长边";
  }
  mode.onchange=()=>preview();longEdge.oninput=()=>preview();
  for(const ev of ["pointerover","focusin"])$("menu").addEventListener(ev,e=>preview(e.target.closest("[data-file]")?.dataset.file));
  $("menu").addEventListener("pointerleave",()=>preview());
  function sizeLabel(p){return p.width+" × "+p.height+" px";}
  function abort(){task?.abort();}
  $("pngStop").onclick=abort;
  dialog.oncancel=e=>{e.preventDefault();abort();};
  const pause=()=>new Promise(resolve=>setTimeout(resolve,0));
  async function run(type,override){
    if(task||!model||worker)return hint("请等待当前任务结束。");
    const p=plan(type,override);
    if(!p){
      $("menu").hidden=false;preview(type);longEdge.focus();
      return;
    }
    const token=readID,job=task=new AbortController(),signal=job.signal;
    const update=(msg,value)=>{
      $("pngPhase").textContent=msg;
      $("pngMeter").value=value;
      $("pngCount").textContent=sizeLabel(p)+"　"+value+"%";
    };
    try{
      if(p.hd){
        update("准备地图图层",0);dialog.showModal();
        await pause();signal.throwIfAborted();
      }
      const {draw,name}=await prepare(p);
      signal.throwIfAborted();
      let file;
      if(p.hd){
        if(!window.CompressionStream)throw Error("deflate");
        file=await pngCodec.encode(p.width,p.height,draw,signal,rows=>{
          if(readID!==token)job.abort();
          update(rows===p.height?"完成 PNG 编码":"绘制与压缩",Math.floor(rows*99/p.height));
        });
      }else{
        const sheet=document.createElement("canvas");
        sheet.width=p.width;sheet.height=p.height;
        draw(ctx(sheet),0,p.height);
        file=await new Promise(resolve=>sheet.toBlob(resolve,"image/png"));
        sheet.width=sheet.height=0;
      }
      signal.throwIfAborted();
      if(token!==readID)return;
      if(!file)throw Error("PNG");
      download(file,name+(p.hd?"-"+p.width+"px":"")+".png");
      if(p.hd)hint("已导出 "+sizeLabel(p)+(p.limited?"，已按图幅上限调整。":"。"),3200);
    }catch(error){
      const reasons={"vector-density":"图层过密，请增加等高距或开启平滑。",
        "empty":"没有可导出的等高线，请减小等高距或关闭仅计曲线。",
        "flow":"请等待环流计算完成。","deflate":"高清 PNG 需要支持流式压缩的浏览器，请使用新版 Chrome 或 Edge。"};
      if(signal.aborted)hint("已取消导出。",1800);
      else if(reasons[error.message])hint(reasons[error.message]);
      else{console.warn(error);hint("PNG 导出失败，请降低倍率或减小长边。");}
    }finally{
      if(dialog.open)dialog.close();
      task=null;
    }
  }
  async function prepare(p){
    const {type,width,height,mapHeight,hd}=p;
    if(type==="comparison"){
      const plate=climateUI.plateRenderer(hd);
      return {name:plate.name,draw(g,offset,rows){
        g.scale(width/p.W,height/p.H);g.imageSmoothingQuality="high";
        plate.draw(g,offset,rows);
      }};
    }
    const view=type==="view",plate=type==="plate",iso=type==="isoPng",river=type==="water";
    const data=type==="height"||type==="mask";
    const vector=type==="atlasHD"||(view&&tab==="topo"&&!svgBox.hidden);
    const flow=view&&circulation.visible();
    const flowCode=flow?circulation.pngLayer():"";
    if(flow&&!flowCode)throw Error("flow");
    const guides=view?mapGuides.capture():null;
    const key=view?tab:type;
    const name=flow?"flow-map":({atlasHD:"atlas",plate:"topography",isoPng:"contours",eco:"ecology"})[key]||key;
    const topo=plate||iso||(!vector&&key==="topo");
    const d=topo?topoData():null;
    if(iso&&!d.paths.some(l=>!d.cfg.topoOnly||l.iso%d.major===0))throw Error("empty");
    const includeRivers=!vector&&(river||(view?!lines.hidden:(plate||type==="eco")&&$("streams").checked));
    const rivers=includeRivers?(hd?pngRivers(riverColor()):g=>g.drawImage(lines,0,0)):null;
    const bar=!vector&&(view||plate||type==="eco");
    let baseDraw=null,under="",contours="";
    if(vector)under=atlasSVG(fittedData(),p.legend);
    else if(iso||topo&&d.cfg.topoLines)contours=contourSVG(d);
    if(!vector&&!iso&&!river){
      let source=canvas;
      if(topo||!view){
        source=document.createElement("canvas");source.width=w;source.height=h;
        if(topo)renderTopo(ctx(source),d,false);
        else paint(source,type==="eco"?"biome":type);
      }
      if(hd&&width>w&&!data&&key!=="source"&&key!=="mask")
        baseDraw=pngSurface(source,width,mapHeight,model.mask);
      else baseDraw=g=>{
        g.imageSmoothingEnabled=!data&&key!=="mask";
        g.imageSmoothingQuality="high";
        g.drawImage(source,0,0,width,mapHeight);
      };
    }
    // Every path is rasterized at the requested resolution. Never snapshot
    // the CSS-zoomed stage. Both map and overlays use one shared transform.
    const [sheet,ink,arrows,grid]=await Promise.all([under,contours,flowCode,guides?.svg]
      .map(svg=>svg?pngVector(svg,width,height):null));
    function draw(g,offset,rows){
      if(sheet)g.drawImage(sheet,0,0,width,height);
      if(baseDraw)baseDraw(g,offset,rows);
      if(!sheet){
        g.save();
        g.scale(width/w,mapHeight/h);
        if(ink)g.drawImage(ink,0,0,w,h);
        if(rivers)rivers(g);
        if(bar)printScale(g,w,h);
        g.restore();
      }
      if(arrows||grid){
        g.save();g.scale(width/w,mapHeight/h);g.clip(guides.clip,"evenodd");
        if(arrows)g.drawImage(arrows,0,0,w,h);
        if(grid)g.drawImage(grid,0,0,w,h);
        g.restore();
      }
      if(plate&&offset+rows>mapHeight){
        g.save();g.translate(0,mapHeight);g.scale(width/1200,(height-mapHeight)/122);
        drawPlateLegend(g,d);g.restore();
      }
    }
    return {draw,name};
  }
  return {run,plan,settings,load,preview};
})();
