// Incoming mask is the authority for the shoreline. The graph is a sampling of that mask.
const emit = (phase) => self.postMessage({ phase });
function distanceField(mask, w, h) {
  const n = w * h,
    d = new Float32Array(n).fill(w + h);
  for (let i = 0; i < n; i++) {
    const x = i % w;
    if (
      (x && mask[i - 1] !== mask[i]) ||
      (i >= w && mask[i - w] !== mask[i]) ||
      (x < w - 1 && mask[i + 1] !== mask[i]) ||
      (i < n - w && mask[i + w] !== mask[i])
    )
      d[i] = 0.5;
    else
      d[i] = Math.min(
        d[i],
        x ? d[i - 1] + 1 : 1e6,
        i >= w ? d[i - w] + 1 : 1e6,
        x && i >= w ? d[i - w - 1] + 1.414 : 1e6,
        x < w - 1 && i >= w ? d[i - w + 1] + 1.414 : 1e6,
      );
  }
  for (let i = n - 1; i >= 0; i--) {
    const x = i % w;
    d[i] = Math.min(
      d[i],
      x < w - 1 ? d[i + 1] + 1 : 1e6,
      i < n - w ? d[i + w] + 1 : 1e6,
      x && i < n - w ? d[i + w - 1] + 1.414 : 1e6,
      x < w - 1 && i < n - w ? d[i + w + 1] + 1.414 : 1e6,
    );
  }
  return d;
}
function roughness(seed) {
  const roll = seededRandom(seed + "-relief"),
    v = Float32Array.from({ length: 262144 }, () => roll() * 2 - 1);
  return (x, y) => {
    let X = Math.floor(x),
      Y = Math.floor(y),
      u = x - X,
      t = y - Y;
    u = u * u * (3 - 2 * u);
    t = t * t * (3 - 2 * t);
    let a = (X + Y * 521) & 262143;
    return lerp(lerp(v[a], v[(a + 1) & 262143], u), lerp(v[(a + 521) & 262143], v[(a + 522) & 262143], u), t);
  };
}
// Shared by the full generator and non-destructive layer updates.
// Reuse the completed distance field as union-find storage. Positive
// labels are one-based pixel indices, so water (0) can never be a parent.
// Direct samples and gap filling follow the same four-connected shoreline.
function climateLandIds(mask,w,scratch){
  const id=new Uint32Array(scratch.buffer,scratch.byteOffset,mask.length);
  function root(k){
    while(id[k-1]!==k){
      id[k-1]=id[id[k-1]-1];
      k=id[k-1];
    }
    return k;
  }
  for(let p=0;p<mask.length;p++){
    if(!mask[p]){id[p]=0;continue;}
    const left=p%w?id[p-1]:0,above=p>=w?id[p-w]:0;
    if(!left||!above||left===above){id[p]=left||above||p+1;continue;}
    const a=root(left),b=root(above);
    id[p]=id[Math.max(a,b)-1]=Math.min(a,b);
  }
  // Each parent precedes its children, so one pass resolves all chains.
  for(let p=0;p<mask.length;p++)if(id[p])id[p]=id[id[p]-1];
  return id;
}

function completeClimate(missing,w,h,mask,temperature,rainfall,local){
  if(!missing.length)return null;
  const queue=[];
  // Seed all sides before growing any of them. Otherwise a left-to-right
  // scan can copy one coast through a long gap past a closer valid source.
  const valid=p=>mask[p] && temperature[p]!==-128;
  for(const p of missing){
    const x=p%w;
    if(x&&valid(p-1))queue.push(p-1);
    else if(x<w-1&&valid(p+1))queue.push(p+1);
    else if(valid(p-w))queue.push(p-w);
    else if(valid(p+w))queue.push(p+w);
  }
  function fill(p,source){
    if(mask[p]&&temperature[p]===-128){
      temperature[p]=temperature[source];
      rainfall[p]=rainfall[source];
      queue.push(p);
    }
  }
  for(let i=0;i<queue.length;i++){
    const p=queue[i],x=p%w;
    if(x)fill(p-1,p);
    if(x<w-1)fill(p+1,p);
    fill(p-w,p);fill(p+w,p);
  }

  // A component without samples has no mainland donor. Estimate it from
  // local sea-level climate, never from a nearby island or the far bank.
  const {cfg,routing,dem,layers}=local;
  const {latN,latT}=options.map.geography.coordinates;
  const marineTemp=Temperature.marineProfile(),current=cfg.current/100;
  let estimated=null;
  for(const p of missing)if(temperature[p]===-128){
    const z=routing?routing[p]:dem?(2+dem[p]*80/255)**1.96:0;
    const latitude=latN-(Math.floor(p/w)+.5)*latT/h;
    const sea=marineTemp(latitude);
    const t=sea-z*.0065+cfg.season*Math.sin(latitude*Math.PI/180)*8+current*5;
    temperature[p]=minmax(Math.round(t),-70,48);
    const wet=(layers.wet?.[p]||0)/255,dry=(layers.dry?.[p]||0)/255;
    const marine=5*rainGain(cfg.rain)*rainWarmth(sea)*(1+current*.42);
    rainfall[p]=minmax(Math.round((marine*(1+1.6*wet)+24*wet)*(1-.965*dry)),0,255);
    estimated??=new Uint8Array(Math.ceil(mask.length/8));
    estimated[p>>3]|=1<<(p&7);
  }
  return estimated;
}
function sampleClimate(w,h,mask,scale,z,temperature,rainfall,atHeight,local){
  const missing=[],landId=climateLandIds(mask,w,local.scratch);
  const sampleId=Uint32Array.from(local.pix,p=>landId[p]);
  const {cells,points:xy,spacing,cellsX:cols,cellsY:rows}=grid;
  const step=spacing/scale,inv=1/(spacing*spacing);
  for(let y=0,p=0;y<h;y++)for(let x=0;x<w;x++,p++){
    if(!mask[p])continue;
    const X = (x + 0.5) * scale,
      Y = (y + 0.5) * scale,
      u = Math.min(cols - 1, Math.floor(x / step)),
      v = Math.min(rows - 1, Math.floor(y / step));
    let temp = 0, wt = 0,
      alt = 0, altWt = 0,
      wet = 0;
    for (let l = Math.max(v - 1, 0); l <= Math.min(v + 1, rows - 1); l++)
      for (let i = l * cols + Math.max(0, u - 1), end = l * cols + Math.min(cols - 1, u + 1); i <= end; i++) {
        if (z[i] < 20) continue;
        let a = xy[i],
          s = Math.max(0, 1 - ((a[0] - X) ** 2 + (a[1] - Y) ** 2) * inv * 0.42),
          q = s * s * s;
        if(atHeight){alt+=z[i]*q;altWt+=q;}
        if(sampleId[i]!==landId[p])continue;
        wt += q;
        temp += cells.temp[i]*q; wet += cells.prec[i] * q;
      }
    temperature[p]=wt?Math.round(temp/wt):-128;
    if(!wt)missing.push(p);
    rainfall[p]=wt?Math.min(255,Math.round(wet/wt)):0;
    if(atHeight)atHeight(p,X,Y,altWt?alt/altWt-20:1);
  }
  return completeClimate(missing,w,h,mask,temperature,rainfall,local);
}
function oceanDepth(w,h,mask,ocean,dist,unit,noise,depth){
  for(let y=0,p=0;y<h;y++)for(let x=0;x<w;x++,p++){
    if(mask[p])continue;
    const d=dist[p]*unit;
    let n1 = noise((x * unit) / 108, (y * unit) / 108),
      n2 = noise((x * unit) / 32, (y * unit) / 32),
      n3 = noise((x * unit) / 9, (y * unit) / 9);
    const shelfWidth=32+28*noise(13+x*unit/288,y*unit/288)+13*n1+8*n2;
    const edge = ease3((d-shelfWidth*.42)/Math.max(9,shelfWidth));
    const trench=bell3((d-26-9*n1)/12)*ease3((32-shelfWidth)/20);
    let shelf=ocean[p] ? 55*(1-edge)+29*Math.exp(-d/8)-40*trench+29*n1 : 149+12*Math.exp(-d/11);
    depth[p] = minmax(Math.round(52 + shelf + n1 * 13 + n2 * 5 + n3 * 1.8), 0, 255);
  }
}
function deltaFans(w,h,mask,scale,rivers,depth,elevation,dem,cfg){
  // Shallow nearshore fans at the receiving end of distributaries.
  for (let r of rivers)
    if (r.delta || r.outflow) {
      const [x, y] = r.path.at(-1),
        rad = Math.min(27, 6 + Math.sqrt(r.sediment??0) * 2) / scale;
      for (let v = Math.max(0, Math.floor(y - rad)); v <= Math.min(h - 1, y + rad); v++)
        for (let u = Math.max(0, Math.floor(x - rad)); u <= Math.min(w - 1, x + rad); u++) {
          let j = v * w + u,
            s = Math.max(0, 1 - Math.hypot(u - x, v - y) / rad);
          if (!mask[j]) depth[j] = Math.min(255, depth[j] + Math.round(43 * s));
          else if (!dem && elevation[j] < 30) elevation[j] += Math.round(s * 4 * cfg.sediment/100);
        }
    }
}
function terrainShade(w,h,mask,elevation,unit,noise,shade){
  for(let i=0;i<mask.length;i++){
    if(!mask[i])continue;
    let a = elevation[i],
      dx = ((i%w<w-1 && elevation[i + 1]) || a) - ((i%w && elevation[i - 1]) || a),
      dy = (elevation[i + w] || a) - (elevation[i - w] || a);
    shade[i] = Math.round(
      128 + (32+46*ease3(a/125))*Math.tanh((dx * 0.84 + dy * 0.56) / (8 * unit)) + noise((i % w) * 0.77, Math.floor(i / w) * 0.77) * 4,
    );
  }
}
function makeMap({ w, h, mask, dem, cfg, layers = {}, routing=null, job="full", ecology }) {
  cfg={erosion:12,lakes:0,plates:55,season:0,monsoon:35,current:0,delta:100,bends:110,age:35,margin:55,branches:82,continuity:84,plateau:52,basin:80,runoff:92,bearing:90,sediment:80,...cfg};
  const { points, seed, rain, amplitude, density } = cfg;
  if(routing) dem = routing;
  const size = Math.max(w, h),
    scale = 1800 / size,
    width = w * scale,
    height = h * scale;
  const sample = (x, y) => minmax(Math.floor(x / scale), 0, w - 1) + w * minmax(Math.floor(y / scale), 0, h - 1);
  const {latN,latS}=latitudeBounds(cfg);
  options = {
    map: {
      seed,
      graph: { width, height, points, jitter: 0.78, sampling: "square" },
      units: { height: { exponent: 1.96 } },
      climate: {
        precipitation: rain,
        temperature: { equator: 28, northPole: -26, southPole: -16 },
        winds: [225, 45, 225, 315, 135, 315],
      },
      geography: { coordinates: { latN, latS, latT: latN-latS } },
    },
    generation: { resolveDepressionsSteps: 160, lakeElevationLimit: 18 },
  };
  MIN_FLUX_TO_FORM_RIVER = Math.round(88 * (points/50000)**.74 * 100 / density);
  warnings = [];
  pack = {};
  emit("构建 Voronoi 网格");
  Grid.prepare();
  const dist = distanceField(mask, w, h),
    noise = roughness(seed),
    { cells, points: xy, spacing } = grid;
  let pix = xy.map(([x, y]) => sample(x, y)),
    land = xy.map((_, i) => i).filter((i) => mask[pix[i]]);
  if (land.length < 6 || land.length > xy.length - 3)
    throw Error("网格中的海洋或陆地过少，请检查海陆识别或提高网格精度。");
  emit("计算地势与分水岭");
  const ocean = oceanMask(mask,w,h);
  const seaDist = distanceField(ocean,w,h);
  for (let i of cells.i) {
    const p = pix[i];
    cells.h[i] = !mask[p] ? Math.max(1,19-Math.round(dist[p]*scale*.18))
      : routing ? minmax(Math.round(routing[p]**(1/1.96)+18),20,98) : dem ? Math.round(20 + dem[p]*.29) : 20;
  }
  const fields = sampleLayers(layers,pix,w,h,spacing/scale);
  const changed = Object.keys(layers).some(k=>!["wet","dry"].includes(k));
  if (!dem) {
    emit("计算造山带、古陆与河谷平原");
    buildProvinces(cfg,land,noise,pix,seaDist,scale,fields);
  }
  applyFaults(fields,cfg,noise);
  if(changed)applyLayers(fields,noise);
  const climate=()=>{
    seasonalClimate(cfg,fields,pix,seaDist,scale);
    regionalRain(cfg,fields,pix,seaDist,scale,noise);
  };
  climate();
  // Sampling is the final consumer of dist in each path.
  const sampling={cfg,routing,dem,layers,pix,scratch:dist};
  if(job==="weather"){
    // Read the fixed heights, then stop before erosion, basin creation and routing.
    const temperature=new Int8Array(w*h),rainfall=new Uint8Array(w*h);
    const rainEstimated=sampleClimate(w,h,mask,scale,cells.h,temperature,rainfall,null,sampling);
    return {temperature,rainfall,rainEstimated};
  }
  if (!dem && cfg.erosion) {
    emit("计算径流侵蚀与坡面沉积");
    erodeGrid(cfg.erosion, fields, cfg.sediment/100);
  }
  const created = !dem && cfg.lakes ? basins(cfg, pix, dist, scale, w, h, mask, fields) : 0;
  if (created) dist.set(distanceField(mask, w, h));
  Features.markupGrid();
  if (created || cfg.erosion) climate();
  emit("汇集降水与计算支流");
  Pack.generate();
  Features.markupPack();
  const pc = pack.cells;
  // Fill isolated interior pits from their lowest spill point before FMG's iterative lake solver.
  fillPits(pc);
  prepareGuides(fields);
  Rivers.generate(false);
  const z = new Float32Array(cells.h), temperature = new Int8Array(w*h);
  for (let i of pc.i)
    if (pc.h[i] >= 20) {
      let j = pc.g[i];
      if (!dem || changed) z[j] = pc.h[i];
    }
  const rivers = pack.rivers.map((r) => {
    const course = Rivers.getCourse(r.cells);
    let path = course.points.map(([x, y]) => [rn(x / scale, 2), rn(y / scale, 2)]);
    const end = r.cells.at(-1),
      sink = end < 0 ? "edge" : pc.h[end] >= 20 ? "tributary" : pack.features[pc.f[end]].type;
    // Extend approximate grid mouths until the first water pixel if they fall just short.
    if (end >= 0 && pc.h[end] < 20) {
      let [x, y] = path.at(-1),
        p = sample(x * scale, y * scale);
      if (mask[p]) {
        let best = Infinity,
          b;
        for (let a = 0; a < 32; a++)
          for (let t = 1; t <= (2 * spacing) / scale; t++) {
            let u = x + Math.cos((a * Math.PI) / 16) * t,
              v = y + Math.sin((a * Math.PI) / 16) * t;
            if (!mask[sample(u * scale, v * scale)] && t < best) {
              best = t;
              b = [rn(u, 2), rn(v, 2)];
              break;
            }
          }
        if (b) path.push(b);
      }
    }

    const flux = flowProfile(r, path, course.anchorIndices, pc);
    let drop = pc.h[r.cells[Math.max(0, r.cells.length - 6)]] - pc.h[r.mouth];
    let guided = !!guidedFlow && r.cells.some((i) => guidedFlow[i]);
    const { mobility, sediment } = channelSediment(r, pc, course.anchorIndices, path.length);
    const joins = course.anchorIndices.filter((k, j) => pc.conf[r.cells[j]] > 0 || pc.r[r.cells[j]] !== r.i);
    if (!guided && cfg.bends)
      for (let k = 1; k < path.length - 1; k++) {
        if (joins.includes(k)) continue;
        let [a, b] = path[k - 1],
          [x, y] = path[k],
          [u, v] = path[k + 1],
          len = Math.hypot(u - a, v - b) || 1;
        let diff = flux[k] / Math.max(1, r.discharge);
        let m =
          ((cfg.bends / 100) *
            (0.27 + 0.73 * diff) *
            mobility[k] *
            Math.min(1, (len * scale) / 8) *
            Math.sin(k * 0.94 + r.i * 1.83) *
            Math.min(1, 9 / (1 + Math.max(0, drop)))) /
          scale;
        let X = x - ((v - b) * m) / len,
          Y = y + ((u - a) * m) / len;
        if (mask[sample(X * scale, Y * scale)]) path[k] = [rn(X, 2), rn(Y, 2)];
      }
    // Keep confluences and end points fixed when relaxing kinks.
    const pinned = new Set(joins);
    for (let pass = 0; pass < 2; pass++) {
      const p = path.slice();
      for (let j = 1; j < p.length - 1; j++) {
        if (pinned.has(j)) continue;
        const [a, b] = p[j - 1],
          [x, y] = p[j],
          [u, v] = p[j + 1];
        const turn =
          ((x - a) * (u - x) + (y - b) * (v - y)) / (Math.hypot(x - a, y - b) * Math.hypot(u - x, v - y) || 1);
        const k = turn < 0.05 ? 0.28 : turn < 0.65 ? 0.18 : 0.085;
        const X = x + k * (a + u - 2 * x),
          Y = y + k * (b + v - 2 * y);
        if (mask[sample(X * scale, Y * scale)]) path[j] = [rn(X, 2), rn(Y, 2)];
      }
    }
    return { id: r.i, parent: r.parent, discharge: r.discharge, sink, path, flux, drop, guided, sediment };
  });
  const deltas = cfg.delta ? addDeltas(rivers, mask, w, h, scale, cfg.delta) : 0;
  emit("绘制地形与海岸");
  let n = w * h,
    meters = new Float32Array(n), elevation = new Uint8Array(n),
    rainfall = new Uint8Array(n),
    shade = new Uint8Array(n),
    depth = new Uint8Array(n);
  const unit = 1800 / size;
  oceanDepth(w,h,mask,ocean,dist,unit,noise,depth);
  const rainEstimated=sampleClimate(w,h,mask,scale,z,temperature,rainfall,(p,X,Y,height)=>{
    let grain =
        noise(X / 15, Y / 15) * 0.073 +
        noise(X / 7, Y / 7) * 0.054 +
        noise(X / 3, Y / 3) * 0.036 +
        noise(X / 1.4, Y / 1.4) * 0.018;
    const mountain = ease3((height-8)/38);
    grain *= (.028+mountain*(.68-cfg.age*.004));
    const shore = seaDist[p]*unit;
    let a = routing ? minmax((routing[p]**(1/1.96)-2)/80,0,1) : dem
      ? changed
        ? minmax(dem[p] / 255 + (height - dem[p] * 0.29) / 80, 0, 1)
        : dem[p] / 255
      : (height * (1 + grain) * (.64 + .36 * Math.min(1,shore/(spacing*.76)))) / 80;
    elevation[p] = dem ? Math.max(1,Math.round(a*255)) : minmax(1 + Math.round(a * 254), 1, 255);
    // Retain sub-byte relief even when deriving 8-bit scratch fields.
    meters[p] = routing ? routing[p] : (dem ? elevation[p] : minmax(1 + a * 254,1,255));
  },sampling);

  const before = elevation.slice();
  if(!dem)ravines(elevation,w,h,scale,cfg);
  if(!dem)incise(elevation,rivers,w,h,scale,cfg);
  deltaFans(w,h,mask,scale,rivers,depth,elevation,dem,cfg);
  for (let i = 0; i < n; i++) {
    if (!mask[i]) continue;
    if(!routing)meters[i]=(2+minmax(meters[i]+elevation[i]-before[i],1,255)*80/255)**1.96;
  }
  terrainShade(w,h,mask,elevation,unit,noise,shade);
  let lakes = pack.features.filter((f) => f.type === "lake").length;
  const result = {
    w,
    h,
    meters, temperature,
    created,
    deltas,
    mask,
    elevation,
    shade,
    depth,
    rainfall,rainEstimated,
    rivers,
    lakes,
    gridCount: xy.length,
    warnings,
  };
  if(job!=="region" && job!=="preview") Object.assign(result,buildEcology({...result,climate:cfg,ecology}));
  return result;
}
function fillPits(c, epsilon = 0) {
  let seen = new Uint8Array(c.i.length),
    heap = [];
  function push(i) {
    let k = heap.length;
    while (k > 0) {
      let p = (k - 1) >> 1;
      if (c.h[heap[p]] <= c.h[i]) break;
      heap[k] = heap[p];
      k = p;
    }
    heap[k] = i;
    seen[i] = 1;
  }
  for (let i of c.i) if (c.h[i] >= 20 && (c.b[i] || c.t[i] === 1)) push(i);
  while (heap.length) {
    let i = heap[0],
      v = heap.pop(),
      k = 0;
    if (heap.length) {
      for (;;) {
        let l = k * 2 + 1;
        if (l >= heap.length) break;
        if (l + 1 < heap.length && c.h[heap[l + 1]] < c.h[heap[l]]) l++;
        if (c.h[v] <= c.h[heap[l]]) break;
        heap[k] = heap[l];
        k = l;
      }
      heap[k] = v;
    }
    for (let j of c.c[i])
      if (!seen[j] && c.h[j] >= 20) {
        c.h[j] = Math.max(c.h[i] + epsilon, c.h[j]);
        push(j);
      }
  }
}
// When FMG cannot settle a complex chain of lakes, give all land cells
// a strictly decreasing spill route to a coast and keep lakes as terminal sinks.
const fmgResolve = Rivers.resolveDepressions.bind(Rivers);
Rivers.resolveDepressions = function (heights) {
  const start = warnings.length;
  const lakes = pack.features.filter((f) => f.type === "lake").map((f) => [f, f.height]);
  fmgResolve(heights);
  if (!warnings.slice(start).some((w) => w.startsWith("Unresolved depressions"))) return;
  warnings = warnings.filter((w, i) => i < start || !w.startsWith("Unresolved depressions"));
  warnings.push("terminal-lakes");
  for (const [lake, height] of lakes) {
    lake.closed = true;
    lake.height = height;
  }
  const pc = pack.cells;
  const h = Float64Array.from(pc.h);
  fillPits({ ...pc, h }, 0.0001);
  for (let i = 0; i < h.length; i++) heights[i] = h[i];
};
self.onmessage = ({ data }) => {
  try {
    if(data.job==="divide"){const basin=delineate(data);self.postMessage({basin},[basin.buffer]);return;}
    if(data.job==="eco"){
      const result=buildEcology(data);
      self.postMessage({result},[result.biome.buffer,result.habitat.buffer]);return;
    }
    const r = makeMap(data);
    if (data.job==="preview") {
      const plate = terrainPlate(r,data.fixed);
      self.postMessage({plate},[plate.rgba.buffer]);
      return;
    }
    self.postMessage(
      { result: r },
      [r.meters,r.elevation, r.temperature, r.shade, r.depth, r.biome,r.rainfall,r.rainEstimated,r.habitat].filter(Boolean).map((a) => a.buffer),
    );
  } catch (e) {
    self.postMessage({ error: e.message, debug: e.stack });
  }
};
