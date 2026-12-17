// Sample a smooth centreline, then construct a closed ribbon with independently offset banks.
// SVG and Canvas share this exact outline and a land-only clip.
function widths(r) {
  const path = r.path,
    n = path.length,
    flow = r.flux;
  const total = Math.max(r.discharge, 1),
    distance = [0];
  for (let i = 1; i < n; i++)
    distance.push(distance[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  const mouth =
    ((((0.83 + Math.min(5.6, Math.pow((r.outflow ?? total) / 196, 0.45))) * Math.max(w, h)) / 1800) *
      Number($("weight").value)*(r.factor??1)) /
    100;
  const contrast = +$("taper").value / 100;
  let previous = 0;
  const widths = path.map((_, i) => {
    const t = distance[i] / (distance[n - 1] || 1);
    const minFlow = flow[0],
      frac = clamp((flow[i] - minFlow) / Math.max(1, total - minFlow), 0, 1);
    let growth = 0.12 + 0.52 * Math.pow(t, 0.8) + 0.36 * Math.sqrt(frac);
    if (r.sink === "ocean") growth *= 1 + 0.19 * Math.pow(t, 7);
    if (r.delta) growth = 0.76 + 0.26 * t;
    if (i === 0 && !r.delta) growth *= 0.5;
    previous = Math.max(previous, mouth * (1 - contrast + contrast * growth));
    return previous;
  });
  // Soften the jump across confluences without changing the source and outlet.
  for (let pass = 0; pass < 2; pass++) {
    const a = widths.slice();
    for (let i = 1; i < n - 1; i++) widths[i] = 0.5 * a[i] + 0.25 * (a[i - 1] + a[i + 1]);
  }
  return widths;
}
function riverCenterline(r,z=null) {
  const p=r.path,q=[];
  if(p.length<2)return q;
  for (let j = 1; j < p.length; j++) {
    let a = p[j - 2] || p[0],
      b = p[j - 1],
      c = p[j],
      d = p[j + 1] || c;
    const count = clamp(Math.ceil((Math.hypot(b[0] - c[0], b[1] - c[1]) * 1800) / Math.max(w, h) / 1.6), 3, 14);
    for (let k = 0; k < count; k++) {
      let t = k / count,
        m = 1 - t;
      let xy = [0, 1].map(
        (i) =>
          b[i] * m * m * m +
          3 * (b[i] + 0.145 * (c[i] - a[i])) * m * m * t +
          3 * (c[i] - 0.145 * (d[i] - b[i])) * m * t * t +
          c[i] * t * t * t,
      );
      q.push(z?[...xy,(z[j-1]*m+z[j]*t)*.5]:xy);
    }
  }
  q.push(z?[...p.at(-1),z.at(-1)*.5]:p.at(-1));
  return q;
}
function ribbon(r) {
  const q=riverCenterline(r,widths(r)),L=[],R=[];
  if(!q.length)return "";
  for (let i = 0; i < q.length; i++) {
    const [x, y, rad] = q[i],
      a = q[Math.max(0, i - 2)],
      b = q[Math.min(q.length - 1, i + 2)];
    let dx = b[0] - a[0],
      dy = b[1] - a[1],
      dist = Math.hypot(dx, dy) || 1;
    const vx = (dy * rad) / dist,
      vy = (-dx * rad) / dist;
    L.push((x + vx).toFixed(3) + " " + (y + vy).toFixed(3));
    R.push((x - vx).toFixed(3) + " " + (y - vy).toFixed(3));
  }
  const end = q.at(-1),
    start = q[0];
  const cap = (t) => Math.max(0.001, t[2]).toFixed(3);
  return (
    "M" +
    L.join("L") +
    "A" +
    cap(end) +
    " " +
    cap(end) +
    " 0 0 1 " +
    R.reverse().join("L") +
    "A" +
    cap(start) +
    " " +
    cap(start) +
    " 0 0 1 " +
    L[0] +
    "Z"
  );
}
function riverColor() {
  return tab === "rain" ? "#16486b" : "#146698";
}
function drawLines() {
  if(model&&tab==="topo" && $("topoMode").value==="vector"){
    previewVector();
    if(!svgBox.hidden)return;
  }
  const c = ctx(lines);
  c.clearRect(0, 0, w, h);
  lines.hidden = !$("streams").checked || tab === "mask";
  if (!model) return;
  if(tab==="political"&&districts.water())return;
  c.fillStyle = riverColor();
  for (let r of model.rivers) c.fill(new Path2D(ribbon(r)));
  c.globalCompositeOperation = "destination-in";
  c.drawImage(overlay, 0, 0);
  c.globalCompositeOperation = "source-over";

}
function riverSVG() {
  const paths = model.rivers
    .map((r) => {
      const z = widths(r);
      return (
        '<path id="river-' +
        r.id +
        '" data-parent="' +
        r.parent +
        '" data-flux="' +
        (r.outflow ?? r.discharge) +
        '" data-source-width="' +
        z[0].toFixed(3) +
        '" data-mouth-width="' +
        z.at(-1).toFixed(3) +
        '" data-outlet="' +
        r.sink +
        '" d="' +
        ribbon(r) +
        '"/>'
      );
    })
    .join("\n");
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    w +
    '" height="' +
    h +
    '" viewBox="0 0 ' +
    w +
    " " +
    h +
    '"><defs><clipPath id="land"><path d="' +
    coastlineClip() +
    '"/></clipPath></defs><g clip-path="url(#land)" fill="' +
    riverColor() +
    '">' +
    paths +
    "</g></svg>"
  );
}
