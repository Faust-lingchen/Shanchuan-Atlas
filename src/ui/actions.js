function applyZoom() {
  let k = Math.min((stage.clientWidth - 26) / w, (stage.clientHeight - 26) / h) * zoom;
  left = clamp(left, -w * k * 0.48 - stage.clientWidth * 0.36, w * k * 0.48 + stage.clientWidth * 0.36);
  topY = clamp(topY, -h * k * 0.48 - stage.clientHeight * 0.36, h * k * 0.48 + stage.clientHeight * 0.36);
  paper.style.transform =
    "translate(" +
    (stage.clientWidth / 2 + left - (w * k) / 2) +
    "px," +
    (stage.clientHeight / 2 + topY - (h * k) / 2) +
    "px) scale(" +
    k +
    ")";
  scaleIndicator(k);
  $("fit").textContent = Math.round(zoom * 100) + "%";
}
function fit() {
  left = topY = 0;
  zoom = 1;
  applyZoom();
}
function scaleBy(f, x = 0, y = 0) {
  let prev = zoom;
  zoom = clamp(zoom * f, 0.5, 15);
  left = x + ((left - x) * zoom) / prev;
  topY = y + ((topY - y) * zoom) / prev;
  applyZoom();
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
  scaleBy(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - b.left - b.width / 2, e.clientY - b.top - b.height / 2);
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
    applyZoom();
  }
  const p = mouse(e);
  circulation.probe(p);
  if(model?.link&&pane==="simulation")climateUI.probe(p);
  $("coords").textContent = p
    ? p.x +
      ", " +
      p.y +
      "　" +
      (!mask[p.i]
        ? (tab==="topo" ? oceanReadout(p.i) : "水域")
        : model
          ? (tab==="climate"?climateUI.readout(p.i):tab==="rain"?"降水指数 "+model.rainfall[p.i]:tab==="temp"?model.temperature[p.i]+" °C":bioNames[model.biome[p.i]]) +
            " · " +
            model.meters[p.i].toFixed(1) +
            " m"
          : "陆地")
    : "";
};
stage.onpointerup = stage.onpointercancel = () => {
  drag = null;
  if(pane==="atlas"&&markTool!=="pan"){stage.style.cursor=markTool==="move"?"move":"crosshair";return;}
  stage.style.cursor = picking || (pane === "design" && !panMode) ? "crosshair" : "";
};
new ResizeObserver(() => {
  if (w) applyZoom();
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
function save(type) {
  $("menu").hidden = true;
  if(type==="ecoSVG")return exportEcoSVG();
  if ((!model || dirtyMap) && type !== "project") return;
  if(type==="float")return floatPackage();
  if(type==="view" && circulation.visible())return circulation.exportPNG();
  if(type==="view" && tab==="basin")return exportBasin();
  if(type==="atlasSVG" || type==="atlasHD") return exportVector(type);
  if(type==="view" && tab==="topo" && !$("vectorSheet").hidden) return exportVector("view");
  if (["plate", "iso", "isoPng"].includes(type)) return topoSave(type);
  if (type === "project") {
    return exportProject();
  } else if (type === "vector") {
    const svg = riverSVG();
    download(new Blob([svg], { type: "image/svg+xml" }), "rivers.svg");
  } else {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    if (type === "view") {
      ctx(c).drawImage(canvas, 0, 0);
      if (!lines.hidden) ctx(c).drawImage(lines, 0, 0);
      printScale(ctx(c),w,h);
    } else if (type === "water") ctx(c).drawImage(lines, 0, 0);
    else paint(c, type);
    c.toBlob((b) => (b ? download(b, (type === "view" ? tab : type) + ".png") : hint("导出失败，请降低图片分辨率。")));
  }
}
$("save").onclick = () => ($("menu").hidden = !$("menu").hidden);
document.onclick = (e) => {
  if (!e.target.closest("#downloads")) $("menu").hidden = true;
};
document.querySelectorAll("[data-file]").forEach((b) => (b.onclick = () => save(b.dataset.file)));
document.querySelectorAll("[data-tab]").forEach(
  (b) =>
    (b.onclick = () => {
      picking = false;
      stage.style.cursor = "";
      hint("");
      if (b.dataset.tab === "topo") {
        preferTopo = true;
        switchPane("atlas");
        return;
      }
      if(b.dataset.tab==="biome"&&model){switchPane("ecology");return;}
      if (pane === "atlas"||pane==="ecology") switchPane("setup");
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
    $("menu").hidden = true;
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
  for (let k of ["seed", "rain", "density", "amplitude", "lat", "weight"]) $(k).value = $(k).defaultValue;
  $("points").value = 50000;
  dirty();
};
$("sample").onclick = () => {
  const load=()=>loadImage(sampleURL,"海岬群岛 · 示例.png",null,true);
  if(model&&(modified||hasMarkEdits()||locks.some(Boolean)))return ask("载入示例将替换当前地图。已下载的工程和历史版本会保留。",load);
  load();
};
initStudio();
$("sample").click();
