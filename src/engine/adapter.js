// Worker-local adapters. The FMG modules reset Math.random in each stage.
let grid,
  pack,
  options,
  warnings = [];
const Alea = seededRandom;
const log = { debug: {}, time() {}, timeEnd() {}, warn: (m) => warnings.push(m), error: (m) => warnings.push(m) };
const sum = (a) => a.reduce((s, v) => s + v, 0),
  mean = (a) => (a.length ? sum(a) / a.length : undefined);
function min(a, f = (x) => x) {
  let m = Infinity;
  for (let v of a) {
    let t = f(v);
    if (t < m) m = t;
  }
  return m === Infinity ? undefined : m;
}
function leastIndex(a, f) {
  if (!a.length) return;
  let k = 0;
  for (let i = 1; i < a.length; i++) if (f(a[i], a[k]) < 0) k = i;
  return k;
}
function range(a, b, d) {
  let r = [];
  for (let i = a; i < b; i += d) r.push(i);
  return r;
}
function polygonArea(p) {
  let s = 0,
    j = p.length - 1;
  for (let i = 0; i < p.length; j = i++) s += p[j][1] * p[i][0] - p[j][0] * p[i][1];
  return s / 2;
}
function clipPoly(points, w, h) {
  for (let [k, a, s] of [
    [0, 0, 1],
    [1, 0, 1],
    [0, w, -1],
    [1, h, -1],
  ]) {
    let out = [],
      p = points.at(-1);
    for (let q of points) {
      let inP = (p[k] - a) * s >= 0,
        inQ = (q[k] - a) * s >= 0;
      if (inP !== inQ) {
        let r = [0, 0];
        r[k] = a;
        r[1 - k] = lerp(p[1 - k], q[1 - k], (a - p[k]) / (q[k] - p[k]));
        out.push(r);
      }
      if (inQ) out.push(q);
      p = q;
    }
    points = out;
  }
  return points;
}
