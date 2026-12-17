// All heights use the same model-to-metre conversion as the terrain inspector.
const topoThemes = {
  classic: {
    land: [
      "#71af76",
      "#8bbe7c",
      "#a9cf85",
      "#d3df93",
      "#f2e39b",
      "#edc37e",
      "#d9995d",
      "#b96b41",
      "#94513c",
      "#d1af95",
      "#fffaf0",
    ],
    water: ["#85bddc", "#a6d5ea", "#c7e8f0", "#dff4f4"],
    ink: "#67412b",
  },
  alps: {
    land: [
      "#609782",
      "#77a888",
      "#8cbb92",
      "#abc89b",
      "#c9d39e",
      "#e5d8a8",
      "#d3b590",
      "#ba977d",
      "#967c71",
      "#cbc3bd",
      "#fffefe",
    ],
    water: ["#80afc1", "#acd4da", "#cce6e4", "#dfefeb"],
    ink: "#513c36",
  },
  warm: {
    land: [
      "#9ba979",
      "#adb47b",
      "#c2c391",
      "#d5cd90",
      "#e9d49b",
      "#edbe88",
      "#d69b6a",
      "#bc7e56",
      "#996145",
      "#7f543e",
      "#60372b",
    ],
    water: ["#9fbebd", "#b2cfcb", "#c7dcd5", "#e2e7d6"],
    ink: "#63311e",
  },
  paper: { land: Array(11).fill("#fffdf7"), water: ["#d8ebf2", "#d8ebf2", "#d8ebf2", "#d8ebf2"], ink: "#633f2b" },
};
const penKeys = ["topoMinorWidth","topoMajorWidth","topoCoastWidth"];
const topoDefaults = {
  markEvery:"500",markDensity:"100",markFont:"8.5",markPeaks:true,markBalance:true,
  markCurve:true,markGap:true,markLeaders:true,markProbe:true,markLimit:"10",markMin:"1500",
  topoMinorWidth: "100", topoMajorWidth: "100", topoCoastWidth: "100",
  topoMode: "vector", topoFit: "1", topoKeyExport: true, topoRatio: "4",
  topoStyle: "classic", oceanBands:"5", oceanPalette:"azure",
  topoBands: "standard",
  topoStep: "250",
  topoMajor: "2",
  topoSmooth: "1",
  topoShade: "24",
  topoInk: "62",
  topoLabels: true,
  topoLines: true,
  topoOnly: false,
};
let topoCache = null,
  preferTopo = true;
const topoUnit = () => Math.max(0.72, Math.max(w, h) / 1200);
const mHeight = (z) => (z ? (2 + (z * 80) / 255) ** 1.96 : 0);
const readTopo = () =>
  Object.fromEntries(Object.keys(topoDefaults).map((k) => [k, $(k).type === "checkbox" ? $(k).checked : $(k).value]));
function loadTopo(cfg = {}) {
  for (let [key, def] of Object.entries(topoDefaults)) {
    let el = $(key),
      v = cfg?.[key] ?? def;
    if (el.type === "checkbox") el.checked = typeof v === "boolean" ? v : def;
    else {
      el.value = String(v);
      if (!el.value) el.value = def;
    }
  }
  topoCache = null;
  updateTopoPanel();
}
function updateTopoPanel() {
  $("shadeVal").textContent = $("topoShade").value + "%";
  $("inkVal").textContent = $("topoInk").value + "%";
  const paper = $("topoStyle").value === "paper";
  $("topoShade").disabled = $("topoBands").disabled = paper;
  if (paper) $("topoLines").checked = true;
  $("topoLines").disabled = paper;
  for (let k of ["topoInk", "topoOnly", "topoLabels"]) $(k).disabled = !$("topoLines").checked;
  $("topoMinorWidth").disabled = !$("topoLines").checked || $("topoOnly").checked;
  $("topoMajorWidth").disabled = !$("topoLines").checked;
  $("topoCoastWidthRow").hidden = $("topoMode").value !== "vector";
  for (const id of penKeys) {
    const pct = $(id).value + "%";
    $(id+"Val").textContent = pct;
    $(id).setAttribute("aria-valuetext", pct);
  }
  paintBands();markControls();oceanKey();
  vectorPanel();
}
function smoothNonzero(z,r,passes){
  const tmp = new Float32Array(z.length);
  const filter = (src, dst, len, step, count, pitch) => {
    for (let line = 0; line < count; line++) {
      const start = line * pitch;
      let total = 0,
        n = 0;
      for (let j = -r; j < len; j++) {
        if (j + r < len) {
          const a = src[start + (j + r) * step];
          if (a) {
            total += a;
            n++;
          }
        }
        if (j > r) {
          const a = src[start + (j - r - 1) * step];
          if (a) {
            total -= a;
            n--;
          }
        }
        if (j < 0) continue;
        const p = start + j * step;
        dst[p] = src[p] && n ? total / n : 0;
      }
    }
  };
  for (let t = 0; t < passes; t++) {
    filter(z, tmp, w, 1, h, w);
    filter(tmp, z, h, w, 1, h);
  }
}
function topoValues() {
  const smooth = +$("topoSmooth").value;
  if (topoCache?.owner === model.elevation && topoCache.smooth === smooth) return topoCache;
  const z = model.meters.slice();
  // A separable moving average ignores water and never turns sea pixels into land.
  if(smooth)smoothNonzero(z,Math.max(1,Math.round(smooth*topoUnit()*1.45)),smooth+1);
  let peak = 0;
  for (let v of z) if (v > peak) peak = v;
  topoCache = { owner: model.elevation, smooth, z, peak, step: 0, paths: null };
  return topoCache;
}
// Marching squares. Edge identifiers are shared across adjacent cells, so
// paths join without rounding coordinates. The determinant resolves saddle cases.
function marching(z, W, H, step, thresholds = null, offset = 0, packed = false) {
  let segmentCount=0;
  const levels = new Map();
  const pairs = [
    [],
    [3, 0],
    [0, 1],
    [3, 1],
    [1, 2],
    null,
    [0, 2],
    [3, 2],
    [2, 3],
    [0, 2],
    null,
    [1, 2],
    [1, 3],
    [0, 1],
    [3, 0],
    [],
  ];
  const splitA = [0, 1, 2, 3],
    splitB = [0, 3, 1, 2];
  for (let y = 0; y < H - 1; y++)
    for (let i = y * W, end = i + W - 1; i < end; i++) {
      const a = z[i],
        b = z[i + 1],
        c = z[i + W + 1],
        d = z[i + W];
      if (!thresholds && !(a && b && c && d)) continue;
      const low = Math.min(a, b, c, d),
        hi = Math.max(a, b, c, d);
      if (low === hi) continue;
      // Explicit levels also permit nonuniform textbook elevation breaks.
      let first=0, last=thresholds?.length || 0;
      while(first<last){
        const mid=(first+last)>>1;
        if(thresholds[mid]<=low) first=mid+1;
        else last=mid;
      }
      for(let iso=thresholds ? thresholds[first] : (Math.floor(low / step)+1)*step;
          iso<=hi;iso=thresholds ? thresholds[++first] : iso+step) {
        if(thresholds && ++segmentCount>2100000) throw new Error("vector-density");
        const code = (a >= iso ? 1 : 0) | (b >= iso ? 2 : 0) | (c >= iso ? 4 : 0) | (d >= iso ? 8 : 0);
        const edges = pairs[code] || ((a - iso) * (c - iso) > (b - iso) * (d - iso) ? splitA : splitB);
        let segments = levels.get(iso);
        if (!segments) {
          segments = [];
          levels.set(iso, segments);
        }
        for (let e of edges) segments.push(2 * i + (e === 0 ? 0 : e === 1 ? 3 : e === 2 ? 2 * W : 1));
      }
    }
  // Each grid edge has at most two incident segments at a given height.
  // Reuse the largest level's flat adjacency table for all later levels.
  const lines=[];
  let slots,keys,one,two,coords=new Float64Array(1024);
  for(const [iso,list] of levels){
    const n=list.length,capacity=2**Math.ceil(Math.log2(Math.max(16,2*n)));
    if(!slots||slots.length<capacity){
      slots=new Uint32Array(capacity);
      keys=new Uint32Array(capacity/2+1);
      one=new Uint32Array(keys.length);
      two=new Uint32Array(keys.length);
    }else slots.fill(0,0,capacity);
    let used=0;
    function vertex(edge){
      let k=(Math.imul(edge,0x9e3779b1)>>>0)&(capacity-1);
      while(slots[k]){
        if(keys[slots[k]]===edge)return slots[k];
        k=(k+1)&(capacity-1);
      }
      const id=++used;
      keys[id]=edge;one[id]=two[id]=0;
      return slots[k]=id;
    }
    for(let j=0;j<n;j+=2){
      const a=vertex(list[j]),b=vertex(list[j+1]);
      if(!one[a])one[a]=b;else two[a]=b;
      if(!one[b])one[b]=a;else two[b]=a;
    }
    function trace(from){
      let p=from,prev=0,len=0,m=0,closed=false;
      while(p&&one[p]){
        const edge=keys[p],i=edge>>>1,vertical=edge&1,v=z[i];
        const t=(iso-v)/(z[i+(vertical?W:1)]-v);
        const x=(i%W)+.5+(vertical?0:t),y=((i/W)|0)+.5+(vertical?t:0);
        if(m)len+=Math.hypot(x-offset-coords[m-2],y-offset-coords[m-1]);
        if(m===coords.length){
          const bigger=new Float64Array(2*m);bigger.set(coords);coords=bigger;
        }
        coords[m++]=x-offset;coords[m++]=y-offset;
        const next=one[p]===prev?two[p]:one[p];
        one[p]=0;prev=p;p=next;
        if(p===from){
          closed=true;len+=Math.hypot(x-offset-coords[0],y-offset-coords[1]);break;
        }
      }
      if(m<4||len<.04)return;
      if(packed)lines.push(new ContourCurve(iso,closed,len,coords.slice(0,m)));
      else{
        const points=[];
        for(let i=0;i<m;i+=2)points.push([coords[i],coords[i+1]]);
        lines.push({iso,closed,len,points});
      }
    }
    for(let i=1;i<=used;i++)if(one[i]&&!two[i])trace(i);
    for(let i=1;i<=used;i++)if(one[i])trace(i);
    levels.delete(iso);
  }
  return lines.sort((a,b)=>a.iso-b.iso);
}
// Keep full double precision while avoiding a separate object per vertex.
// The familiar point-pair view is materialized only for external callers.
class ContourCurve {
  constructor(iso,closed,len,xy){this.iso=iso;this.closed=closed;this.len=len;this.xy=xy;}
  get points(){
    const points=[];
    for(let i=0;i<this.xy.length;i+=2)points.push([this.xy[i],this.xy[i+1]]);
    Object.defineProperty(this,"points",{value:points});
    return points;
  }
}
function isoCount(line){return line.xy?line.xy.length/2:line.points.length;}
function isoPoint(line,i){return line.xy?[line.xy[2*i],line.xy[2*i+1]]:line.points[i];}
function isoString(l) {
  if (l.d) return l.d;
  const parts=["M"];
  let last=null;
  for(let i=0,n=isoCount(l);i<n;i++){
    const [x,y]=isoPoint(l,i);
    let pair = +x.toFixed(2) + " " + +y.toFixed(2);
    if (pair === last) continue;
    parts.push((last ? "L" : "") + pair);
    last = pair;
  }
  if(l.closed)parts.push("Z");
  return (l.d = parts.join(""));
}
function topoData(vector = false, preview = false) {
  const cache = topoValues(),
    cfg = readTopo(),
    theme = topoThemes[cfg.topoStyle],
    step = +cfg.topoStep,
    major = step * Number(cfg.topoMajor);
  if(tab!=="topo")manageTopoCache(tab);
  if (!vector && preview && !cfg.topoLines) {
    cache.paths=[];cache.step=0;
  } else if (!vector && cache.step !== step) {
    cache.paths = marching(cache.z,w,h,step,null,0,true);
    cache.step = step;
  }
  const delta = cfg.topoBands === "index" ? major : step;
  let cuts = cfg.topoBands==="custom" && cfg.topoStyle!=="paper" ? studio.bands.map(b=>b[0]) :
    cfg.topoBands === "standard"
      ? [0, 50, 100, 200, 500, 1000, 1500, 2000, 3000, 4000, 5000]
      : Array.from({ length: Math.floor(cache.peak / delta) + 1 }, (_, i) => i * delta);
  while (cuts.length > 1 && cuts.at(-1) > cache.peak) cuts.pop();
  const palette = ramp(theme.land);
  const colors = cuts.map((v, i) => cfg.topoBands==="custom" && cfg.topoStyle!=="paper" ? rgb(studio.bands[i][1]) :
    cfg.topoBands === "standard"
      ? rgb(theme.land[i])
      : palette[Math.round(255 * Math.pow(v / Math.max(cache.peak, delta), 0.62))].map(Math.round),
  );
  const hex = colors.map((a) => "#" + a.map((c) => c.toString(16).padStart(2, "0")).join(""));
  const scale = topoUnit(),
    ink = +cfg.topoInk / 100;
  return { ...cache, cfg, theme, step, major, cuts, colors, hex, scale, ink };
}
function isoDrawing(d,labelsOnly=false){
  const paths=d.paths.filter(l=>!d.cfg.topoOnly||l.iso%d.major===0),groups=new Map();
  if(!labelsOnly)for(const l of paths){
    if(!groups.has(l.iso))groups.set(l.iso,{major:l.iso%d.major===0,parts:[]});
    groups.get(l.iso).parts.push(isoString(l));
  }
  return {groups,...markLayout(d,paths)};
}
function lineSettings(d, main) {
  const standard = Math.max(main ? 0.62 : 0.32, d.scale * (main ? 1 : 0.55));
  const factor = Number(main ? d.cfg.topoMajorWidth : d.cfg.topoMinorWidth) / 100;
  return {alpha: d.ink * (main ? 0.93 : 0.54), width: standard * factor};
}
function renderTopo(c, d, includeLines=true) {
  const im = c.createImageData(w, h),
    a = im.data,
    marine=oceanData(d.cfg),lake=rgb(d.theme.water[1]),swatches=marine?.hex.map(rgb);
  const relief = d.cfg.topoStyle === "paper" ? 0 : +d.cfg.topoShade / 100;
  const lut = [];
  for (let j = 0, b = 0; j <= Math.ceil(d.peak); j++) {
    while (d.cuts[b + 1] <= j) b++;
    lut.push(d.colors[b]);
  }
  for (let i = 0, p = 0; i < w * h; i++, p += 4) {
    let v = d.z[i],
      col = v ? lut[Math.floor(v)] : lake;
    if(!v&&marine?.z[i]){
      let k=0;
      while(marine.z[i]>=marine.cuts[k+1])k++;
      col=swatches[k];
    }
    let s = v ? (model.shade[i] - 128) * relief : 0;
    a[p] = col[0] + s;
    a[p + 1] = col[1] + s;
    a[p + 2] = col[2] + s;
    a[p + 3] = 255;
  }
  c.putImageData(im, 0, 0);
  if (includeLines && d.cfg.topoLines) inkContours(c, d, isoDrawing(d));
}
function contourSVG(d) {
  const geo=isoDrawing(d),clips=markMask(d,geo);
  let svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    w +
    '" height="' +
    h +
    '" viewBox="0 0 ' +
    w +
    " " +
    h +
    '"><title>等高线 · 等高距 ' +
    d.step +
    ' m</title>'+(clips?'<defs>'+clips+'</defs><g mask="url(#number-cuts)" ':'<g ')+'fill="none" stroke="' +
    d.theme.ink +
    '" stroke-linejoin="round" stroke-linecap="round">';
  for (let [v, g] of geo.groups) {
    const p = lineSettings(d, g.major);
    svg +=
      '<g id="elevation-' +
      v +
      '" data-elevation-m="' +
      v +
      '" stroke-width="' +
      p.width.toFixed(3) +
      '" opacity="' +
      p.alpha.toFixed(3) +
      '"><path d="' +
      g.parts.join("") +
      '"/></g>';
  }
  return svg+"</g>"+markSVG(d,geo)+"</svg>";
}
