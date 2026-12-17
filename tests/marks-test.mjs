import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const browser=await chromium.launch({channel:'chrome',headless:true});
const p=await browser.newPage({viewport:{width:1520,height:960},acceptDownloads:true});
const errors=[];p.setDefaultTimeout(18000);
p.on("pageerror",e=>{errors.push(e.message);console.log(e.message.slice(0,160))});
const ev=(fn,arg)=>p.evaluate(fn,arg);
const click=sel=>p.click(sel);
const tool=mode=>click('[data-mark="'+mode+'"]');
const set=(id,v)=>p.locator('#'+id).evaluate((u,v)=>{u.value=v;u.dispatchEvent(new Event("input",{bubbles:true}));u.dispatchEvent(new Event("change",{bubbles:true}));},v);
const measure=()=>ev(()=>({
  labels:previewMarks.labels.map(l=>[l.type,l.iso,l.tx,l.ty,l.pin??-1]),size:previewMarks.size,
  masks:!!$("number-cuts"),visible:!!$("elevation-labels"),
  lines:previewMarks.labels.filter(l=>l.type==="line").length,
  peaks:previewMarks.labels.filter(l=>l.type==="peak").length,
  pins:markEdits.pins,hidden:markEdits.hidden,
  paths:svgBox.querySelectorAll("#contour-lines path").length}));
const save=async(type,name)=>{
 const [file]=await Promise.all([p.waitForEvent("download"),ev(type=>save(type),type)]);
 await file.saveAs(name);
};
try {
 await p.goto(new URL("../dist/Shanchuan-Atlas-v4.12.0.html",import.meta.url).href);
 await p.waitForFunction(()=>!!model&&!worker&&!dirtyMap&&!svgBox.hidden&&previewMarks);
 await click("#markShortcut");
 const orig=await measure();
 assert(orig.masks&&orig.size<11&&orig.peaks===10&&orig.lines>20);
 const levels=Array.from(new Set(orig.labels.filter(a=>a[0]==="line").map(a=>a[1]))).sort((a,b)=>a-b);
 assert.deepEqual(levels,[500,1000,1500,2000,2500,3000,3500,4000]);
 console.log("Default",orig.size,orig.lines,orig.peaks,levels);
 assert(await ev(()=>previewMarks.labels.filter(l=>l.type==="peak").every(l=>Math.round(model.meters[Math.floor(l.y)*w+Math.floor(l.x)])===l.iso)));
 assert(await ev(()=>[...$("elevation-labels").querySelectorAll("text")].some(l=>new Set(l.getAttribute("rotate").split(" ")).size>=3)));
 await click("#markCurve");
 assert(await ev(()=>[...$("elevation-labels").querySelectorAll("text")].every(l=>new Set(l.getAttribute("rotate").split(" ")).size===1)));
 await click("#markGap");assert(!(await measure()).masks);
 await click("#markPeaks");assert.equal((await measure()).peaks,0);
 await click("#markBalance");await set("markEvery","1000");
 assert((await measure()).labels.every(l=>l[1]%1000===0));
 await set("markEvery","250");assert((await measure()).labels.some(l=>l[1]%500!==0));
 await set("markFont","7");assert((await measure()).size<orig.size);
 await set("markDensity","20");const sparse=await measure();
 await set("markDensity","185");assert((await measure()).lines>sparse.lines);
 await click("#topoReset");await click("#markShortcut");assert.deepEqual(await measure(),orig);
 await click("#topoLabels");assert(!(await measure()).visible&&!(await measure()).masks);
 await click("#topoLabels");await set("markLimit","3");assert.equal((await measure()).peaks,3);
 await set("markMin","5200");assert.equal((await measure()).peaks,1);
 await click("#topoReset");await click("#markShortcut");
 const [ox,oy,k]=await ev(()=>{const r=canvas.getBoundingClientRect();return [r.x,r.y,r.width/w]});
 const point=(x,y)=>[ox+x*k,oy+y*k];
 const mouse=(x,y)=>p.mouse.click(...point(x,y));
 const coord=(t,i)=>ev(([t,i])=>{const m=previewMarks.labels.find(l=>l.type===t&&(i===null||l.iso===i));return [m.tx,m.ty]},[t,i]);
 const [x,y]=await coord("line",1500);
 await tool("remove");await mouse(x,y);
 assert.equal((await measure()).lines,orig.lines-1);
 await click("#markUndo");assert.deepEqual(await measure(),orig);
 await click("#markRedo");assert.equal((await measure()).hidden.length,1);
 await tool("line");await mouse(x,y);
 assert.equal((await measure()).pins[0].iso,1500);
 // Erosion follows the new runoff field. Read the actual summit so this
 // checks whether dragging keeps its altitude, independent of the seed map.
 const summit=Math.max(...orig.labels.filter(a=>a[0]==="peak").map(a=>a[1]));
 assert(summit>=5200);
 const [px,py]=await coord("peak",summit);
 await tool("move");await p.mouse.move(...point(px,py));await p.mouse.down();await p.mouse.move(...point(px+52,py-33),{steps:7});await p.mouse.up();
 assert.equal((await measure()).pins[1].iso,summit);assert((await measure()).pins[1].tx>px+47);
 await tool("spot");await mouse(2,2);assert.equal((await measure()).pins.length,2);
 await mouse(355,280);
 const a=await measure();assert.equal(a.pins.length,3);assert.equal(a.pins[2].type,"spot");
 await p.keyboard.press("Escape");
 await set("markFont","8");await set("markDensity","90");await set("markEvery","1000");
 const edited=await measure();assert(edited.labels.some(l=>l[0]==="line"&&l[1]===1500&&l[4]>=0));
 await save("project","test-annotations.json");
 await save("atlasSVG","test-annotations.svg");await save("iso","test-lines.svg");await save("isoPng","test-lines.png");
 for(const file of ["test-annotations.svg","test-lines.svg"]){
 const raw=fs.readFileSync(file,"utf8");assert(!/NaN|undefined|Infinity/.test(raw));
 const parsed=await ev(raw=>{const root=new DOMParser().parseFromString(raw,"image/svg+xml");
 return [!!root.querySelector("parsererror"),root.querySelectorAll("text[data-manual]").length,!!root.getElementById("number-cuts")]},raw);
 assert.deepEqual(parsed,[false,3,true]);
 }
 await click("#resetMarks");assert.equal((await measure()).pins.length,0);
 await p.setInputFiles("#file","test-annotations.json");
 await p.waitForFunction(()=>model&&!worker&&!dirtyMap&&markEdits.pins.length===3&&$("stats").textContent.includes("恢复"));
 assert.deepEqual(await measure(),edited);
 await click('[data-pane="organize"]');await click("#mapLayers .layer:first-child input[type=checkbox]");
 assert(await ev(()=>!$("contour-lines").hasAttribute("mask")));
 await click("#defaultLayers");assert(await ev(()=>$("contour-lines").hasAttribute("mask")));
 await click('[data-pane="atlas"]');await set("topoMode","raster");
 assert(await ev(()=>svgBox.hidden&&previewMarks.labels.filter(a=>a.pin!=null).length===3));
 await click("#markShortcut");await tool("spot");await mouse(440,395);
 assert.equal((await measure()).pins.length,4);
 await p.keyboard.press("Control+z");assert.equal((await measure()).pins.length,3);
 await p.keyboard.press("Control+y");assert.equal((await measure()).pins.length,4);
 assert.deepEqual(errors,[]);console.log("Passed SVG / raster / add / move / delete / history / persistence");
} catch(e){
 console.log(await ev(()=>[pane,tab,$("hint").textContent,$("markReport").textContent,markTool,markEdits]));
 await p.screenshot({path:"error-ui.png"});throw e;
} finally{await browser.close()}