function keyEntries(d) {
  if (d.cfg.topoStyle === "paper") return [];
  const k = Math.max(1, Math.ceil(d.cuts.length / 12));
  return d.cuts.map((v, i) => ({ v, i })).filter((e) => e.i % k === 0);
}
function topoLegend(d) {
  reportMarks(d);
  const entries = keyEntries(d);
  $("topoKey").innerHTML = entries.length
    ? '<div class="keyTitle">海拔 / m <span>' +
      d.cuts.length +
      ' 个色带</span></div><div class="keyGrid">' +
      entries
        .map(({ v, i }, j) => {
          let next = entries[j + 1]?.v,
            range = next ? v + "–" + next : "≥ " + v;
          let steps = d.hex.slice(i, entries[j + 1]?.i);
          let color = steps.length === 1 ? steps[0] : "linear-gradient(to right," + steps.join(",") + ")";
          return '<span><i style="background:' + color + '"></i>' + range + "</span>";
        })
        .join("") +
      "</div>"
    : "<p>白底模式只显示地形线和水系。</p>";
  const caption = d.cfg.topoLines ? "等高距 " + d.step + " m　·　计曲线 " + d.major + " m" : "已隐藏等高线";
  $("topoReadout").textContent =
    caption +
    "。最高约 " +
    Math.round(d.peak) +
    " m。" +
    (d.cfg.topoLines && !d.paths.some((l) => !d.cfg.topoOnly || l.iso % d.major === 0)
      ? " 没有符合条件的等高线，请减小等高距或关闭仅计曲线。"
      : "");
  const rampStyle = d.hex
    .map((c, i) => c + " " + (i * 100) / d.hex.length + "% " + ((i + 1) * 100) / d.hex.length + "%")
    .join(",");
  const sea=seaColors(d.cfg);
  $("legend").innerHTML =
    (sea.length?'<span class="marineLegend">浅<em>'+sea.map(c=>'<i style="background:'+c+'"></i>').join("")+'</em>深</span>':"")+
    (entries.length
      ? '0 <em style="background:' +
        (entries.length > 1 ? "linear-gradient(90deg," + rampStyle + ")" : d.hex[0]) +
        '"></em> ' +
        Math.round(d.peak) +
        " m"
      : "") + (d.cfg.topoLines ? "<span>等高距 " + d.step + " m</span>" : "");
}
function drawPlate(c, d) {
  const width = Math.max(960, w),
    unit = width / 1200,
    H = Math.round((h * width) / w),
    bottom = Math.round(122 * unit);
  c.width = width;
  c.height = H + bottom;
  const b = ctx(c);
  b.fillStyle = "#faf9f1";
  b.fillRect(0, 0, c.width, c.height);
  if (tab === "topo" && $("topoMode").value==="raster") b.drawImage(canvas, 0, 0, width, H);
  else {
    const sheet = document.createElement("canvas");
    sheet.width = w;
    sheet.height = h;
    renderTopo(ctx(sheet), d);
    b.drawImage(sheet, 0, 0, width, H);
  }
  if ($("streams").checked) b.drawImage(lines, 0, 0, width, H);
  printScale(b,width,H);
  b.translate(0, H);
  b.scale(unit, unit);
  b.fillStyle = "#244950";
  b.fillRect(0, 0, 1200, 2);
  const text = (str, x, y, size, bold = false, align = "left") => {
    b.textAlign = align;
    b.fillStyle = "#193c43";
    b.font = (bold ? "bold " : "") + size + 'px "Times New Roman", SimSun, serif';
    b.fillText(str, x, y);
  };
  text(d.cfg.topoStyle === "paper" ? "等高线地形图" : "分层设色地形图", 28, 43, 23, true);
  text(
    d.cfg.topoLines
      ? d.cfg.topoOnly
        ? "仅计曲线  " + d.major + " m"
        : "等高距 " + d.step + " m    计曲线 " + d.major + " m"
      : "海拔  /  m",
    28,
    75,
    16,
  );
  text("山川图志  /  SHANCHUAN ATLAS   4.2", 28, 100, 12);
  b.fillStyle = "#c8d2c9";
  b.fillRect(300, 23, 1, 76);
  const colors=seaColors(d.cfg),swatches=colors.length?colors:[d.theme.water[1]];
  swatches.forEach((color,i)=>{
    b.fillStyle=color;b.fillRect(318+i*88/swatches.length,38,88/swatches.length+.5,22);
  });
  if ($("streams").checked&&!colors.length) {
    b.strokeStyle = riverColor();
    b.lineWidth = 2;
    b.beginPath();
    b.moveTo(332, 49);
    b.bezierCurveTo(360, 30, 370, 64, 393, 49);
    b.stroke();
  }
  if(colors.length)text("相对水深",362,28,14,false,"center");
  text(colors.length?"浅　→　深":"水域", 362, 85, 14, false, "center");
  if (d.cfg.topoStyle !== "paper") {
    const X = 435,
      R = 1165,
      S = (R - X) / d.hex.length;
    for (let i = 0; i < d.hex.length; i++) {
      b.fillStyle = d.hex[i];
      b.fillRect(X + S * i, 38, S + 0.3, 22);
    }
    b.strokeStyle = "#445c5488";
    b.lineWidth = 0.75;
    b.strokeRect(X, 38, R - X, 22);
    b.strokeStyle = "#33483d";
    for (let { i, v } of keyEntries(d)) {
      const x = X + i * S;
      b.beginPath();
      b.moveTo(x, 60);
      b.lineTo(x, 66);
      b.stroke();
      text(v, x, 85, 15, false, "center");
    }
    text("海拔  /  m", X, 28, 14);
    text("最高约 " + Math.round(d.peak) + " m", R, 28, 14, false, "right");
  } else {
    for (let j = d.cfg.topoOnly ? 1 : 0; j < 2; j++) {
      b.strokeStyle = d.theme.ink;
      b.lineWidth = lineSettings(d,!!j).width * 1200 / w;
      b.beginPath();
      b.moveTo(470 + j * 340, 52);
      b.lineTo(580 + j * 340, 52);
      b.stroke();
      text(j ? "计曲线" : "首曲线", 610 + j * 340, 57, 17);
    }
  }
}
function topoSave(type) {
  if (!model || dirtyMap) {
    hint("请先生成地形。");
    return;
  }
  try {
    const d = topoData();
    if (type !== "plate" && !d.paths.some((l) => !d.cfg.topoOnly || l.iso % d.major === 0)) {
      hint("没有可导出的等高线，请减小等高距或关闭仅计曲线。");
      return;
    }
    if (type === "iso") {
      download(new Blob([contourSVG(d)], { type: "image/svg+xml" }), "contours.svg");
      return;
    }
    const c = document.createElement("canvas");
    if (type === "plate") drawPlate(c, d);
    else {
      c.width = w;
      c.height = h;
      inkContours(ctx(c), d, isoDrawing(d));
    }
    c.toBlob((b) =>
      b ? download(b, type === "plate" ? "topography.png" : "contours.png") : hint("图片过大，请降低底图尺寸。"),
    );
  } catch (e) {
    console.error(e);
    hint("等高线过密，请提高等高距后重试。");
  }
}
function refreshTopo() {
  updateTopoPanel();
  if (!model) {
    $("topoKey").innerHTML = "";
    $("topoReadout").textContent = "请先生成地形与河流。";
    return;
  }
  show("topo");
}
for (let key in topoDefaults) {
  const el = $(key);
  if (key === "topoRatio" || key==="topoKeyExport") { el.onchange=updateTopoPanel; continue; }
  if (el.type === "range") {
    let frame;
    if(key.startsWith("mark"))el.onchange=()=>{clearTimeout(frame);refreshTopo();};
    el.oninput = () => {
      if(key.startsWith("mark")){markControls();clearTimeout(frame);frame=setTimeout(()=>{if(tab==="topo"&&pane==="atlas")refreshTopo();},120);return;}
      if((key==="topoInk" || penKeys.includes(key)) && refreshVectorInk()){ updateTopoPanel(); return; }
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(refreshTopo);
    };
  } else el.onchange = refreshTopo;
}
$("resetPens").onclick = () => {
  for (const key of penKeys) $(key).value = topoDefaults[key];
  if (refreshVectorInk()) updateTopoPanel();
  else refreshTopo();
};
$("topoReset").onclick = () => {
  loadTopo();
  refreshTopo();
};
$("plateDownload").onclick = () => topoSave("plate");
$("isoDownload").onclick = () => topoSave("iso");
for (let o of $("topoStep").options) {
  const n = o.textContent;
  o.value = n;
  o.textContent = n + " m";
}
