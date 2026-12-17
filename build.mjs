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
  enginePart("terrain-plate"), enginePart("terrain"),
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
  ...["recognize","ui","ribbons","label-room","labels","label-ink","label-edit","contours","atlas-ui","vector-atlas","terrain-view","editor","studio"].map(uiPart),
  enginePart("ecotones"),enginePart("eco-blend"),
  ...["eco-panel","eco-svg","survey","sculpt","channels","records"].map(uiPart),
  sampler,read("src/circulation/overlay.js"), read("src/circulation/climate-ui.js"),uiPart("isotherms"),uiPart("geography"),uiPart("project-config"),uiPart("rebuild"),uiPart("png-codec"),uiPart("png-surface"),uiPart("png-export"),enginePart("eco-trace"),uiPart("district-import"),uiPart("district-wizard"),uiPart("district-fit"),uiPart("district-coast"),uiPart("district-align"),uiPart("district-delta"),uiPart("district-delta-panel"),uiPart("district-layers"),uiPart("district-data"),uiPart("population-model"),uiPart("population-plan"),uiPart("population-editor"),uiPart("settlement-model"),uiPart("settlements"),uiPart("population"),uiPart("district-country-match"),uiPart("district-split"),uiPart("district-split-panel"),uiPart("district-match-panel"),uiPart("district-inherit"),uiPart("district-inherit-panel"),uiPart("district-box"),uiPart("district-bucket"),uiPart("district-gaps"),uiPart("district-ops"),uiPart("place-art"),uiPart("place-room"),uiPart("district-borders"),uiPart("district-layouts"),uiPart("district-type"),uiPart("district-art"),uiPart("district-view"),uiPart("district-desk"),uiPart("district-policy"),uiPart("district-panel"),uiPart("district-check"),uiPart("district-lettering"),uiPart("districts"),uiPart("place-files"),uiPart("layer-panel"),uiPart("place-sheet"),uiPart("harbors"),uiPart("places").replace("// @include port-editor",()=>uiPart("port-editor")),uiPart("route-art"),uiPart("route-works"),uiPart("town-snap"),uiPart("route-style"),uiPart("route-symbols"),uiPart("route-offset"),uiPart("route-brush"),uiPart("route-segments"),uiPart("route-survey"),uiPart("route-auto-works"),uiPart("route-review"),uiPart("route-search"),uiPart("route-planner"),uiPart("route-network"),uiPart("route-path"),uiPart("route-options"),uiPart("route-scale"),uiPart("route-weave"),uiPart("route-nation"),uiPart("rail-circuit"),uiPart("route-trunk"),uiPart("route-growth"),uiPart("rail-curves"),uiPart("route-border"),uiPart("route-sea"),uiPart("routes").replace("// @include sea-guide",()=>uiPart("sea-guide")).replace("// @include route-inspector",()=>uiPart("route-inspector")).replace("// @include route-query",()=>uiPart("route-query")).replace("// @include route-builder",()=>uiPart("route-builder")).replace("// @include port-network",()=>uiPart("port-network")),uiPart("export-menu"),uiPart("display-panel"),uiPart("actions"), uiPart("workbench"),uiPart("parameter-help"),enginePart("terrain-plate"),uiPart("terrain-compare"),uiPart("parameters")
].join("\n");
for (const script of [ecologySVG,flowWorker,ui]) new Function(script);
const style = ["style","studio","display-panel","annotate","eco-panel","rebuild"].map(n=>read("src/ui/"+n+".css"))
  .concat(read("src/circulation/flow.css"),read("src/circulation/climate.css"),read("src/ui/geography.css"),read("src/ui/png-export.css"),read("src/ui/places.css"),read("src/ui/districts.css"),read("src/ui/population.css"),read("src/ui/settlements.css"),read("src/ui/district-wizard.css"),read("src/ui/district-align.css"),read("src/ui/district-delta.css"),read("src/ui/district-inherit.css"),read("src/ui/district-country-match.css"),read("src/ui/district-split.css"),read("src/ui/district-panel.css"),read("src/ui/district-lettering.css"),read("src/ui/district-check.css"),read("src/ui/routes.css"),read("src/ui/route-planner.css"),read("src/ui/route-network.css"),read("src/ui/route-path.css"),read("src/ui/route-growth.css"),read("src/ui/route-survey.css"),read("src/ui/export-menu.css"),read("src/ui/parameters.css"),read("src/ui/terrain-compare.css")).join("\n");
const layout = read("src/ui/page.html")
  .replace("<!--EXPORT-MENU-->",()=>read("src/ui/export-menu.html"))
  .replace("<!--DISTRICT-FLOAT-->",()=>read("src/ui/district-float.html"))
  .replace("<!--POPULATION-EDITOR-->",()=>read("src/ui/population-editor.html"))
  .replace("<!--POPULATION-->",()=>read("src/ui/population.html"))
  .replace("<!--SETTLEMENTS-->",()=>read("src/ui/settlements.html"))
  .replace("<!--DISTRICTS-->",()=>read("src/ui/districts.html"))
  .replace("<!--ROUTE-PROFILE-->",()=>read("src/ui/route-survey.html"))
  .replace("<!--ROUTES-->",()=>read("src/ui/routes.html"))
  .replace("<!--DISTRICT-SPLIT-->",()=>read("src/ui/district-split.html"))
  .replace("<!--DISTRICT-MATCH-->",()=>read("src/ui/district-country-match.html"))
  .replace("<!--DISTRICT-INHERIT-->",()=>read("src/ui/district-inherit.html"))
  .replace("<!--DISTRICT-DELTA-->",()=>read("src/ui/district-delta.html"))
  .replace("<!--DISTRICT-ALIGN-->",()=>read("src/ui/district-align.html"))
  .replace("<!--TERRAIN-COMPARE-->",()=>read("src/ui/terrain-compare.html"))
  .replace("<!--PLACES-->",()=>read("src/ui/places.html"));
const entries=JSON.parse(read("src/locales/en.json"));
const missing=new Set();
function translate(source) {
  // Only process authored source at build time. Imported names, notes and file
  // contents never enter the translator, including names equal to UI terms.
  return source.replace(/[^<>"'\x60\r\n]+/gu, chunk => {
    if(!/[\u3400-\u9fff]/u.test(chunk))return chunk;
    const key=Object.hasOwn(entries,chunk)?chunk:chunk.trim();
    if(!Object.hasOwn(entries,key)){missing.add(key);return chunk;}
    const text=entries[key];
    if(/["'\x60<>\\\r\n]/u.test(text.replaceAll("\\n","")))throw Error("Unsafe English text for "+key);
    return chunk.replace(key,()=>text).replace(/^ +| +$/g," ");
  }).replaceAll('"zh-CN"','"en-GB"')
    .replaceAll("、",", ").replaceAll("。",".").replaceAll("？","? ")
    .replaceAll("（"," (").replaceAll("）",")").replaceAll("「","“").replaceAll("」","”");
}
function assemble(en){
  const local=en?translate:x=>x;
  const shell=en?layout.replace(/<!--GUIDE-BEGIN-->[\s\S]*?<!--GUIDE-END-->/,()=>read('src/locales/guide.en.html')).replace('lang="zh-CN"','lang="en"'):layout;
  let html=local(shell);
  const js={REBUILD_WORKER:rebuildWorker,CLIMATE_WORKER:climateWorker,FLOW_WORKER:flowWorker,ECO_SVG:ecologySVG,ENGINE:worker,UI:ui};
  for(const [name,source] of Object.entries(js)){
    const script=local(source);
    new Function(script);
    html=html.replace("/*"+name+"*/",()=>script);
  }
  return html.replace("/*STYLE*/",()=>local(style)+(en?"\n"+read("src/locales/en.css"):""))
    .replace("<!--LICENSE-->",()=>"<pre>"+license+"</pre>")
    .replace("DATA_SAMPLE",()=>fs.readFileSync("assets/sample.png").toString("base64"));
}
const zh=assemble(false),en=assemble(true);
if(missing.size)throw Error("Missing English translations: "+JSON.stringify([...missing]));
fs.writeFileSync("dist/Shanchuan-Atlas-v4.12.0.html",zh);
fs.writeFileSync("dist/Shanchuan-Atlas-v4.12.0.en.html",en);
