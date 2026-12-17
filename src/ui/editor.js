const kinds = {
  collision: ["挤压带","#d64f47","沿板块交界画线。运动指向的一侧形成宽缓高地，另一侧坡面较陡。",14],
  rift: ["裂谷带","#8c5399","沿张裂边界画线。中部下沉，两侧隆起。运动方向控制两侧高差。",12],
  ridge: ["山脊", "#b14224", "沿山脉主轴画线，笔刷控制山体范围。", 19],
  high: ["高原", "#ac6934", "涂抹大片区域，抬升到较平缓的高地。", 80],
  low: ["低地", "#3d944a", "降低地势，塑造平原或山间走廊。", 68],
  river: [
    "锁定河道",
    "#167feb",
    "一笔画出主河道，延伸到海岸或湖边。按网格吸附，自动选择较低出口。建议用细笔，分岔处先画干流。",
    5,
  ],
  wet: ["增湿", "#008478", "增加局地降水，影响汇水和生态。", 90],
  dry: ["减湿", "#bd7d03", "削减局地降水，可形成干旱区。", 90],
};
const simulationKeys = ["continuity","branches","age","margin","plateau","basin","runoff","sediment","bearing","taper", "bends", "delta", "plates", "erosion", "lakes", "season", "monsoon", "current"];
const simConfig = () => Object.fromEntries(simulationKeys.map((k) => [k, +$(k).value]));
const guide = $("guides"),
  cursorRing = $("cursorRing");
let pane = "setup",
  selected = "ridge",
  panMode = false,
  spaceHeld = false,
  fields = {},
  undos = [],
  redos = [],
  drawing = null,
  originalMask = null,
  dirtyMap = false;
const fieldFor = (k) => (fields[k] ??= new Uint8Array(w * h));
const pendingEdits=new Set();
const outOfDate = (reason="map") => {
  if(model)pendingEdits.add(reason);
  if (worker) cancel();
  dirtyMap = true;
  updateRunButtons();if(model||drawing||pane==="design")queueSave();
  updateTopoPanel();
  $("run").textContent = "应用修改并生成";
  $("save").disabled = false;
  $("stats").textContent = "已修改 · 重新生成后更新地图";
  exportMenu.refresh();
};
function applyMask(source) {
  mask = source;
  const m = ctx(overlay).createImageData(w, h);
  let sum = 0;
  for (let i = 0; i < source.length; i++) {
    m.data[4 * i + 3] = source[i] * 255;
    sum += source[i];
  }
  landPercent = ((sum * 100) / source.length).toFixed(1);
  ctx(overlay).putImageData(m, 0, 0);
}
function switchPane(next) {
  const prev=pane;
  leaveStudio(next);
  displayPanel.transition(prev,next);
  pane = next;
  mapGuides.place(next);
  if(next==="districts"||next==="routes"||next==="population"){picking=false;hint("");}
  if(next==="ecology"&&model){picking=false;hint("");show("biome");}
  if (next === "atlas") {
    preferTopo = true;
    picking = false;
    hint("");
    refreshTopo();
  }
  for (let k of ["setup", "terrain", "design", "simulation", "atlas","ecology","sculpt","channels","survey","places","districts","population","routes","organize","display"]) $(k).hidden = k !== next;
  document.querySelectorAll("[data-pane]").forEach((b) => b.classList.toggle("selected", b.dataset.pane === next));
  $("panelScroll").scrollTop = 0;
  cursorRing.hidden = true;
  stage.style.cursor = next === "design" && !panMode ? "crosshair" : "";
  if (next === "design") {
    picking = false;
    hint("");
    if (tab === "mask" && model) show("relief");
  }
  repaint();
  enterStudio();
  if(model&&tab==="political"&&prev!==pane){
    if(prev==="routes")routes.refresh();
    if(prev==="places"||pane==="places")placeSheet.refresh();
  }
}
function selectTool(k) {
  selected = k;
  panMode = false;
  $("moveTool").classList.remove("selected");
  $("erase").checked = false;
  $("brush").value = kinds[k][3];
  $("visible").checked = true;
  document.querySelectorAll("[data-tool]").forEach((b) => b.classList.toggle("chosen", b.dataset.tool === k));
  $("angleBox").hidden = k!=="collision" && k!=="rift";
  $("explain").textContent = kinds[k][2];
  stage.style.cursor = "crosshair";
  outputs();
  repaint();
}
function outputs() {
  for (let k of [...simulationKeys, "brush", "power"]) {
    if (k === "season") continue;
    const el = $(k),
      value = +el.value;
    el.previousElementSibling.textContent =
      k === "bearing" ? value+"°" : k === "brush" ? value + " px" : k === "erosion" ? value + " 轮" : k === "lakes" ? value + " 处" : value + "%";
  }
}
function markHistory() {
  $("undo").disabled = !undos.length;
  $("redo").disabled = !redos.length;
  $("layerStatus").textContent =
    "已绘制　" +
    (Object.keys(fields)
      .filter((k) => fields[k].some(Boolean))
      .map((k) => kinds[k][0])
      .join(" · ") || "暂无");
}
function repaint(rect = null) {
  guide.hidden = pane !== "design" || !$("visible").checked;
  if (guide.hidden || !w) return;
  let [X, Y, W, H] = rect || [0, 0, w, h];
  let c = ctx(guide),
    im = c.createImageData(W, H),
    a = im.data;
  for (let k of [...Object.keys(kinds).filter((k) => k !== selected), selected]) {
    const data = fields[k];
    if (!data) continue;
    const color = rgb(kinds[k][1]);
    for (let y = Y, t = 0; y < Y + H; y++)
      for (let x = X; x < X + W; x++, t += 4) {
        const i = y * w + x,
          v = data[i];
        if (!v || !originalMask[i]) continue;
        a[t] = color[0];
        a[t + 1] = color[1];
        a[t + 2] = color[2];
        a[t + 3] = Math.min(246, v * (k === selected ? 0.78 : 0.55) + 25);
      }
  }
  c.putImageData(im, X, Y);
}
function pushUndo(k, before) {
  undos.push([k, before]);
  while (undos.length > Math.min(28, Math.floor(68000000 / (w * h)))) undos.shift();
  redos = [];
  outOfDate(k);
  markHistory();
}
function back(from, to) {
  if (!from.length) return;
  const [k, before] = from.pop();
  to.push([k, fieldFor(k)]);
  fields[k] = before;
  dirtyMap = true;
  selectTool(k);
  outOfDate(k);
  markHistory();
}
function stamp(p) {
  const field = fieldFor(selected),
    r = +$("brush").value / 2,
    power = +$("power").value / 100;
  const { last } = drawing,
    erasing = $("erase").checked;
  const x0 = Math.max(0, Math.floor(Math.min(p.x, last.x) - r)),
    x1 = Math.min(w - 1, Math.ceil(Math.max(p.x, last.x) + r));
  const y0 = Math.max(0, Math.floor(Math.min(p.y, last.y) - r)),
    y1 = Math.min(h - 1, Math.ceil(Math.max(p.y, last.y) + r));
  const dx = p.x - last.x,
    dy = p.y - last.y,
    dd = dx * dx + dy * dy || 1;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      let i = y * w + x;
      if (!originalMask[i]) continue;
      const t = clamp(((x - last.x) * dx + (y - last.y) * dy) / dd, 0, 1);
      let d = Math.hypot(x - last.x - dx * t, y - last.y - dy * t) / r;
      if (d > 1) continue;
      let v = selected === "river" ? 1 : clamp((1 - d) * (selected === "ridge" ? 1.35 : 3.8), 0, 1);
      field[i] = erasing ? 0 : Math.max(field[i], Math.round(power * 255 * v * v * (3 - 2 * v)));
    }
  drawing.last = p;
  repaint([x0, y0, x1 - x0 + 1, y1 - y0 + 1]);
}
function startStroke(e) {
  if (worker || !originalMask) return;
  if (
    pane !== "design" ||
    panMode ||
    spaceHeld ||
    e.button !== 0 ||
    picking ||
    !w ||
    e.target.closest("button,#legend,#busy")
  )
    return;
  let p = mouse(e);
  if (!p) return;
  e.stopImmediatePropagation();
  e.preventDefault();
  if (drawing) return;
  $("visible").checked = true;
  drawing = { id: e.pointerId, last: p, before: fieldFor(selected).slice(), key: selected };
  stage.setPointerCapture(e.pointerId);
  stamp(p);
}
function endStroke(e) {
  if (!drawing || drawing.id !== e.pointerId) return;
  pushUndo(drawing.key, drawing.before);
  drawing = null;
}
stage.addEventListener("pointerdown", startStroke, true);
stage.addEventListener(
  "pointermove",
  (e) => {
    let p = mouse(e);
    const can = pane === "design" && !panMode && !spaceHeld && p && !drag && !e.target.closest("button");
    cursorRing.hidden = !can;
    if (can) {
      let dia = (+$("brush").value * canvas.getBoundingClientRect().width) / w;
      cursorRing.style.cssText =
        "width:" +
        dia +
        "px;height:" +
        dia +
        "px;left:" +
        e.clientX +
        "px;top:" +
        e.clientY +
        "px;border-color:" +
        ($("erase").checked ? "white" : kinds[selected][1]);
    }
    if (drawing && p && drawing.id === e.pointerId) stamp(p);
  },
  true,
);
stage.addEventListener("pointerleave", () => (cursorRing.hidden = true));
for (let ev of ["pointerup", "pointercancel", "lostpointercapture"]) stage.addEventListener(ev, endStroke, true);
document.addEventListener("keydown", (e) => {
    if(e.target.closest("#downloads")&&(!$("menu").hidden||e.code==="Space"))return;
  if (pane !== "design" || e.target.matches("input[type=text],textarea,select")) return;
  if (e.code === "Space") {
    spaceHeld = true;
    e.preventDefault();
    cursorRing.hidden = true;
  }
  if (e.ctrlKey && ["z", "y"].includes(e.key)) {
    e.preventDefault();
    $(e.key === "y" || e.shiftKey ? "redo" : "undo").click();
  }
});
document.addEventListener("keyup", (e) => {
  if (e.code === "Space") spaceHeld = false;
});
window.addEventListener("blur", () => (spaceHeld = false));
function storeLayer(k) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const im = ctx(c).createImageData(w, h),
    f = fields[k];
  for (let i = 0; i < w * h; i++) {
    const v = f[i];
    im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v;
    im.data[i * 4 + 3] = 255;
  }
  ctx(c).putImageData(im, 0, 0);
  return c;
}
function projectLayers() {
  let data = {};
  for (let k in fields) if (fields[k].some(Boolean)) data[k] = storeLayer(k).toDataURL();
  return data;
}
async function readLayer(url, flip = false, internal = false) {
  const im = new Image();
  im.src = url;
  await im.decode();
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const b = ctx(c);
  b.drawImage(im, 0, 0, w, h);
  const a = b.getImageData(0, 0, w, h).data,
    f = new Uint8Array(w * h);
  let transparent = false;
  if (!internal)
    for (let i = 3; i < a.length; i += 4)
      if (a[i] < 90) {
        transparent = true;
        break;
      }
  for (let i = 0; i < f.length; i++) {
    const j = i * 4;
    let v = transparent ? a[j + 3] : (54 * a[j] + 183 * a[j + 1] + 19 * a[j + 2]) >> 8;
    f[i] = flip ? 255 - v : v;
  }
  return f;
}
async function setupLayers(project, id) {
  resetStudio(project);
  fields = {};
  loadTopo(project?.topography);
  preferTopo = project ? project.preferTopo === true : false;
  undos = [];
  redos = [];
  drawing = null;
  guide.width = w;
  guide.height = h;
  for (let k of simulationKeys) {
    $(k).value =
      project?.sim?.[k] ??
      (project?.type === "az-relief-1" && k !== "taper" ? 0 : k === "season" ? 0 : $(k).defaultValue);
  }
  if (project?.layers)
    for (let [k, url] of Object.entries(project.layers)) {
      if (!Object.hasOwn(kinds, k) || typeof url !== "string" || !url.startsWith("data:image/png;base64,"))
        throw Error();
      const a = await readLayer(url, false, true);
      if (id !== readID) return;
      fields[k] = a;
    }
  outputs();
  markHistory();
  switchPane("setup");
}
for (let [key, entry] of Object.entries(kinds)) {
  const b = document.createElement("button");
  b.dataset.tool = key;
  b.innerHTML = '<i style="background:' + entry[1] + '"></i>' + entry[0];
  b.onclick = () => selectTool(key);
  $("brushes").append(b);
}
document.querySelectorAll("[data-pane]").forEach((b) => (b.onclick = () => switchPane(b.dataset.pane)));
$("undo").onclick = () => back(undos, redos);
$("redo").onclick = () => back(redos, undos);
$("clearOne").onclick = () => {
  if (!fields[selected]) return;
  pushUndo(selected, fields[selected]);
  delete fields[selected];
  markHistory();
  repaint();
};
$("moveTool").onclick = () => {
  panMode = !panMode;
  $("moveTool").classList.toggle("selected", panMode);
  stage.style.cursor = panMode ? "grab" : "crosshair";
  cursorRing.hidden = true;
};
$("visible").onchange = () => repaint();
$("brush").oninput = $("power").oninput = outputs;
$("openLayer").onclick = () => $("layerFile").click();
$("layerFile").onchange = async (e) => {
  const file = e.target.files[0],
    k = selected,
    id = readID;
  e.target.value = "";
  if (!file) return;
  const url = URL.createObjectURL(file);
  try {
    let a = await readLayer(url, $("reverseLayer").checked);
    if (id !== readID) return;
    const before = fieldFor(k);
    fields[k] = a;
    pushUndo(k, before);
    $("visible").checked = true;
    repaint();
    hint("已导入" + kinds[k][0] + "图层");
  } catch {
    hint("图层读取失败，请使用 PNG 或 JPG。");
  } finally {
    URL.revokeObjectURL(url);
  }
};
function exportLayer(k){
  storeLayer(k).toBlob(blob=>{if(blob)download(blob,k+".png");});
}
for (let k of simulationKeys)
  $(k).oninput = () => {
    outputs();
    if (k === "monsoon") circulation.sync(140);
    if (k === "taper") drawLines();
    else outOfDate(k);
  };
$("waterDefault").onclick = () => {
  const lakesChanged = $("lakes").value !== $("lakes").defaultValue;
  for (let k of ["density", "lakes", "taper", "bends", "delta", "weight"]) $(k).value = $(k).defaultValue;
  update(); outputs();
  drawLines();
  if(model && lakesChanged)pendingEdits.add("lakes");
  outOfDate("density");
};
selectTool("ridge");
