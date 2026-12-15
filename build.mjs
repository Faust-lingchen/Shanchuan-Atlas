import fs from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL(".", import.meta.url)));
const read = (p) => fs.readFileSync(p, "utf8").replace(/\r/g, "");
fs.mkdirSync("dist", {recursive: true});
const enginePart = n => read("src/engine/"+n+".js");
const uiPart = n => read("src/ui/"+n+".js");
const license =
  "Azgaar / Fantasy-Map-Generator · 65c74ff299b54c144b6aa0b4d66ac37285fd8abc\n" +
  read("vendor/FMG/LICENSE") +
  "\nDelaunator 4.0.1\n" +
  read("vendor/delaunator/LICENSE");
const mods = [
  "number-utils",
  "height-utils",
  "array-utils",
  "probability-utils",
  "path-utils",
  "grid-generator",
  "pack-generator",
  "lattice",
  "voronoi",
  "features-generator",
  "lakes",
  "temperature-generator",
  "precipitation-generator",
  "river-generator",
  "biomes-generator",

];
function bundle(n) {
  let t = read("vendor/FMG/" + n + ".ts");
  // Include the model methods needed for generation, omit editor and style services.
  function cut(a, b) {
    const i = t.indexOf(a),
      j = t.indexOf(b, i + 1);
    if (i < 0 || j < 0) throw Error(n + " " + a + " " + b);
    t = t.slice(0, i) + t.slice(j);
  }
  if (n === "path-utils")
    t =
      t.slice(
        t.indexOf("export const connectVertices"),
        t.indexOf("\n};", t.indexOf("export const connectVertices")) + 3,
      ) +
      "\n" +
      t.slice(t.indexOf("const WATER_MEANDER_SCALE"), t.indexOf("export function wavyDash"));
  if (n === "features-generator") cut("  rename(", "\n}\n");
  if (n === "grid-generator") cut("  addDeepDepressionLakes(", "\n}\n");
  if (n === "pack-generator") cut("  markChanged(", "  getPolygon(");
  if (n === "biomes-generator") cut("  rename(", "  getId(");
  if (n === "lakes") cut("  ensureLakeGroupStyles(", "  cleanupLakeData");
  if (n === "heightmap-generator") cut("  addStep(", "  getHeights()");
  if (n === "river-generator") {
    cut("  private lineGen", "  generate(allowErosion");
    cut("  private mergeLocked", "  alterHeights()");
    cut("  getCrossing(", "  getSourceWidth(");
    cut("  getRiverPath(", "  private getDefaultWidthFactor(");
    cut("  rename(", "\n}\n");
    t = t
      .replace(/^    if \(locked.length\) this\..*$/gm, "")
      .replace(
        "this.resolveDepressions(h);\n    drainWater();",
        "this.resolveDepressions(h);routeGuides(h);\n    drainWater();",
      )
      .replace(
        "if (h[i] <= h[min]) continue;",
        "if(guideTips?.has(i)){min=guideTips.get(i);if(guideSources.has(i))cells.fl[i]=Math.max(cells.fl[i],MIN_FLUX_TO_FORM_RIVER+4)} if (h[i] <= h[min]) continue;",
      )
      .replace("progress.length > 5 && sum(progress) > 0", "iteration >= maxIterations - 1 && sum(progress) > 0")
      .replace("const MIN_FLUX_TO_FORM_RIVER = 30", "let MIN_FLUX_TO_FORM_RIVER = 30")
      .replace("cells.fl = new Uint16Array", "cells.fl = new Float64Array")
      .replace("cells.conf = new Uint16Array", "cells.conf = new Float64Array")
      .replaceAll("new Uint16Array(cells.i.length)", "new Uint32Array(cells.i.length)");
  }
  if (n === "probability-utils") cut("export const gauss", "export const Pint");
  return (
    "\n// FMG: " +
    n +
    "\n" +
    stripTypeScriptTypes(
      t
        .replace(/^import .*$/gm, "")
        .replace(/^export type \{.*$/gm, "")
        .replace(/^export /gm, ""),
      { mode: "strip" },
    )
      .replace(/^ +$/gm, "")
      .replace(/\n\n+/g, "\n")
      .replace(/  +(?=[=;,){}\[\]])/g, " ")
  );
}
const worker = [
  '"use strict";',
  read("vendor/delaunator/index.js").replace("export default class", "class"),
  ...mods.map(bundle),
  enginePart("coordinates"),enginePart("adapter"),
  enginePart("processes"),
  enginePart("ocean"),enginePart("geology"),
  enginePart("hydrology"),
  enginePart("fine"),
  enginePart("watershed"),
  enginePart("ecotones"),enginePart("eco-blend"),enginePart("wetland"),enginePart("eco-boundaries"),enginePart("ecology"),
  enginePart("terrain"),
].join("\n");
new Function(worker);
fs.writeFileSync("dist/engine.js", worker);
const ecologySVG = ["ecotones","eco-blend","eco-trace","eco-svg-worker"].map(enginePart).join("\n");
const sampler = read("src/circulation/sample.js");
const flowWorker = sampler+"\n"+read("src/circulation/field.js");
const climateWorker = read("src/circulation/climate.js");
const rebuildWorker = enginePart("rebuild");
new Function(worker+"\n"+flowWorker+"\n"+climateWorker+"\n"+rebuildWorker);
const ui = [
  enginePart("coordinates"),enginePart("ocean"),uiPart("bathymetry"),
  ...["recognize","ui","ribbons","label-room","labels","label-ink","label-edit","contours","atlas-ui","vector-atlas","editor","studio"].map(uiPart),
  enginePart("ecotones"),enginePart("eco-blend"),
  ...["eco-panel","eco-svg","survey","sculpt","channels","records"].map(uiPart),
  sampler,read("src/circulation/overlay.js"), read("src/circulation/climate-ui.js"),uiPart("isotherms"),uiPart("geography"),uiPart("project-config"),uiPart("rebuild"),uiPart("png-codec"),uiPart("png-surface"),uiPart("png-export"),enginePart("eco-trace"),uiPart("district-import"),uiPart("district-data"),uiPart("district-ops"),uiPart("place-art"),uiPart("district-borders"),uiPart("district-art"),uiPart("district-view"),uiPart("district-desk"),uiPart("district-policy"),uiPart("districts"),uiPart("place-files"),uiPart("layer-panel"),uiPart("place-sheet"),uiPart("places"),uiPart("route-art"),uiPart("route-works"),uiPart("route-style"),uiPart("route-brush"),uiPart("route-segments"),uiPart("route-survey"),uiPart("route-review"),uiPart("route-search"),uiPart("route-planner"),uiPart("route-network"),uiPart("route-path"),uiPart("route-options"),uiPart("route-growth"),uiPart("routes").replace("// @include route-inspector",()=>uiPart("route-inspector")).replace("// @include route-query",()=>uiPart("route-query")).replace("// @include route-builder",()=>uiPart("route-builder")),uiPart("export-menu"),uiPart("actions"), uiPart("workbench")
].join("\n");
for (const script of [ecologySVG,flowWorker,ui]) new Function(script);
const style = ["style","studio","annotate","eco-panel","rebuild"].map(n=>read("src/ui/"+n+".css"))
  .concat(read("src/circulation/flow.css"),read("src/circulation/climate.css"),read("src/ui/geography.css"),read("src/ui/png-export.css"),read("src/ui/places.css"),read("src/ui/districts.css"),read("src/ui/routes.css"),read("src/ui/route-planner.css"),read("src/ui/route-network.css"),read("src/ui/route-path.css"),read("src/ui/route-growth.css"),read("src/ui/route-survey.css"),read("src/ui/export-menu.css")).join("\n");
const html = read("src/ui/page.html")
  .replace("<!--EXPORT-MENU-->",()=>read("src/ui/export-menu.html"))
  .replace("<!--DISTRICT-FLOAT-->",()=>read("src/ui/district-float.html"))
  .replace("<!--DISTRICTS-->",()=>read("src/ui/districts.html"))
  .replace("<!--ROUTE-PROFILE-->",()=>read("src/ui/route-survey.html"))
  .replace("<!--ROUTES-->",()=>read("src/ui/routes.html"))
  .replace("<!--PLACES-->",()=>read("src/ui/places.html"))
  .replace("/*REBUILD_WORKER*/",()=>rebuildWorker)
  .replace("/*CLIMATE_WORKER*/",()=>climateWorker)
  .replace("/*FLOW_WORKER*/",()=>flowWorker)
  .replace("/*ECO_SVG*/",()=>ecologySVG)
  .replace("/*STYLE*/",()=>style)
  .replace("<!--LICENSE-->",()=>"<pre>"+license+"</pre>")
  .replace("DATA_SAMPLE",()=>fs.readFileSync("assets/sample.png").toString("base64"))
  .replace("/*ENGINE*/",()=>worker)
  .replace("/*UI*/",()=>ui);
fs.writeFileSync("dist/Shanchuan-Atlas-v4.9.0.html",html);
