"use strict";
function isSampleMap(name){return name==="Cape Islands · Sample.png"||name==="\u6d77\u5cac\u7fa4\u5c9b · \u793a\u4f8b.png";}

const $ = (id) => document.getElementById(id),
  stage = $("stage"),
  paper = $("paper"),
  canvas = $("map"),
  lines = $("lines");
const base = document.createElement("canvas"),
  overlay = document.createElement("canvas");
const ctx = (c) => c.getContext("2d", { willReadFrequently: true }),
  clamp = (v, a, b) => Math.max(a, Math.min(b, v));
let w,
  h,
  pixels,
  mask,
  dem,
  landPercent,
  mode,
  sea = [34, 81, 119],
  label,
  model,
  worker,
  tab = "relief",
  timer,
  picking = false,
  zoom = 1,
  left = 0,
  topY = 0,
  drag,
  readID = 0;
const sliders = ["threshold", "clean", "amplitude", "rain", "density", "lat", "weight"];
const params = ["points", "seed", "mode", ...sliders],
  settings = () => ({...Object.fromEntries(params.map((k) => [k, ["mode", "seed"].includes(k) ? $(k).value : +$(k).value])),...mapGuides.bounds()});
const bioNames = [
  "水域",
  "热沙漠",
  "冷沙漠",
  "稀树草原",
  "草原",
  "热带季雨林",
  "温带阔叶林",
  "热带雨林",
  "温带雨林",
  "针叶林",
  "苔原",
  "冰川",
  "湿地",
];
const bioColors = [
  "#5894b2",
  "#e6c787",
  "#c5b07e",
  "#bec06e",
  "#adc486",
  "#79af69",
  "#699c6d",
  "#286752",
  "#427f62",
  "#507668",
  "#afb59a",
  "#eef4f4",
  "#58a6a0",
];
const landColors = ["#81af80","#a9bf84","#cac58d","#d8b985","#bb956e","#9b785f","#846453","#9a8675","#b6a89c"];
const waterColors = ["#24516c","#306881","#417e92","#629daa","#8bbac0","#b0d5d2"];
const rainColors = ["#e6cd98", "#d6dcad", "#96c4bc", "#5a9dbc", "#356096", "#45436b"];
// Keep the absolute colour scale fixed across projects and comparison views.
// Precompute all 256 byte indices once, outside the pixel painting loops.
const rainKnots = [0,4,8,13,20,43];
const rainIndex = Uint8Array.from({length:256},(_,v)=>{
  let k=0;
  while(k<rainKnots.length-2&&v>rainKnots[k+1])k++;
  const t=Math.min(1,(v-rainKnots[k])/(rainKnots[k+1]-rainKnots[k]));
  return Math.round(255*(k+t)/(rainKnots.length-1));
});
function rainSource(i){
  return (model.rainEstimated?.[i>>3] & (1<<(i&7)))?" · 海岛估算":"";
}
function rainLegend(title="降水指数"){
  const ticks=rainKnots.map((v,i)=>"<i>"+v+(i===rainKnots.length-1?"+":"")+"</i>").join("");
  return '<span class="rainKey">'+title+'<span class="rainScale"><em style="background:linear-gradient(to right,'+
    rainColors.join(",")+')"></em><span>'+ticks+'</span></span></span>';
}
function rgb(s) {
  return s
    .slice(1)
    .match(/../g)
    .map((a) => parseInt(a, 16));
}
function ramp(colors) {
  let c = colors.map(rgb);
  return Array.from({ length: 256 }, (_, i) => {
    let t = (i / 255) * (c.length - 1),
      k = Math.min(c.length - 2, t | 0);
    return c[k].map((v, j) => v + (c[k + 1][j] - v) * (t - k));
  });
}
const lands = ramp(landColors),
  water = ramp(waterColors),
  wet = ramp(rainColors),
  bios = bioColors.map(rgb);
function hint(s, ms = 4000) {
  clearTimeout(timer);
  $("hint").textContent = s;
  $("hint").hidden = !s;
  if (ms) timer = setTimeout(() => ($("hint").hidden = true), ms);
}
function cancel(keepPending=false) {
  worker?.terminate();
  worker = null;
  if(!keepPending)climateUI.resetPending();
  $("busy").hidden = true;
  $("run").textContent = "生成地形与河流";
  updateRunButtons();
}
function resetResult() {
  cancel();
  clearVectorSheet();
  resetModelTools();
  model = null;
  mapGuides.clear();placeSheet.clear();districts.clear();population.clear();routes.clear();
  circulation.invalidate();climateUI.update();
  $("scaleBar").hidden=true;
  topoCache = null;
  ctx(lines).clearRect(0, 0, w, h);
  $("stats").textContent = "陆地 " + landPercent + "%　·　调整后点击生成";
  $("coords").textContent = "";
  $("save").disabled = true;
  exportMenu.close();
}
function autoMode() {
  let n = 0,
    alpha = 0,
    blues = 0, known = 0,
    mono = 0,
    dark = 0,
    edges = 0,
    bright = 0,
    border = [];
  for (let y = 0; y < h; y += Math.max(1, h >> 8))
    for (let x = 0; x < w; x += Math.max(1, w >> 8)) {
      let i = 4 * (y * w + x),
        r = pixels[i],
        g = pixels[i + 1],
        b = pixels[i + 2];
      n++;
      if (pixels[i + 3] < 100) alpha++;
      if (b > r + 15 && b > g - 4){blues++; if(reliefPalette().has((r<<16)|(g<<8)|b))known++;}
      if (Math.max(r, g, b) - Math.min(r, g, b) < 8) mono++;
      if (x < w * 0.025 || y < h * 0.025 || x > w * 0.975 || y > h * 0.975) {
        edges++;
        if (r + g + b < 383) dark++;
        if (r + g + b > 700) bright++;
        border.push([r, g, b]);
      }
    }
  if (alpha / n > 0.04) return ["alpha", false, 127];
  if (mono / n > 0.94) return ["luma", dark < edges * 0.5, 127];
  if(known/n>.035 && known/blues>.73 && reliefPalette().size>0)return ["reliefpng",false,0];
  if (blues / n > 0.08) return ["blue", false, 15];
  if (bright / edges > 0.8) return ["luma", true, 217];
  let color = [0, 1, 2].map((k) => border.map((p) => p[k]).sort((a, b) => a - b)[Math.floor(border.length / 2)]);
  return ["sampled", false, 46, color];
}
let detected;
function update() {
  for (let k of sliders) {
    if (k === "weight") continue;
    let a = $(k);
    a.previousElementSibling.textContent =
      k === "lat"
        ? +a.value === 0
          ? "赤道"
          : Math.abs(+a.value) + "° " + (+a.value > 0 ? "N" : "S")
        : a.value + (k === "threshold" ? "" : k === "clean" ? " px" : "%");
  }
  mapGuides.syncClimate();
  $("swatch").style.backgroundColor = "rgb(" + sea.join(",") + ")";
}
// Morphological closing with separable, constant-cost sliding windows.
function closeChannels(m, r) {
  const temp = new Uint8Array(m.length);
  function pass(src, dst, span, stride, count, pitch, erode) {
    for (let l = 0; l < count; l++) {
      let o = l * pitch,
        sum = 0;
      for (let i = 0; i < r; i++) sum += src[o + i * stride];
      for (let i = 0; i < span; i++) {
        if (i + r < span) sum += src[o + (i + r) * stride];
        if (i > r) sum -= src[o + (i - r - 1) * stride];
        let len = Math.min(i + r, span - 1) - Math.max(i - r, 0) + 1;
        dst[o + i * stride] = erode ? +(sum === len) : +(sum > 0);
      }
    }
  }
  for (let e of [false, true]) {
    pass(m, temp, w, 1, h, w, e);
    pass(temp, m, h, w, w, 1, e);
  }
}
function classify() {
  if (!pixels) return;
  stage.style.cursor = "";
  picking = false;
  hint("");
  mode = $("mode").value === "auto" ? detected[0] : $("mode").value;
  let t = +$("threshold").value,
    invert = $("invert").checked;
  $("thresholdName").textContent = {
    alpha: "透明度阈值",
    reliefpng:"山川图志地形 PNG",blue: "蓝色差值",
    luma: "明度阈值",
    sampled: "海色容差",
    dem: "海平面",
  }[mode];
  $("amplitude").disabled = mode === "dem";
  update();
  $("tr").hidden=mode==="reliefpng";
  let n = w * h,
    total = 0;
  mask = new Uint8Array(n);
  dem = mode === "dem" ? new Uint8Array(n) : null;
  const alpha = ctx(overlay).createImageData(w, h);
  for (let i = 0, j = 0; i < n; i++, j += 4) {
    let r = pixels[j],
      g = pixels[j + 1],
      b = pixels[j + 2],
      a = pixels[j + 3],
      v = (r * 54 + g * 183 + b * 19) >> 8;
    let l =
      mode==="reliefpng" ? !reliefPalette().has((r<<16)|(g<<8)|b) : mode === "blue"
        ? !(b - r > t && b - g >= -6)
        : mode === "sampled"
          ? (r - sea[0]) ** 2 + (g - sea[1]) ** 2 + (b - sea[2]) ** 2 > t * t
          : mode === "alpha"
            ? a > t
            : v > t;
    l = invert ? !l : l;
    if (!a && mode !== "alpha") l = false;
    if (l) {
      mask[i] = 1;
      total++;
      alpha.data[j + 3] = 255;
      if (dem) dem[i] = Math.round(255 * (invert ? (t - v) / Math.max(1, t) : (v - t) / Math.max(1, 255 - t)));
    }
  }
  $("cleanup").hidden = !!dem;
  if ((+$("clean").value || mode==="reliefpng") && !dem) {
    if(mode==="reliefpng"&&!invert)clearReliefSpots(mask,w,h);
    if(+$("clean").value)closeChannels(mask, +$("clean").value);
    total = 0;
    for (let i = 0; i < n; i++) {
      total += mask[i];
      alpha.data[4 * i + 3] = mask[i] * 255;
    }
  }
  ctx(overlay).putImageData(alpha, 0, 0);
  landPercent = ((100 * total) / n).toFixed(1);
  $("ratio").textContent =
    ($("mode").value === "auto"
      ? "自动 · " + { alpha: "透明背景", reliefpng:"地形 PNG",blue: "蓝色水域", luma: "黑白轮廓", sampled: "海洋取色" }[mode] + "　"
      : "") +
    "陆地 " +
    landPercent +
    "%";
  originalMask = mask.slice();
  for (let k of ["plates","erosion","lakes","sediment","plateau","age","branches","margin","continuity","basin"]) $(k).disabled = !!dem;
  resetResult();
  enterStudio();
  outOfDate();
  repaint();
  show("mask");
}
function setMode() {
  let m = $("mode").value;
  if (m === "auto") {
    $("invert").checked = detected[1];
    $("threshold").value = detected[2];
    if (detected[3]) sea = detected[3];
  } else {
    $("threshold").value = { alpha: 127, reliefpng:0, blue: 15, sampled: 43, dem: 0, luma: 127 }[m];
    $("invert").checked = false;
  }
  classify();
}
const launchNation=location.hash==="#national",launchTrunk=location.hash==="#trunk",launchRail=location.hash==="#rail"||launchTrunk,launchReview=location.hash==="#transport"||launchRail||launchNation,launchSites=location.hash==="#settlements",launchPeople=location.hash==="#population"||launchSites,launchLayers=location.hash==="#districts"||launchPeople;
function loadImage(url, name, project = null, autostart = false) {
  const id = ++readID,
    im = new Image();
  cancel();
  picking = false;
  hint("");
  stage.style.cursor = "";
  im.onload = async () => {
    if (id !== readID) return;
    const k = Math.min(1, 4096 / Math.max(im.width, im.height), Math.sqrt(10500000 / (im.width * im.height)));
    let W = Math.round(im.width * k),
      H = Math.round(im.height * k);
    if (Math.min(W, H) < 32 || Math.max(W / H, H / W) > 12) {
      hint("底图短边至少 32 像素，宽高比例请控制在 12 倍以内。");
      return;
    }
    if(project?.height&&(project.height.source.w!==W||project.height.source.h!==H))return hint("浮点高程与底图的尺寸不一致。");
    // Retire the previous raster before changing dimensions. Otherwise leaving
    // the population view paints old data with the incoming grid dimensions.
    if(model)resetResult();
    heightInput=project?.height||null;
    w = W;
    h = H;
    label = name;
    for (let c of [canvas, lines, base, overlay]) {
      c.width = w;
      c.height = h;
    }
    let b = base.getContext("2d", { willReadFrequently: true });
    b.drawImage(im, 0, 0, w, h);
    pixels = b.getImageData(0, 0, w, h).data;
    let preview = ctx($("thumb"));
    preview.fillStyle = "#1c3e45";
    preview.fillRect(0, 0, 78, 54);
    let s = Math.min(78 / w, 54 / h);
    preview.drawImage(base, (78 - w * s) / 2, (54 - h * s) / 2, w * s, h * s);
    $("name").textContent = name;
    $("name").title = name;
    $("size").textContent = w + " × " + h + " px" + (k < 1 ? " · 已缩小" : "");
    detected = autoMode();
    $("clean").value = 0;
    $("mode").value = "auto";
    $("streams").checked = true;
    try {
      await setupLayers(project, id);
    } catch (e) {
      console.error(e);hint("工程中的约束图层无法解码。");
      return;
    }
    if (id !== readID) return;
    if (project) {
      for (let key of params) $(key).value = project.cfg[key];
      $("invert").checked = project.invert;
      $("streams").checked = project.streams;
      sea = project.sea;
      if(project.missing.includes("threshold"))$("threshold").value=project.cfg.mode==="auto"?detected[2]:
        ({alpha:127,reliefpng:0,blue:15,sampled:43,dem:0,luma:127})[project.cfg.mode];
      if(project.cfg.mode==="auto"){
        if(project.missing.includes("invert"))$("invert").checked=detected[1];
        if(project.missing.includes("sea")&&detected[3])sea=detected[3];
      }
      classify();
    } else setMode();
    restoreWorkspace(project,url===sampleURL);
    fit();
    if(project?.studio?.snapshot){
      try{await restoreModel(project,id);}catch(e){ console.error(e);hint("工程快照损坏，未覆盖原文件。请检查文件或从历史恢复。",8000); }
      return;
    }
    if (autostart) {
      if (!project && url===sampleURL) switchPane("atlas");
      run();
    }
    else hint("白色表示陆地，确认轮廓后点击生成。");
  };
  im.onerror = () => hint("图片解码失败，请换用 PNG、JPG 或 WebP。");
  im.src = url;
}
async function readFile(f) {
  if (!f) return;
  try {
    if (f.name.toLowerCase().endsWith(".json")) {
      let p = JSON.parse(await f.text());
      await openDocument(p,f.name);
    } else {
      if (!/\.(png|webp|jpe?g)$/i.test(f.name)) throw Error();
      let reader = new FileReader();
      reader.onload = () => loadImage(reader.result, f.name);
      reader.readAsDataURL(f);
    }
  } catch (error) {
    if(error.message==="Invalid latitude bounds")return hint("工程纬度范围无效，北界须大于南界并位于 ±90° 内。",6000);
    if(error.message==="Invalid snapshot")return hint("快照缺少高程数据或河道记录，请检查备份。当前工程未替换。",6500);
    hint("请选择 PNG、JPG、WebP，或由本工具保存的工程或浮点高程 JSON。");
  }
}
function run(job="full",region=null) {
  if (worker) {
    cancel();
    return;
  }
  if (!mask) return;
  if(!mapGuides.valid())return;
  hint("");
  picking = false;
  stage.style.cursor = "";
  if (job!=="rebuild"&&job!=="eco"&&job!=="climate"&&(!originalMask.includes(1) || !originalMask.includes(0))) {
    hint("未同时检测到海洋和陆地，请调整阈值或拾取海色。", 6500);
    return;
  }
  if (job!=="eco"&&job!=="climate"&&!$("seed").value.trim()) $("seed").value = "314159";
  const script=[$("engine").textContent];
  if(job==="climate"||job==="rebuild")script.push("\n",$("flowEngine").textContent,"\n",$("climateEngine").textContent);
  if(job==="rebuild")script.push("\n",$("rebuildEngine").textContent);
  const url = URL.createObjectURL(new Blob(script, { type: "text/javascript" }));
  worker = new Worker(url);
  URL.revokeObjectURL(url);
  $("run").textContent = "取消生成";
  updateRunButtons();
  $("phase").textContent = "准备底图";
  $("busy").hidden = false;
  const activeJob=worker;
  worker.onmessage = ({ data: d }) => {
    if(worker!==activeJob)return;
    if (d.phase) {
      $("phase").textContent = d.phase;
      return;
    }
    cancel(job==="climate"&&!d.error);
    if (d.error) {
      hint(d.error, 8000);
      console.error(d.debug);
      return;
    }
    if(job==="rebuild"){finishRebuild(d.result,region);return;}
    if(job==="climate"){climateUI.finish(d.result);return;}
    if(job==="eco"){finishEcology(d.result);return;}
    if(job!=="full"){completeJob(job,d.result,region);return;}
    preserveFixed(d.result);
    model = d.result;
    dirtyMap = false;pendingEdits.clear();
    applyMask(model.mask);
    $("ratio").textContent = "生成后陆地 " + landPercent + "%　·　新增湖盆 " + model.created + " 处";
    exportMenu.refresh();
    if (pane === "design") {
      $("visible").checked = false;
      repaint();
    }
    show(pane==="ecology"?"biome":tab==="temp"?"temp":preferTopo ? "topo" : "relief");
    updateTopoPanel();
    afterModel();
    $("save").disabled = false;
    $("stats").textContent =
      "陆地 " +
      landPercent +
      "%　·　" +
      (model.rivers.length - model.deltas) +
      " 条河流　·　" +
      model.deltas +
      " 条分汊　·　" +
      model.lakes +
      " 座湖泊　·　" +
      model.gridCount.toLocaleString() +
      " 网格";
    if (fields.river?.some(Boolean) && !model.rivers.some((r) => r.guided))
      hint("河道标记未连通，请延长引导线或提高网格精度。", 6500);
    else if (model.warnings.length)
      hint(
        model.warnings.includes("terminal-lakes")
          ? "洼地已按溢流高度重算，本次内陆湖作为河流终点。"
          : "局部岸线较复杂，建议调整网格精度后检查。",
        6500,
      );
    if((launchReview||launchLayers)&&readID===1&&isSampleMap(label)&&!routes.has()&&!districts.has()&&pane==="atlas"){
      const autosave=$("autoSave").checked;
      $("autoSave").checked=false;
      try{
        switchPane("districts");
        if(launchNation&&!studio.places.items.length){
          $("daExample").click();routeNation.example();switchPane("routes");placeSheet.refresh();
          $("rbOpen").click();$("rbNational").click();hint("");
        }else if(launchLayers){$("daLayerExample").click();if(launchPeople)switchPane("population");if(launchSites)$("stOpen").click();}
        else {
          $("daExample").click();if(!launchRail)routeReview.open();switchPane("routes");$("rtExample").click();hint("");
          if(launchRail){$("rbOpen").click();$("rbRail").click();if(!launchTrunk)$("rbRegional").click();$("rbSample").click();}
        }
        $("panelScroll").scrollTop=0;
      }finally{$("autoSave").checked=autosave;}
    }
  };
  worker.onerror = (e) => {
    if(worker!==activeJob)return;
    cancel();
    hint("生成失败，请在最新版 Chrome 或 Edge 中打开。");
    console.error(e.message);
  };
  if(job==="climate"||job==="rebuild"){worker.postMessage(region);return;}
  if(job==="eco"){
    const {meters,mask,rivers,temperature,rainfall}=model,climate=climateUI.ecoClimateFor(model);
    worker.postMessage({job,w,h,mask,meters,rivers,temperature,rainfall,climate,ecology:region});
    return;
  }
  worker.postMessage({
    job,ecology:ecoSettings(),
    w,
    h,
    mask:job==="route"?model.mask:originalMask,
    routing:job==="route"?model.meters:job==="full"?fixedInput():null,
    dem:job==="region"?null:dem,
    cfg: { ...settings(), ...simConfig(), ...(job==="region"?{seed:region.seed,lakes:0}:{}) },
    layers: Object.fromEntries(Object.entries(fields).filter(([k,a])=>a.some(Boolean)&&(job!=="route"||["wet","dry"].includes(k)))),
  });
}
function paint(c, type) {
  if(type==="biome")return paintEcology(c);
  if(type==="temp")return mapGuides.backdrop(c);
  let b = ctx(c);
  if (type === "source") {
    b.clearRect(0, 0, w, h);
    b.drawImage(base, 0, 0);
    return;
  }
  const flat=type==="relief"&&studio?.display?.terrain===false;
  const data = b.createImageData(w, h),
    a = data.data;
  for (let i = 0, p = 0; i < w * h; i++, p += 4) {
    let color,
      light = 0;
    if (type === "mask" || type === "height") {
      let v = type === "mask" ? mask[i] * 255 : model.elevation[i];
      a[p] = a[p + 1] = a[p + 2] = v;
      a[p + 3] = 255;
      continue;
    }
    if(flat)color=mask[i]?[239,235,220]:[184,214,229];
    else if (!mask[i]) {
      color = water[model.depth[i]];
      if (type === "rain") color = [212, 228, 234];
    } else {
      let z = model.elevation[i];
      color =
        type === "rain"
            ? wet[rainIndex[model.rainfall[i]]]
            : lands[z];
      if(type==="relief"?studio?.display?.shade!==false:["elev","rain"].includes(type)&&studio?.display?.[type+"Shade"])light=(model.shade[i]-128)*.82;
      if(type==="relief"){
        const snow=clamp((-3-model.temperature[i]+(z-190)*.16)/13,0,1)*clamp((z-125)/83,0,1);
        if(snow>0)color=color.map((v,j)=>v+([248,247,242][j]-v)*snow);
      }
      if (type === "relief" && studio?.display?.shade!==false && z < 96) {
        let density = Math.min(1, model.rainfall[i] / 18) * (1 - z / 96);
        light -= density * 10;
      }
    }
    a[p] = color[0] + light;
    a[p + 1] = color[1] + light;
    a[p + 2] = color[2] + light * 0.91;
    a[p + 3] = 255;
  }
  b.putImageData(data, 0, 0);
}
function show(t) {
  showBase(t);
  routes.refresh();placeSheet.refresh();
}
function showBase(t) {
  if(t==="climate"&&!model?.link)t="rain";
  if (!model && !["mask", "source"].includes(t)) {
    hint("确认海陆后，先点击“生成地形与河流”。");
    return;
  }
  hideVectorSheet();
  tab = t;
  manageTopoCache(t);
  if(t!=="political")districts.clear();
  if(t!=="population")population.clear();
  mapGuides.refresh();
  circulation.sync();
  stage.classList.toggle("eco-view",t==="biome");
  if(model&&pane==="survey"&&t!=="basin"){if(surveyMode==="basin")surveyMode="measure";surveyButtons();redrawDraft();}
  if(t==="basin"){paintBasins();return;}
  if (t === "topo") preferTopo = true;
  else if (["relief", "elev", "rain", "biome", "temp"].includes(t)) preferTopo = false;
  document.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("active", b.dataset.tab === t));
  if(t==="political"){districts.refresh();drawLines();return;}
  if(t==="population"){population.render();drawLines();return;}
  if(t==="climate"){
    climateUI.paintComparison(canvas);drawLines();$("legend").innerHTML=climateUI.legend();return;
  }
  if (t === "topo") {
    if ($("topoMode").value === "vector") {
      drawLines();
    } else {
      const d = topoData(false,true);
      renderTopo(ctx(canvas), d);
      topoLegend(d);
      drawLines();
    }
    return;
  }
  if(t==="biome")ecoPanelState();
  paint(canvas, t);
  drawLines();
  const bar = (a, b, colors) =>
    a + '<em style="background:linear-gradient(to right,' + colors.join(",") + ')"></em>' + b;
  $("legend").innerHTML =
    t==="relief"&&studio?.display?.terrain===false?'<span><u style="background:#b8d6e5"></u>水域</span><span><u style="background:#efebdc"></u>陆地</span>':
    t === "temp" ? mapGuides.legend() : t === "source"
      ? "原始底图"
      : t === "mask"
        ? "■ 海洋　□ 陆地"
        : t === "biome"
          ? [...new Set(model.biome)]
              .filter(Boolean)
              .sort((a, b) => a - b)
              .map((i) => '<span><u style="background:' + bioColors[i] + '"></u>' + bioNames[i] + "</span>")
              .join("")
          : t === "rain"
            ? rainLegend()
            : bar("低地", "高山", landColors);
}
