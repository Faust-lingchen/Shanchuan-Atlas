let lastFitScale=0;
// Pointer-driven zoom transforms the existing paper immediately. Reflow the
// costly overlays once after a wheel burst, or before a map pick.
let zoomJob=0, motionEnd=0;
function keepPaperLayer(){
  // Let the compositor reuse the current pixels during a gesture. Drop the
  // hint on idle so the browser can redraw at native resolution and free tiles.
  if(!motionEnd)paper.style.willChange="transform";
  clearTimeout(motionEnd);
  motionEnd=setTimeout(()=>{motionEnd=0;paper.style.removeProperty("will-change");},130);
}
function updateMapScale(k){
  if(zoomJob)clearTimeout(zoomJob);
  zoomJob=0;
  districts.rescale(k);routes.rescale(k);placeSheet.rescale();settlements.rescale();
}
function flushMapScale(){
  if(zoomJob)updateMapScale(lastFitScale*zoom);
}
window.addEventListener("pointerdown",flushMapScale,true);
function applyZoom(motion="") {
  clearContourProbe();
  let k = Math.min((stage.clientWidth - 26) / w, (stage.clientHeight - 26) / h) * zoom;
  lastFitScale=k/zoom;
  left = clamp(left, -w * k * 0.5 - stage.clientWidth * 0.36, w * k * 0.5 + stage.clientWidth * 0.36);
  topY = clamp(topY, -h * k * 0.5 - stage.clientHeight * 0.36, h * k * 0.5 + stage.clientHeight * 0.36);
  const busy=motion&&(routes.heavy()||studio?.places?.items.length>100);
  if(motion&&(busy||tab==="topo"&&!svgBox.hidden))keepPaperLayer();
  paper.style.transform =
    "translate(" +
    (stage.clientWidth / 2 + left - (w * k) / 2) +
    "px," +
    (stage.clientHeight / 2 + topY - (h * k) / 2) +
    "px) scale(" +
    k +
    ")";
  if(tab==="topo"&&!svgBox.hidden)terrainView.moved();
  if(motion!=="pan"){
    scaleIndicator(k);
    if(motion==="wheel"&&busy){
      clearTimeout(zoomJob);zoomJob=setTimeout(flushMapScale,110);
    }else updateMapScale(k);
  }
  $("fit").textContent = Math.round(zoom * 100) + "%";
}
function fit() {
  left = topY = 0;
  zoom = 1;
  applyZoom();
}
function scaleBy(f, x = 0, y = 0, motion="") {
  let prev = zoom;
  zoom = clamp(zoom * f, 0.5, tab==="political"||pane==="routes"?48:Math.max(15,prev));
  left = x + ((left - x) * zoom) / prev;
  topY = y + ((topY - y) * zoom) / prev;
  applyZoom(motion);
}
function mouse(e) {
  let b = canvas.getBoundingClientRect(),
    x = Math.floor(((e.clientX - b.left) * w) / b.width),
    y = Math.floor(((e.clientY - b.top) * h) / b.height);
  return x >= 0 && x < w && y >= 0 && y < h ? { x, y, i: y * w + x } : null;
}
stage.onwheel = (e) => {
  e.preventDefault();
  let b = stage.getBoundingClientRect();
  scaleBy(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - b.left - b.width / 2, e.clientY - b.top - b.height / 2,"wheel");
};
stage.onpointerdown = (e) => {
  if (e.target.closest("button,#legend")) return;
  if (picking) {
    let p = mouse(e);
    if (!p) return;
    picking=false;
    confirmMaskChange(()=>{
    sea = Array.from(pixels.slice(p.i * 4, p.i * 4 + 3));
    $("mode").value = "sampled";
    picking = false;
    stage.style.cursor = "";
    setMode();
    hint("海色已选取，可调整容差。");
    });
    return;
  }
  drag = [e.clientX - left, e.clientY - topY];
  stage.style.cursor = "grabbing";
  stage.setPointerCapture(e.pointerId);
};
stage.onpointermove = (e) => {
  if (drag) {
    left = e.clientX - drag[0];
    topY = e.clientY - drag[1];
    applyZoom("pan");
    return;
  }
  const p = mouse(e);
  let level=null,temperature=null;
  if(p&&model&&tab==="topo"&&!drag&&!markDrag&&mask[p.i])level=contourReadout(e);
  else if(p&&model&&tab==="temp"&&!drag&&mask[p.i])temperature=mapGuides.temperatureReadout(e);
  else clearContourProbe();
  circulation.probe(p);
  if(model?.link&&pane==="simulation")climateUI.probe(p);
  $("coords").textContent = p
    ? mapGuides.coords(p)+"　" +
      (!mask[p.i]
        ? (tab==="topo" ? oceanReadout(p.i) : "水域")
        : model
          ? (level!=null?"等高线 "+level+" m · 地面":tab==="climate"?climateUI.readout(p.i):tab==="rain"?"降水指数 "+model.rainfall[p.i]+rainSource(p.i):tab==="temp"?(temperature==null?"":"等温线 "+temperature+" °C · 格点 ")+model.temperature[p.i]+" °C":bioNames[model.biome[p.i]]) +
            " · " +
            model.meters[p.i].toFixed(1) +
            " m"
          : "陆地")
    : "";
  if(p&&model&&tab==="population"&&mask[p.i])$("coords").textContent=population.probe(p.i)+" · "+$("coords").textContent;
  if(p&&model&&tab==="political"&&mask[p.i])$("coords").textContent=districts.probe(p.i)+" · "+$("coords").textContent;
  if(p)$("coords").textContent+="　("+p.x+", "+p.y+")";
};
stage.addEventListener("pointerleave",clearContourProbe);
stage.onpointerup = stage.onpointercancel = () => {
  drag = null;
  if(pane==="atlas"&&markTool!=="pan"){stage.style.cursor=markTool==="move"?"move":"crosshair";return;}
  stage.style.cursor = picking || (pane === "design" && !panMode) ? "crosshair" : "";
};
new ResizeObserver(() => {
  if(!w)return;
  // Folding the graph or changing orientation must preserve the location
  // under the centre of the map even if its fitted pixel scale changes.
  const next=Math.min((stage.clientWidth-26)/w,(stage.clientHeight-26)/h);
  if(pane==="routes"&&next>0&&lastFitScale>0){left*=next/lastFitScale;topY*=next/lastFitScale;}
  applyZoom();
}).observe(stage);
$("fit").onclick = fit;
$("minus").onclick = () => scaleBy(0.8);
$("plus").onclick = () => scaleBy(1.25);
function download(blob, suffix) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = label.replace(/\.[^.]+$/, "").replace(/[^\w\u4e00-\u9fff.-]/g, "_") + "-" + suffix;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
// Run-length rectangles with vertical coalescing; no external raster dependency in the SVG.
function coastlineClip() {
  let last = new Map(),
    path = [];
  function finish(key, y) {
    let [x, end, start] = last.get(key);
    path.push("M" + x + " " + start + "H" + end + "V" + y + "H" + x + "Z");
  }
  for (let y = 0; y <= h; y++) {
    let curr = new Map();
    if (y < h)
      for (let x = 0; x < w;) {
        if (!mask[y * w + x]) {
          x++;
          continue;
        }
        let a = x;
        while (x < w && mask[y * w + x]) x++;
        let key = a * (w + 1) + x;
        curr.set(key, last.get(key) || [a, x, y]);
      }
    for (let k of last.keys()) if (!curr.has(k)) finish(k, y);
    last = curr;
  }
  return path.join("");
}
function save(type){return exportMenu.save(type);}
document.querySelectorAll("[data-tab]").forEach(
  (b) =>
    (b.onclick = () => {
      picking = false;
      stage.style.cursor = "";
      hint("");
      if(pane==="display"&&model)return displayPanel.base(b.dataset.tab);
      if(pane==="routes"&&model&&["political","topo","relief"].includes(b.dataset.tab))return routes.base(b.dataset.tab);
      if(pane==="routes"&&["source","mask"].includes(b.dataset.tab))switchPane("setup");
      if(b.dataset.tab==="political")return switchPane("districts");
      if(b.dataset.tab==="population")return switchPane("population");
      if (b.dataset.tab === "topo") {
        preferTopo = true;
        switchPane("atlas");
        return;
      }
      if(b.dataset.tab==="temp")return mapGuides.open(true);
      if(b.dataset.tab==="biome"&&model){switchPane("ecology");return;}
      if (pane === "atlas"||pane==="ecology"||pane==="population"||pane==="districts") switchPane("setup");
      show(b.dataset.tab);
    }),
);
$("help").onclick = () => $("guide").showModal();
$("close").onclick = () => $("guide").close();
$("run").onclick = () => startFull();
$("streams").oninput = drawLines;
$("weight").oninput = drawLines;
$("pick").onclick = () => $("file").click();
$("file").onchange = (e) => {
  readFile(e.target.files[0]);
  e.target.value = "";
};
window.ondragover = (e) => e.preventDefault();
window.ondrop = (e) => {
  e.preventDefault();
  if ($("terrainCompare").open) return;
  readFile(e.dataTransfer.files[0]);
};
$("mode").onchange = ()=>confirmMaskChange(setMode);
$("invert").onchange = ()=>confirmMaskChange(classify);
$("threshold").oninput = ()=>confirmMaskChange(classify);
$("clean").oninput = ()=>confirmMaskChange(classify);
$("dropper").onclick = () => {
  picking = !picking;
  stage.style.cursor = picking ? "crosshair" : "";
  show(picking ? "source" : model ? "relief" : "mask");
  hint(picking ? "请点击图中的海洋区域，按 Esc 退出。" : "", 0);
};
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (picking) $("dropper").click();
    exportMenu.close();
  }
});
function dirty(event) {
  update();
  outOfDate(event?.target.id);
}
for (let k of ["seed", "points", "rain", "density", "amplitude", "lat"]) $(k).oninput = dirty;
$("dice").onclick = () => {
  $("seed").value = String(crypto.getRandomValues(new Uint32Array(1))[0]);
  dirty();
};
$("reset").onclick = () => {
  for (let k of ["seed", "lat"]) $(k).value = $(k).defaultValue;
  $("points").value = 50000;
  mapGuides.resetBounds();
  dirty();
};
$("sample").onclick = () => {
  const load=()=>loadImage(sampleURL,"海岬群岛 · 示例.png",null,true);
  if(model&&(modified||districts.has()||routes.has()||places.has()||hasMarkEdits()||locks.some(Boolean)))return ask("载入示例将替换当前地图。已下载的工程和历史版本会保留。",load);
  load();
};
initStudio();
$("sample").click();
