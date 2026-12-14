// Relief 3: landform, sediment and climate passes on the original FMG grid.
let guidedFlow, guideTips, guideSources;
function sampleLayers(layers, pix, w, h, step) {
  const fields = {};
  for (const [name, data] of Object.entries(layers)) {
    const a = (fields[name] = new Float32Array(pix.length));
    const R = Math.max(1, Math.ceil(step * (name === "river" ? 0.68 : 1.45)));
    for (let i = 0; i < pix.length; i++) {
      const x = pix[i] % w,
        y = (pix[i] / w) | 0;
      let val = 0;
      for (let v = Math.max(0, y - R); v <= Math.min(h - 1, y + R); v++)
        for (let u = Math.max(0, x - R); u <= Math.min(w - 1, x + R); u++) {
          const strength = data[v * w + u];
          if (!strength) continue;
          const d = ((x - u) ** 2 + (y - v) ** 2) / (R * R);
          if (d <= 1) val = Math.max(val, strength * (name === "river" ? 1 : 1 - d));
        }
      a[i] = val / 255;
    }
  }
  return fields;
}
function applyLayers(fields, noise) {
  const { cells, points } = grid;
  for (let i of cells.i) {
    let z = cells.h[i];
    if (z < 20) continue;
    const [x, y] = points[i],
      n = noise(x / 43, y / 43),
      m = noise(y / 18, x / 18);
    let a = fields.high?.[i] || 0,
      b = fields.low?.[i] || 0,
      r = fields.ridge?.[i] || 0,
      f = fields.river?.[i] || 0;
    z = lerp(z, Math.max(z, 60 + 3 * n + 2 * m), a);
    z = lerp(z, Math.min(z, 24 + 2 * n + m), b);
    z += r * (41 + 10 * n + 7 * m);
    if (f) z = lerp(z, 21 + (z - 20) * 0.14, Math.min(1, f * 1.4));
    cells.h[i] = minmax(Math.round(z), 20, 97);
  }
}
function seasonalClimate(cfg, fields, pix, dist, scale) {
  Temperature.generate();
  Precipitation.generate();
  const { cells, points, cellsX: cols, cellsY: rows } = grid;
  const {latN,latT}=options.map.geography.coordinates;
  const season = Number(cfg.season) || 0,
    current = (cfg.current || 0) / 100,
    wind = (cfg.monsoon || 0) / 100;
  const base = cells.prec,
    summer = new Float32Array(base.length),
    winter = new Float32Array(base.length);
  for (let s of [1, -1]) {
    let values = s === 1 ? summer : winter;
    for (let row = 0; row < rows; row++) {
      const lat = latN - (latT * row) / rows,
        humid = (lat >= 0 ? 1 : -1) * s;
      let dx = humid > 0 ? 1 : -1;
      let air = 4;
      for (let x = 0; x < cols; x++) {
        let i = row * cols + (dx > 0 ? x : cols - x - 1),
          z = cells.h[i],
          d = dist[pix[i]] * scale;
        if (z < 20) {
          air = Math.min(95, air + 12 * (1 + current * 0.45));
          values[i] = base[i];
          continue;
        }
        let rise = x ? Math.max(0, z - Math.max(20, cells.h[i - dx])) : 0;
        let drop = Math.min(air, air * (0.055 + rise * 0.019));
        air -= drop;
        const moisture = 1 + current * 0.42 * Math.exp(-d / 125);
        values[i] = Math.max(0, (base[i] * (1 - 0.27 * wind) + wind * drop * (humid > 0 ? 2.15 : 0.6)) * moisture);
      }
    }
  }
  for (let i of cells.i) {
    if (cells.h[i] < 20) continue;
    const latitude = latN - (latT * ((i / cols) | 0)) / rows,
      sea = Math.exp((-dist[pix[i]] * scale) / 125);
    const wet = fields.wet?.[i] || 0,
      dry = fields.dry?.[i] || 0;
    let rain = season === 1 ? summer[i] : season === -1 ? winter[i] : (summer[i] + winter[i]) * 0.5;
    cells.prec[i] = minmax(Math.round((rain * (1 + wet * 1.6) + wet * 24) * (1 - 0.965 * dry)), 0, 255);
    cells.temp[i] = minmax(
      Math.round(cells.temp[i] + season * Math.sin((latitude * Math.PI) / 180) * (19 - 11 * sea) + current * sea * 5),
      -70,
      48,
    );
  }
}
// Route a small amount of runoff each pass. Loose sediment settles where transport capacity drops.
function erodeGrid(rounds, fields, sediment) {
  const c = grid.cells,
    n = c.h.length,
    z = Float32Array.from(c.h),
    delta = new Float32Array(n),
    flux = new Float32Array(n),
    load = new Float32Array(n);
  const land = c.i.filter((i) => z[i] >= 20);
  const spill = new Float32Array(n), outlets = Uint8Array.from(c.i, i => c.c[i].some(j=>z[j]<20)?1:0);
  for (let time = 0; time < rounds; time++) {
    delta.fill(0);
    load.fill(0);
    for (let i of land) flux[i] = 0.12 + c.prec[i] / 12;
    spill.set(z); fillPits({...c, t:outlets,h:spill},.002);
    land.sort((a,b)=>spill[b]-spill[a]);
    for (let i of land) {
      let j = i;
      for (let k of c.c[i]) if (spill[k] < spill[j]) j = k;
      if (i === j) {
        delta[i] += load[i] * 0.33 * sediment;
        continue;
      }
      const dh = z[i] - Math.max(19, z[j]),
        cap = Math.sqrt(flux[i]) * Math.sqrt(Math.max(0, dh)) * 0.21;
      let cut = minmax((cap - load[i]) * 0.31, -0.48, Math.max(0, Math.min(0.82, dh * 0.18)));
      const slide = Math.max(0, dh - 8) * 0.024;
      if (cut < 0) cut *= sediment;
      delta[i] -= cut + slide;
      if (z[j] >= 20) {
        delta[j] += slide;
        load[j] += Math.max(0, load[i] + cut) * Math.min(1, 0.58 + sediment * 0.42);
        flux[j] += flux[i] * 0.93;
      }
    }
    for (let i of land) z[i] = minmax(z[i] + delta[i] * (fields.river?.[i] ? 0.2 : 1), 20, 97);
  }
  for (let i of land) c.h[i] = Math.round(z[i]);
}
// Select connected depressions by depth, catchment moisture and capacity, then rasterize their footprint.
function basins(cfg, pix, dist, scale, w, h, mask, fields) {
  const c = grid.cells,
    spill = Float32Array.from(c.h),
    t = new Int8Array(c.h.length);
  for (let i of c.i) if (c.h[i] >= 20 && c.c[i].some((j) => c.h[j] < 20)) t[i] = 1;
  fillPits({ ...c, h: spill, t });
  const visited = new Uint8Array(t.length),
    regions = [];
  const valid = (i) =>
    !visited[i] &&
    c.h[i] >= 20 &&
    spill[i] - c.h[i] >= 1 &&
    !fields.river?.[i] &&
    dist[pix[i]] * scale > grid.spacing * 3;
  for (let i of c.i) {
    if (!valid(i)) continue;
    const list = [i];
    visited[i] = 1;
    let volume = 0,
      max = 0,
      rain = 0;
    for (let j of list) {
      let d = spill[j] - c.h[j];
      volume += d;
      max = Math.max(max, d);
      rain += c.prec[j];
      for (let k of c.c[j])
        if (valid(k)) {
          visited[k] = 1;
          list.push(k);
        }
    }
    if (max >= 2 && list.length >= 3 && rain > 0)
      regions.push({ list, volume, max, score: volume * (1 + (rain / list.length) * 0.13) });
  }
  regions.sort((a, b) => b.score - a.score);
  let added = 0;
  const R = grid.spacing / scale;
  for (const { list, max } of regions.slice(0, cfg.lakes)) {
    const core = list.filter((i) => spill[i] - c.h[i] >= max * 0.46);
    if (!core.length) continue;
    added++;
    for (let i of core) {
      c.h[i] = 16;
      const [x, y] = grid.points[i].map((v) => v / scale);
      const radius = R * (0.55 + 0.38 * Math.min(1, core.length / 8));
      for (let v = Math.max(0, Math.floor(y - radius)); v <= Math.min(h - 1, y + radius); v++)
        for (let u = Math.max(0, Math.floor(x - radius)); u <= Math.min(w - 1, x + radius); u++) {
          if ((u - x) ** 2 + (v - y) ** 2 < radius * radius) mask[v * w + u] = 0;
        }
    }
  }
  for (let i of c.i) if (!mask[pix[i]] && c.h[i] >= 20) c.h[i] = 17;
  return added;
}
// Each connected river guide is routed to its lowest available outlet, with the sea taking precedence.
function routeGuides(h) {
  if (!guidedFlow) return;
  const c = pack.cells,
    hit = guidedFlow,
    seen = new Uint8Array(h.length);
  guideTips = new Map();
  guideSources = new Set();
  for (let i of c.i) {
    if (!hit[i] || seen[i] || h[i] < 20) continue;
    let group = [i],
      root = i,
      score = Infinity;
    seen[i] = 1;
    for (let j of group) {
      const s = (c.t[j] === 1 ? -1000 : c.b[j] ? -100 : 0) + h[j];
      if (s < score) {
        score = s;
        root = j;
      }
      for (let k of c.c[j])
        if (hit[k] && !seen[k] && h[k] >= 20) {
          group.push(k);
          seen[k] = 1;
        }
    }
    if (group.length < 2) continue;
    let q = [root],
      done = new Set(q);
    for (let j of q) {
      for (let k of c.c[j])
        if (hit[k] && h[k] >= 20 && !done.has(k)) {
          done.add(k);
          q.push(k);
          guideTips.set(k, j);
          h[k] = Math.max(h[j] + 0.015, Math.min(h[k], h[j] + 0.46));
        }
    }
    guideSources.add(q.at(-1));
  }
}
function prepareGuides(fields) {
  guideTips = null;
  guidedFlow = null;
  if (!fields.river) return;
  const c = pack.cells;
  guidedFlow = Uint8Array.from(c.g, (j) => (fields.river[j] > 0.07 ? 1 : 0));
}
function flowProfile(r, points, indices, pc) {
  const flux = new Array(points.length).fill(0);
  let prev = 0;
  for (let j = 0; j < indices.length; j++) {
    const cell = r.cells[j],
      v = j === indices.length - 1 ? r.discharge : pc.fl[cell] || 0;
    const next = Math.max(prev, Math.min(r.discharge, v));
    let a = indices[j - 1] ?? 0,
      b = indices[j];
    for (let k = a; k <= b; k++) flux[k] = lerp(prev, next, b === a ? 1 : (k - a) / (b - a));
    prev = next;
  }
  for (let k = indices.at(-1); k < flux.length; k++) flux[k] = prev;
  return flux;
}
// Transport capacity is greater on steep, fast reaches. Retained sediment
// accumulates where gradients flatten. The river mask never expands the original coast.
function channelSediment(r, pc, anchors, n) {
  const mobility = new Float32Array(n);
  let load = 0,
    deposition = 0;
  for (let i = 0; i < r.cells.length - 1; i++) {
    const a = r.cells[i],
      b = r.cells[i + 1],
      q = Math.min(r.discharge, pc.fl[a] || 0);
    const s = Math.max(0, pc.h[a] - Math.max(20, pc.h[b] || 20));
    const velocity = Math.pow(1 + s, 0.41) * Math.pow(1 + q / 200, 0.14);
    const capacity = Math.sqrt(q) * velocity * 0.22;
    const trapped = Math.max(0, load - capacity) * 0.42;
    load += Math.max(0, capacity - load) * 0.25 - trapped;
    if (i >= r.cells.length - 7) deposition += trapped;
    for (let k = anchors[i]; k < anchors[i + 1]; k++)
      mobility[k] = minmax((1 + 0.23 * Math.log1p(load)) / (0.5 + velocity * 0.64), 0.26, 1.36);
  }
  return { mobility, sediment: rn(deposition + load * 0.8, 3) };
}
function addDeltas(rivers, mask, w, h, scale, amount) {
  let out = [],
    next = Math.max(0, ...rivers.map((r) => r.id)) + 1;
  const land = (x, y) => x >= 0 && y >= 0 && x < w && y < h && mask[(y | 0) * w + (x | 0)];
  // Avoid distributaries crossing an existing bank or another branch.
  const near=new Uint8Array(mask.length);
  function register(path) {
    for(let k=1;k<path.length;k++){
      const [x,y]=path[k-1], [a,b]=path[k];
      const n=Math.ceil(Math.hypot(a-x,b-y)*1.5);
      for(let j=0;j<=n;j++){
        const X=Math.round(lerp(x,a,j/(n||1))),Y=Math.round(lerp(y,b,j/(n||1)));
        for(let t=Math.max(0,Y-1);t<=Math.min(h-1,Y+1);t++)for(let s=Math.max(0,X-1);s<=Math.min(w-1,X+1);s++)
          near[t*w+s]=1;
      }
    }
  }
  rivers.forEach(r=>register(r.path));
  for (let r of rivers) {
    const n = r.path.length;
    if (r.sink !== "ocean" || r.discharge * (0.8 + Math.min(0.47, r.sediment / 100)) < (1150 * 100) / amount || n < 12)
      continue;
    const origin = n - 1 - Math.min(11, Math.max(4, n >> 3)),
      [x, y] = r.path[origin],
      [u, v] = r.path.at(-1);
    const dist = Math.hypot(u - x, v - y),
      slope = r.drop || 0;
    if (dist * scale < 9 || !land(x, y) || slope > 12) continue;
    const angle = Math.atan2(v - y, u - x);
    for (let side of [-1, 1]) {
      let candidate = null;
      for (let deg of [32, 46, 23, 60]) {
        let a = angle + (side * deg * Math.PI) / 180,
          p = [[x, y]];
        for (let k = 1; k <= 32; k++) {
          const t = k / 16,
            L = t * dist,
            dir = a + 0.08 * Math.sin(t * 6) * side;
          let X = x + L * Math.cos(dir),
            Y = y + L * Math.sin(dir);
          p.push([rn(X, 2), rn(Y, 2)]);
          if (k>3 && near[Math.round(Y)*w+Math.round(X)])break;
          if (!land(X, Y)) {
            if (k >= 8 && X > 0 && Y > 0 && X < w && Y < h && Math.hypot(X - u, Y - v) > 0.38 * dist) candidate = p;
            break;
          }
        }
        if (candidate) break;
      }
      if (!candidate) continue;
      register(candidate);
      const flow = r.discharge * 0.22;
      r.outflow = (r.outflow ?? r.discharge) - flow;
      out.push({
        id: next++,
        parent: r.id,
        discharge: flow,
        sink: "delta",
        path: candidate,
        flux: candidate.map(() => flow),
        sediment: r.sediment * 0.22,
        delta: true,
      });
      if (r.discharge < 1800) break;
    }
  }
  rivers.push(...out);
  return out.length;
}
