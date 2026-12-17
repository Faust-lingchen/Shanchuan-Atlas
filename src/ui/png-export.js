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
  const titles={view:"当前视图",atlasHD:"矢量渲染",plate:"含图例",isoPng:"等高线",water:"河流",mask:"海陆图",height:"高度图",daMask:"纯色分区",saveLayer:"手绘约束",eco:"生态分布图",comparison:"气候对比图",temp:"等温线图",basin:"流域分区"};
  function preview(type="view"){
    if(type==="isoMapPng")type="temp";
    if(type==="catchPNG")type="basin";
    if(!Object.hasOwn(titles,type))type="view";
    $("pngCustom").hidden=mode.value!=="custom"||$("exportScale").hidden;
    $("pngAtlasScale").textContent=mode.value==="1"?$("topoRatio").value+"×":"";
    $("topoRatio").disabled=mode.value!=="1";
    if(!w||!h)return;
    const fixed=type==="daMask"||type==="saveLayer";
    const p=fixed?plan("view","1"):plan(type);
    $("pngOptions").classList.toggle("warn",!p||p.limited);
    if(!p){
      $("pngSize").textContent="长边请输入 64 至 16,384 的整数";
      $("pngPrint").textContent="按原图比例计算短边";
      return;
    }
    $("pngSize").textContent=titles[type]+"　"+p.width+" × "+p.height+" px";
    const cm=n=>(n*2.54/300).toFixed(1);
    $("pngPrint").textContent=fixed?"原始网格，固定尺寸":p.limited?"已限制到该图幅支持的最大尺寸":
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
      exportMenu.open();preview(type);longEdge.focus();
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
    const thematic=type==="temp"||type==="basin";
    const view=type==="view"||thematic&&type===tab,plate=type==="plate",iso=type==="isoPng",river=type==="water";
    const data=type==="height"||type==="mask";
    const vector=type==="atlasHD"||(view&&tab==="topo"&&!svgBox.hidden);
    const native=view&&tab==="political"&&width===w&&mapHeight===h;
    const political=view&&tab==="political"&&!native?districts.baseSVG():"";
    const flow=view&&circulation.visible()&&placeSheet.allowed("flowOverlay");
    const flowCode=flow?circulation.pngLayer():"";
    if(flow&&!flowCode)throw Error("flow");
    const key=view?tab:type;
    const guides=view||thematic?mapGuides.capture(key):null;
    const name=flow?"flow-map":({atlasHD:"atlas",plate:"topography",isoPng:"contours",eco:"ecology"})[key]||key;
    const topo=plate||iso||(!vector&&key==="topo");
    const d=topo?topoData(false,!iso):null;
    if(iso&&!d.paths.some(l=>!d.cfg.topoOnly||l.iso%d.major===0))throw Error("empty");
    const includeRivers=!vector&&(river||(view?!lines.hidden:(plate||thematic||type==="eco")&&$("streams").checked));
    const rivers=includeRivers?(hd||thematic||political||key==="political"||!svgBox.hidden?pngRivers(thematic?"#146698":riverColor()):g=>g.drawImage(lines,0,0)):null;
    const bar=!vector&&(view||thematic||plate||type==="eco");
    let baseDraw=null,under="",contours="";
    if(vector)under=atlasSVG(fittedData(),p.legend,!view);
    else if(iso||topo&&d.cfg.topoLines)contours=contourSVG(d);
    if(native){
      const map=document.createElement("canvas");map.width=w;map.height=h;
      districts.paintNative(ctx(map));baseDraw=g=>g.drawImage(map,0,0);
    }
    else if(!vector&&!iso&&!river&&!political){
      let source=canvas;
      if(topo||!view){
        source=document.createElement("canvas");source.width=w;source.height=h;
        if(topo)renderTopo(ctx(source),d,false);
        else if(type==="basin")renderBasin(ctx(source));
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
    const overlays=view||thematic?placeSheet.capture(guides,flowCode,key):[];
    const [sheet,ink,areas,...art]=await Promise.all([under,contours,political,...overlays.map(l=>l.svg)]
      .map(svg=>svg?pngVector(svg,width,height):null));
    function draw(g,offset,rows){
      if(sheet)g.drawImage(sheet,0,0,width,height);
      if(areas)g.drawImage(areas,0,0,width,mapHeight);
      if(baseDraw)baseDraw(g,offset,rows);
      if(!sheet){
        g.save();
        g.scale(width/w,mapHeight/h);
        if(ink)g.drawImage(ink,0,0,w,h);
        if(rivers)rivers(g);
        if(bar)printScale(g,w,h);
        g.restore();
      }
      overlays.forEach((l,i)=>{
        g.save();g.scale(width/w,mapHeight/h);
        if(l.clip)g.clip(guides.clip,"evenodd");
        g.globalAlpha=l.opacity;g.globalCompositeOperation=l.blend==="normal"?"source-over":l.blend;
        g.drawImage(art[i],0,0,w,h);g.restore();
      });
      if(plate&&offset+rows>mapHeight){
        g.save();g.translate(0,mapHeight);g.scale(width/1200,(height-mapHeight)/122);
        drawPlateLegend(g,d);g.restore();
      }
    }
    return {draw,name};
  }
  return {run,plan,settings,load,preview};
})();
